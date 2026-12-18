import { randomBytes } from 'crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import Decimal from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { FraudDataPort, VerificationLevelName } from './fraud/fraud-chain';
import { PaymentEvent, PaymentState, PaymentStateMachine } from './domain/payment-state';

export type Queryable = DataSource | EntityManager;

/**
 * TypeORM returns `[rows, affectedCount]` for UPDATE ... RETURNING on PostgreSQL but a plain
 * row array for SELECT/INSERT. This normalises both so "did my guarded UPDATE match?" is reliable.
 */
function rowsOf(result: unknown): unknown[] {
  if (Array.isArray(result) && result.length === 2 && Array.isArray(result[0]) && typeof result[1] === 'number') {
    return result[0];
  }
  return Array.isArray(result) ? result : [];
}

export interface PaymentRecord {
  paymentId: string;
  paymentReference: string;
  customerUserId: string;
  agentUserId: string | null;
  fundingWalletId: string;
  billerServiceId: string;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
  state: PaymentState;
  rejectionReason: string | null;
  externalPaymentReference: string | null;
  customerInputs: Record<string, string>;
  createdAt: Date;
}

export interface BillerServiceRecord {
  billerServiceId: string;
  billerId: string;
  billerName: string;
  externalServiceCode: string;
  serviceStatus: string;
  billerStatus: string;
}

export interface HistoryRecord {
  previousState: string | null;
  newState: string;
  event: string;
  source: string;
  changedAt: Date;
}

export interface NewPayment {
  idempotencyRecordId: string;
  customerUserId: string;
  agentUserId: string | null;
  fundingWalletId: string;
  billerServiceId: string;
  feeRuleId: string;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
  customerInputs: Record<string, string>;
  now: Date;
}

const PAYMENT_COLUMNS = `
  p.payment_id AS "paymentId", p.payment_reference AS "paymentReference",
  p.customer_user_id AS "customerUserId", p.agent_user_id AS "agentUserId",
  p.funding_wallet_id AS "fundingWalletId", p.biller_service_id AS "billerServiceId",
  p.bill_amount AS "billAmount", p.service_fee AS "serviceFee", p.total_amount AS "totalAmount",
  p.payment_state AS "state", p.rejection_reason AS "rejectionReason",
  p.external_payment_reference AS "externalPaymentReference",
  p.customer_inputs AS "customerInputs", p.created_at AS "createdAt"`;

