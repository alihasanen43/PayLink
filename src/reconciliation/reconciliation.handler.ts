import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventBus, PaymentEvent } from '../events/event-bus.service';
import { compareSettlement, PaymentSnapshot, SettlementRecord } from './compare-settlement';

@Injectable()
export class ReconciliationHandler {
  constructor(private readonly db: DataSource, private readonly events: EventBus) {}

  async handle(handler: string, _key: string, payload: Record<string, unknown>): Promise<void> {
    if (handler === 'reconciliation.payment') {
      const p = payload as unknown as PaymentEvent;
      await this.db.query(
        `INSERT INTO reconciliation_payment
          (payment_id, reference, biller_code, amount, settlement_date, status, version)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (payment_id) DO UPDATE SET reference = EXCLUDED.reference,
          biller_code = EXCLUDED.biller_code, amount = EXCLUDED.amount,
          settlement_date = EXCLUDED.settlement_date, status = EXCLUDED.status,
          version = EXCLUDED.version WHERE reconciliation_payment.version < EXCLUDED.version`,
        [p.paymentId, p.reference, p.billerCode, p.amount, p.settlementDate, p.status, p.version],
      );
      return;
    }
    if (handler !== 'reconciliation.run') throw new Error('Unknown event handler');
    const { fileId, runKey } = payload as { fileId: string; runKey: string };
    await this.db.transaction(async manager => {
      const files: { biller_code: string; settlement_date: string; complete: boolean }[] = await manager.query(
        'SELECT * FROM settlement_file WHERE file_id = $1', [fileId],
      );
      if (!files.length) throw new Error('Settlement file not found');
      const file = files[0];
      const inserted: unknown[] = await manager.query(
        `INSERT INTO reconciliation_run (run_key, file_id) VALUES ($1,$2)
         ON CONFLICT DO NOTHING RETURNING run_key`, [runKey, fileId],
      );
      if (!inserted.length) return;
      const payments: PaymentSnapshot[] = await manager.query(
        `SELECT payment_id, reference, amount, status FROM reconciliation_payment
         WHERE biller_code = $1 AND settlement_date = $2`, [file.biller_code, file.settlement_date],
      );
      const records: SettlementRecord[] = await manager.query(
        'SELECT reference, amount, outcome FROM settlement_record WHERE file_id = $1 ORDER BY line_number', [fileId],
      );
      const { differences, resolutions } = compareSettlement(payments, records, file.complete);
      for (const difference of differences) {
        await manager.query(
          `INSERT INTO reconciliation_discrepancy (run_key, reference, payment_id, kind)
           VALUES ($1,$2,$3,$4)`, [runKey, difference.reference, difference.paymentId ?? null, difference.kind],
        );
      }
      for (const result of resolutions) {
        // Payment Processing owns state changes and financial postings.
        await this.events.publish('reconciliation.result', `reconciliation:${runKey}:${result.paymentId}`,
          { ...result, runKey }, manager);
      }
    });
  }
}