/** All SQL for Payment Processing's own tables lives here (ADR-003 data ownership). */
@Injectable()
export class PaymentRepository {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  /** Serialises work per customer so limit checks and the payment insert are atomic (Q-28). */
  async lockCustomer(manager: EntityManager, userId: string): Promise<void> {
    await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`payment:${userId}`]);
  }

  async getBillerService(id: string, db: Queryable = this.dataSource): Promise<BillerServiceRecord | null> {
    const rows = await db.query(
      `SELECT bs.biller_service_id AS "billerServiceId", bs.biller_id AS "billerId",
              b.biller_name AS "billerName", bs.external_service_code AS "externalServiceCode",
              bs.service_status AS "serviceStatus", b.biller_status AS "billerStatus"
       FROM biller_service bs JOIN biller b ON b.biller_id = bs.biller_id
       WHERE bs.biller_service_id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async getActiveFeeRuleId(billerServiceId: string, at: Date, db: Queryable = this.dataSource): Promise<string> {
    const rows = await db.query(
      `SELECT fee_rule_id FROM fee_rule
       WHERE biller_service_id = $1 AND is_active = TRUE AND effective_from <= $2
         AND (effective_to IS NULL OR effective_to >= $2)
       ORDER BY effective_from DESC LIMIT 1`,
      [billerServiceId, at],
    );
    if (!rows[0]) throw new NotFoundException('No active fee rule for this biller service');
    return rows[0].fee_rule_id;
  }

  async getAccount(
    userId: string,
    db: Queryable = this.dataSource,
  ): Promise<{ userId: string; role: string; verificationLevel: VerificationLevelName; walletId: string | null } | null> {
    const rows = await db.query(
      `SELECT u.user_id AS "userId", u.role, vl.level_name AS "verificationLevel", w.wallet_id AS "walletId"
       FROM user_account u
       JOIN verification_level vl ON vl.verification_level_id = u.verification_level_id
       LEFT JOIN wallet w ON w.owner_user_id = u.user_id
       WHERE u.user_id = $1`,
      [userId],
    );
    return rows[0] ?? null;
  }

  async findIdempotency(
    manager: EntityManager,
    principal: string,
    scope: string,
    key: string,
  ): Promise<{ id: string; fingerprint: string } | null> {
    const rows = await manager.query(
      `SELECT idempotency_record_id AS id, request_fingerprint AS fingerprint
       FROM idempotency_record
       WHERE principal_user_id = $1 AND operation_scope = $2 AND idempotency_key = $3`,
      [principal, scope, key],
    );
    return rows[0] ?? null;
  }

  async createIdempotency(
    manager: EntityManager,
    principal: string,
    scope: string,
    key: string,
    fingerprint: string,
    now: Date,
  ): Promise<string> {
    const rows = await manager.query(
      `INSERT INTO idempotency_record
         (principal_user_id, operation_scope, idempotency_key, request_fingerprint, created_at, bound_at)
       VALUES ($1,$2,$3,$4,$5,$5) RETURNING idempotency_record_id AS id`,
      [principal, scope, key, fingerprint, now],
    );
    return rows[0].id;
  }

  async insertPayment(manager: EntityManager, p: NewPayment): Promise<PaymentRecord> {
    const reference = `PL-${Date.now().toString(36).toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`;
    const rows = await manager.query(
      `INSERT INTO payment
         (idempotency_record_id, customer_user_id, agent_user_id, funding_wallet_id, biller_service_id,
          fee_rule_id, payment_reference, bill_amount, service_fee, total_amount, payment_state,
          customer_inputs, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'INITIATED',$11,$12,$12)
       RETURNING payment_id AS "paymentId"`,
      [
        p.idempotencyRecordId, p.customerUserId, p.agentUserId, p.fundingWalletId, p.billerServiceId,
        p.feeRuleId, reference, p.billAmount, p.serviceFee, p.totalAmount,
        JSON.stringify(p.customerInputs), p.now,
      ],
    );
    return (await this.getPayment(rows[0].paymentId, manager))!;
  }

  async getPayment(id: string, db: Queryable = this.dataSource): Promise<PaymentRecord | null> {
    const rows = await db.query(`SELECT ${PAYMENT_COLUMNS} FROM payment p WHERE p.payment_id = $1`, [id]);
    return rows[0] ?? null;
  }

  async getPaymentEventMetadata(
    paymentId: string,
    db: Queryable = this.dataSource,
  ): Promise<{ billerName: string; phone: string | null; email: string | null; version: number } | null> {
    const rows = await db.query(
      `SELECT b.biller_name AS "billerName", u.phone AS phone, u.email AS email,
              (SELECT COUNT(*)::int FROM payment_state_history h
               WHERE h.payment_id = p.payment_id) AS version
       FROM payment p
       JOIN biller_service bs ON bs.biller_service_id = p.biller_service_id
       JOIN biller b ON b.biller_id = bs.biller_id
       JOIN user_account u ON u.user_id = p.customer_user_id
       WHERE p.payment_id = $1`,
      [paymentId],
    );
    return rows[0] ?? null;
  }

  /** Locks a payment row while applying a biller result or expiring its callback window. */
  async getPaymentForUpdate(id: string, manager: EntityManager): Promise<PaymentRecord | null> {
    const rows = await manager.query(
      `SELECT ${PAYMENT_COLUMNS} FROM payment p WHERE p.payment_id = $1 FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  }

  async getPaymentByReference(reference: string, db: Queryable = this.dataSource): Promise<PaymentRecord | null> {
    const rows = await db.query(`SELECT ${PAYMENT_COLUMNS} FROM payment p WHERE p.payment_reference = $1`, [reference]);
    return rows[0] ?? null;
  }

  async getPaymentByIdempotencyRecord(id: string, db: Queryable): Promise<PaymentRecord | null> {
    const rows = await db.query(`SELECT ${PAYMENT_COLUMNS} FROM payment p WHERE p.idempotency_record_id = $1`, [id]);
    return rows[0] ?? null;
  }

  async getHistory(paymentId: string): Promise<HistoryRecord[]> {
    return this.dataSource.query(
      `SELECT previous_state AS "previousState", new_state AS "newState",
              triggering_event AS "event", event_source AS "source", changed_at AS "changedAt"
       FROM payment_state_history WHERE payment_id = $1 ORDER BY changed_at, state_history_id`,
      [paymentId],
    );
  }

  async addHistory(
    db: Queryable,
    paymentId: string,
    from: PaymentState | null,
    to: PaymentState,
    event: string,
    source: string,
    at: Date,
  ): Promise<void> {
    await db.query(
      `INSERT INTO payment_state_history (payment_id, previous_state, new_state, triggering_event, event_source, changed_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [paymentId, from, to, event, source, at],
    );
  }

  /**
   * Moves a payment along the life cycle. The UPDATE only succeeds if the payment is
   * still in `from`, so when a callback and a re-query race, exactly one wins.
   */
  async transition(
    db: Queryable,
    paymentId: string,
    from: PaymentState,
    event: PaymentEvent,
    source: string,
    patch: { rejectionReason?: string | null; externalReference?: string | null; now?: Date } = {},
  ): Promise<boolean> {
    const to = PaymentStateMachine.next(from, event);
    const now = patch.now ?? new Date();
    const rows = rowsOf(await db.query(
      `UPDATE payment SET payment_state = $3::varchar, updated_at = $4,
         rejection_reason = COALESCE($5, rejection_reason),
         external_payment_reference = COALESCE($6, external_payment_reference),
         completed_at = CASE WHEN $3::varchar = 'COMPLETED' THEN $4 ELSE completed_at END
       WHERE payment_id = $1 AND payment_state = $2
       RETURNING payment_id`,
      [paymentId, from, to, now, patch.rejectionReason ? patch.rejectionReason.slice(0, 255) : null, patch.externalReference ?? null],
    ));
    if (rows.length === 0) return false;
    await this.addHistory(db, paymentId, from, to, event, source, now);
    return true;
  }

  async setExternalReference(paymentId: string, reference: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE payment SET external_payment_reference = $2 WHERE payment_id = $1`,
      [paymentId, reference],
    );
  }

  async getHoldId(paymentId: string, db: Queryable = this.dataSource): Promise<string> {
    const rows = await db.query(`SELECT hold_id FROM wallet_hold WHERE payment_id = $1`, [paymentId]);
    if (!rows[0]) throw new NotFoundException(`No wallet hold exists for payment ${paymentId}`);
    return rows[0].hold_id;
  }

  fraudData(db: Queryable, excludePaymentId: string): FraudDataPort {
    return {
      isBlocked: async (userId, now) => {
        const rows = await db.query(
          `SELECT 1 FROM account_block
           WHERE account_id = $1 AND lifted_at IS NULL AND (blocked_until IS NULL OR blocked_until > $2) LIMIT 1`,
          [userId, now],
        );
        return rows.length > 0;
      },
      dailyTotal: async (userId, since) => {
        const rows = await db.query(
          `SELECT COALESCE(SUM(bill_amount), 0) AS total FROM payment
           WHERE customer_user_id = $1 AND created_at >= $2 AND payment_id <> $3
             AND payment_state NOT IN ('REJECTED','FAILED','REFUNDED')`,
          [userId, since, excludePaymentId],
        );
        return new Decimal(rows[0].total);
      },
      recentPaymentCount: async (userId, since) => {
        const rows = await db.query(
          `SELECT count(*)::int AS count FROM payment
           WHERE customer_user_id = $1 AND created_at >= $2 AND payment_id <> $3`,
          [userId, since, excludePaymentId],
        );
        return rows[0].count;
      },
      blockAccount: async (userId, until, reason) => {
        await db.query(
          `INSERT INTO account_block (account_id, block_source, reason, blocked_until) VALUES ($1,'VELOCITY_RULE',$2,$3)`,
          [userId, reason, until],
        );
      },
    };
  }

  async scheduleRequeries(
    paymentId: string,
    from: Date,
    delaysMinutes: number[],
    db: Queryable = this.dataSource,
  ): Promise<void> {
    for (let i = 0; i < delaysMinutes.length; i++) {
      await db.query(
        `INSERT INTO requery_attempt (payment_id, attempt_number, scheduled_for) VALUES ($1,$2,$3)
         ON CONFLICT (payment_id, attempt_number) DO NOTHING`,
        [paymentId, i + 1, new Date(from.getTime() + delaysMinutes[i] * 60_000)],
      );
    }
  }

  async findDueRequeries(
    now: Date,
  ): Promise<Array<{ requeryAttemptId: string; paymentId: string; attemptNumber: number; billerName: string; paymentReference: string }>> {
    return this.dataSource.query(
      `SELECT r.requery_attempt_id AS "requeryAttemptId", r.payment_id AS "paymentId",
              r.attempt_number AS "attemptNumber", b.biller_name AS "billerName",
              p.payment_reference AS "paymentReference"
       FROM requery_attempt r
       JOIN payment p ON p.payment_id = r.payment_id AND p.payment_state = 'UNKNOWN'
       JOIN biller_service bs ON bs.biller_service_id = p.biller_service_id
       JOIN biller b ON b.biller_id = bs.biller_id
       WHERE r.attempted_at IS NULL AND r.scheduled_for <= $1
       ORDER BY r.scheduled_for, r.attempt_number`,
      [now],
    );
  }

  async claimRequery(attemptId: string, now: Date): Promise<boolean> {
    const rows = rowsOf(await this.dataSource.query(
      `UPDATE requery_attempt SET attempted_at = $2 WHERE requery_attempt_id = $1 AND attempted_at IS NULL RETURNING 1`,
      [attemptId, now],
    ));
    return rows.length > 0;
  }

  async recordRequeryResult(attemptId: string, status: string): Promise<void> {
    await this.dataSource.query(`UPDATE requery_attempt SET result_status = $2 WHERE requery_attempt_id = $1`, [attemptId, status]);
  }

  /** TopUpNet payments still waiting for their callback after the configured window (Q-24). */
  async findStalePending(before: Date): Promise<Array<{ paymentId: string }>> {
    return this.dataSource.query(
      `SELECT p.payment_id AS "paymentId"
       FROM payment p
       JOIN LATERAL (
         SELECT changed_at FROM payment_state_history h
         WHERE h.payment_id = p.payment_id AND h.new_state = 'SENT_TO_BILLER'
         ORDER BY changed_at DESC LIMIT 1
       ) sent ON TRUE
       JOIN biller_service bs ON bs.biller_service_id = p.biller_service_id
       JOIN biller b ON b.biller_id = bs.biller_id
       WHERE p.payment_state = 'SENT_TO_BILLER' AND sent.changed_at <= $1
         AND lower(regexp_replace(b.biller_name, '[^A-Za-z0-9]', '', 'g')) = 'topupnet'`,
      [before],
    );
  }

  async insertCallback(input: {
    billerId: string | null;
    paymentId: string | null;
    externalReference: string | null;
    externalEventId: string | null;
    fingerprint: string;
    eventType: string;
    payloadHash: string;
    payload: string;
    now: Date;
  }): Promise<string | null> {
    const rows = await this.dataSource.query(
      `INSERT INTO biller_callback
         (biller_id, payment_id, external_payment_reference, external_event_id, dedupe_fingerprint,
          event_type, payload_hash, payload_snapshot, received_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (dedupe_fingerprint) DO NOTHING RETURNING callback_id AS id`,
      [input.billerId, input.paymentId, input.externalReference, input.externalEventId, input.fingerprint,
        input.eventType, input.payloadHash, input.payload, input.now],
    );
    return rows[0]?.id ?? null;
  }

  async deleteCallback(callbackId: string): Promise<void> {
    await this.dataSource.query(`DELETE FROM biller_callback WHERE callback_id = $1`, [callbackId]);
  }

  async finishCallback(callbackId: string, result: string, now: Date): Promise<void> {
    await this.dataSource.query(
      `UPDATE biller_callback SET processing_result = $2, processed_at = $3 WHERE callback_id = $1`,
      [callbackId, result, now],
    );
  }

  async getBillerIdForPayment(paymentId: string): Promise<string | null> {
    const rows = await this.dataSource.query(
      `SELECT bs.biller_id FROM payment p JOIN biller_service bs ON bs.biller_service_id = p.biller_service_id
       WHERE p.payment_id = $1`,
      [paymentId],
    );
    return rows[0]?.biller_id ?? null;
  }

  async getBillerNameForPayment(paymentId: string): Promise<string | null> {
    const rows = await this.dataSource.query(
      `SELECT b.biller_name FROM payment p
       JOIN biller_service bs ON bs.biller_service_id = p.biller_service_id
       JOIN biller b ON b.biller_id = bs.biller_id WHERE p.payment_id = $1`,
      [paymentId],
    );
    return rows[0]?.biller_name ?? null;
  }
}
