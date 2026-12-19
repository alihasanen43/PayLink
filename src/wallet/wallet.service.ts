import {
  BadRequestException,
  ConflictException,
  Inject,
  InternalServerErrorException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { AuditActor, AuditService } from '../audit/audit.service';
import { CommissionService } from '../fees/commission.service';
import { LedgerService, LedgerPosting } from './ledger.service';
import {
  BalanceBucket,
  LedgerDirection,
} from './entities/ledger-entry.entity';
import {
  ClearingAccount,
  ClearingAccountType,
} from './entities/clearing-account.entity';
import { PayLinkRevenueAccount } from './entities/paylink-revenue-account.entity';
import { Wallet } from './entities/wallet.entity';
import {
  WalletHold,
  WalletHoldStatus,
} from './entities/wallet-hold.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';
import { TopUp, TopUpMethod, TopUpStatus } from './entities/top-up.entity';
import { InsufficientFundsException } from './exceptions/insufficient-funds.exception';

interface PaymentFundingDetails {
  funding_wallet_id: string;
  total_amount: string;
}

interface RefundRequestDetails {
  requested_amount: string;
  credit_wallet_id: string | null;
  approved_amount: string;
  request_status: string;
  credited_at: Date | null;
}

export interface RefundRequestSummary {
  refundRequestId: string;
  paymentId: string;
  customerUserId: string;
  requestedAmount: string;
  reason: string;
  requestStatus: string;
}

interface IdempotentOperation {
  operationType: string;
  amount: Decimal;
  paymentId?: string | null;
  holdId?: string | null;
  topUpId?: string | null;
  refundRequestId?: string | null;
  postings: LedgerPosting[];
}

const SYSTEM_ACTOR: AuditActor = {
  type: 'SYSTEM',
  identifier: 'wallet-service',
};

const ADMIN_API_KEY_ACTOR: AuditActor = {
  type: 'ADMIN_API_KEY',
  identifier: 'configured-admin-api-key',
};

@Injectable()
export class WalletService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    private readonly ledgerService: LedgerService,
    private readonly auditService: AuditService,
    private readonly commissionService: CommissionService,
  ) {}

  async topUp(
    walletId: string,
    amount: Decimal | string,
    operationKey: string,
    method: TopUpMethod,
  ): Promise<TopUp> {
    const decimalAmount = this.toPositiveDecimal(amount, 'top-up amount');
    this.validateOperationKey(operationKey);

    return this.dataSource.transaction(async (manager) => {
      const wallet = await this.lockWallet(manager, walletId);
      const fundingAccount = await this.getClearingAccount(
        manager,
        ClearingAccountType.TOP_UP_FUNDING,
        wallet.currencyCode,
      );
      const postings = this.topUpPostings(
        wallet,
        fundingAccount,
        decimalAmount,
      );
      const existing = await this.findReplay(manager, operationKey, {
        operationType: 'TOP_UP',
        amount: decimalAmount,
        postings,
      });
      if (existing) {
        const topUp = existing.topUpId
          ? await manager.getRepository(TopUp).findOne({
              where: { topUpId: existing.topUpId },
            })
          : null;
        if (!topUp || topUp.topUpMethod !== method) {
          throw new ConflictException(
            'The operation key was already used for a different top-up',
          );
        }
        return topUp;
      }

      const topUpRepository = manager.getRepository(TopUp);
      const topUp = await topUpRepository.save(
        topUpRepository.create({
          walletId: wallet.walletId,
          initiatedByUserId: wallet.ownerUserId,
          topUpMethod: method,
          amount: decimalAmount,
          topUpStatus: TopUpStatus.SUCCEEDED,
          externalReference: null,
          completedAt: new Date(),
        }),
      );
      const transaction = await this.ledgerService.postTransaction(
        {
          topUpId: topUp.topUpId,
          operationType: 'TOP_UP',
          amount: decimalAmount,
          operationKey,
          postings,
        },
        manager,
      );
      await this.auditService.record(
        SYSTEM_ACTOR,
        'WALLET_TOP_UP',
        `Wallet top-up via ${method}`,
        transaction.walletTransactionId,
        manager,
      );
      return topUp;
    });
  }

  async getBalance(walletId: string): Promise<{ available: Decimal; held: Decimal }> {
    await this.requireWallet(walletId);
    return this.ledgerService.getBalance(walletId);
  }

  async getDailyPaidTotal(walletId: string, date: Date): Promise<Decimal> {
    if (!walletId) {
      throw new BadRequestException('walletId is required');
    }
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      throw new BadRequestException('date must be a valid Date');
    }

    const startOfDay = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
    const startOfNextDay = new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + 1,
      ),
    );
    const [row] = await this.dataSource.query<{ total: string }[]>(
      `
        SELECT COALESCE(SUM("total_amount"), 0)::text AS "total"
        FROM "payment"
        WHERE "funding_wallet_id" = $1
          AND "payment_state" = 'COMPLETED'
          AND "completed_at" >= $2
          AND "completed_at" < $3
      `,
      [walletId, startOfDay, startOfNextDay],
    );
    if (!row) {
      throw new InternalServerErrorException(
        'Daily paid total query returned no result',
      );
    }
    return new Decimal(row.total);
  }

  async requestRefund(
    paymentId: string,
    customerUserId: string,
    requestedAmount: Decimal | string,
    reason: string,
  ): Promise<RefundRequestSummary> {
    const amount = this.toPositiveDecimal(
      requestedAmount,
      'requested refund amount',
    );
    const normalizedReason = typeof reason === 'string' ? reason.trim() : '';
    if (!normalizedReason || normalizedReason.length > 500) {
      throw new BadRequestException(
        'reason must contain between 1 and 500 characters',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const [payment] = await manager.query<{ customer_user_id: string }[]>(
        `SELECT "customer_user_id"
         FROM "payment"
         WHERE "payment_id" = $1
         FOR SHARE`,
        [paymentId],
      );
      if (!payment) {
        throw new NotFoundException(`Payment ${paymentId} was not found`);
      }
      if (payment.customer_user_id !== customerUserId) {
        throw new ConflictException(
          'Refund request customer does not match the payment customer',
        );
      }

      const [request] = await manager.query<RefundRequestSummary[]>(
        `INSERT INTO "refund_request" (
           "payment_id",
           "customer_user_id",
           "requested_amount",
           "approved_amount",
           "reason",
           "request_status"
         )
         VALUES ($1, $2, $3, 0, $4, 'PENDING')
         RETURNING
           "refund_request_id" AS "refundRequestId",
           "payment_id" AS "paymentId",
           "customer_user_id" AS "customerUserId",
           "requested_amount"::text AS "requestedAmount",
           "reason",
           "request_status" AS "requestStatus"`,
        [paymentId, customerUserId, amount.toFixed(2), normalizedReason],
      );
      if (!request) {
        throw new InternalServerErrorException(
          'Refund request insert returned no row',
        );
      }
      await this.auditService.record(
        SYSTEM_ACTOR,
        'REFUND_REQUEST_CREATED',
        normalizedReason,
        null,
        manager,
        { type: 'REFUND_REQUEST', id: request.refundRequestId },
      );
      return request;
    });
  }

  async approveRefundRequest(
    refundRequestId: string,
    approvedAmount: Decimal | string,
    creditWalletId: string,
    operationKey: string,
  ): Promise<WalletTransaction> {
    const amount = this.toPositiveDecimal(
      approvedAmount,
      'approved refund amount',
    );
    this.validateOperationKey(operationKey);
    if (!creditWalletId) {
      throw new BadRequestException('creditWalletId is required');
    }

    return this.dataSource.transaction(async (manager) => {
      const [request] = await manager.query<RefundRequestDetails[]>(
        `SELECT
           "requested_amount"::text AS "requested_amount",
           "credit_wallet_id",
           "approved_amount"::text AS "approved_amount",
           "request_status",
           "credited_at"
         FROM "refund_request"
         WHERE "refund_request_id" = $1
         FOR UPDATE`,
        [refundRequestId],
      );
      if (!request) {
        throw new NotFoundException(
          `Refund request ${refundRequestId} was not found`,
        );
      }

      const status = request.request_status.toUpperCase();
      let newlyApproved = false;
      if (status === 'PENDING') {
        if (amount.greaterThan(request.requested_amount)) {
          throw new BadRequestException(
            'approved amount cannot exceed the requested amount',
          );
        }
        await manager.query(
          `UPDATE "refund_request"
           SET "request_status" = 'APPROVED',
               "approved_amount" = $2,
               "credit_wallet_id" = $3,
               "reviewed_at" = CURRENT_TIMESTAMP
           WHERE "refund_request_id" = $1
             AND "request_status" = 'PENDING'`,
          [refundRequestId, amount.toFixed(2), creditWalletId],
        );
        newlyApproved = true;
      } else if (status === 'APPROVED') {
        if (
          !new Decimal(request.approved_amount).eq(amount) ||
          request.credit_wallet_id !== creditWalletId
        ) {
          throw new ConflictException(
            'Refund request was already approved with different terms',
          );
        }
      } else {
        throw new ConflictException(
          'Only a pending refund request can be approved',
        );
      }

      const transaction = await this.creditApprovedRefund(
        manager,
        refundRequestId,
        operationKey,
      );
      if (newlyApproved) {
        await this.auditService.record(
          ADMIN_API_KEY_ACTOR,
          'REFUND_REQUEST_APPROVED',
          `Approved refund of ${amount.toFixed(2)}`,
          transaction.walletTransactionId,
          manager,
        );
      }
      return transaction;
    });
  }

  async rejectRefundRequest(
    refundRequestId: string,
    reason: string,
  ): Promise<void> {
    const normalizedReason = typeof reason === 'string' ? reason.trim() : '';
    if (!normalizedReason || normalizedReason.length > 500) {
      throw new BadRequestException(
        'reason must contain between 1 and 500 characters',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const [request] = await manager.query<{ request_status: string }[]>(
        `SELECT "request_status"
         FROM "refund_request"
         WHERE "refund_request_id" = $1
         FOR UPDATE`,
        [refundRequestId],
      );
      if (!request) {
        throw new NotFoundException(
          `Refund request ${refundRequestId} was not found`,
        );
      }
      if (request.request_status.toUpperCase() !== 'PENDING') {
        throw new ConflictException(
          'Only a pending refund request can be rejected',
        );
      }
      await manager.query(
        `UPDATE "refund_request"
         SET "request_status" = 'REJECTED',
             "reviewed_at" = CURRENT_TIMESTAMP
         WHERE "refund_request_id" = $1`,
        [refundRequestId],
      );
      await this.auditService.record(
        ADMIN_API_KEY_ACTOR,
        'REFUND_REQUEST_REJECTED',
        normalizedReason,
        null,
        manager,
        { type: 'REFUND_REQUEST', id: refundRequestId },
      );
    });
  }

  async getTransactions(
    walletId: string,
    page: number,
    limit: number,
  ): Promise<{
    data: WalletTransaction[];
    page: number;
    limit: number;
    total: number;
  }> {
    await this.requireWallet(walletId);
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException('Invalid transaction pagination');
    }

    const [data, total] = await this.dataSource
      .getRepository(WalletTransaction)
      .createQueryBuilder('wallet_transaction')
      .innerJoin(
        'wallet_transaction.ledgerEntries',
        'ledger_entry',
        'ledger_entry.walletId = :walletId',
        { walletId },
      )
      .orderBy('wallet_transaction.createdAt', 'DESC')
      .addOrderBy('wallet_transaction.walletTransactionId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, page, limit, total };
  }

  async hold(
    paymentId: string,
    amount: Decimal | string,
    operationKey: string,
  ): Promise<WalletHold> {
    const decimalAmount = this.toPositiveDecimal(amount, 'hold amount');
    this.validateOperationKey(operationKey);

    return this.dataSource.transaction(async (manager) => {
      const [payment] = (await manager.query(
        `SELECT "funding_wallet_id", "total_amount"
         FROM "payment"
         WHERE "payment_id" = $1`,
        [paymentId],
      )) as PaymentFundingDetails[];
      if (!payment) {
        throw new NotFoundException(`Payment ${paymentId} was not found`);
      }
      if (!decimalAmount.eq(payment.total_amount)) {
        throw new ConflictException(
          'Hold amount must equal the payment total amount',
        );
      }

      const wallet = await this.lockWallet(manager, payment.funding_wallet_id);
      const postings = this.holdPostings(wallet, decimalAmount);
      const existing = await this.findReplay(manager, operationKey, {
        operationType: 'HOLD',
        amount: decimalAmount,
        paymentId,
        postings,
      });
      if (existing) {
        const hold = await manager
          .getRepository(WalletHold)
          .findOne({ where: { holdId: existing.holdId! } });
        if (!hold) {
          throw new ConflictException(
            'The recorded hold operation has no corresponding wallet hold',
          );
        }
        return hold;
      }

      const holdRepository = manager.getRepository(WalletHold);
      if (await holdRepository.findOne({ where: { paymentId } })) {
        throw new ConflictException('A wallet hold already exists for this payment');
      }

      // Check and reserve under the same row lock; an earlier check lets concurrent holds spend the same available funds.
      const balance = await this.ledgerService.getBalance(
        wallet.walletId,
        manager,
      );
      if (balance.available.lessThan(decimalAmount)) {
        throw new InsufficientFundsException();
      }

      const hold = await holdRepository.save(
        holdRepository.create({
          paymentId,
          walletId: wallet.walletId,
          wallet,
          amount: decimalAmount,
          holdStatus: WalletHoldStatus.ACTIVE,
          finalizedAt: null,
          releasedAt: null,
        }),
      );
      const transaction = await this.ledgerService.postTransaction(
        {
          paymentId,
          holdId: hold.holdId,
          operationType: 'HOLD',
          amount: decimalAmount,
          operationKey,
          postings,
        },
        manager,
      );
      await this.auditService.record(
        SYSTEM_ACTOR,
        'WALLET_HOLD',
        'Payment funds moved from available to held',
        transaction.walletTransactionId,
        manager,
      );
      return hold;
    });
  }

  async release(
    holdId: string,
    operationKey: string,
    transactionManager?: EntityManager,
  ): Promise<WalletTransaction> {
    this.validateOperationKey(operationKey);

    const execute = async (manager: EntityManager): Promise<WalletTransaction> => {
      const initialHold = await this.getHold(manager, holdId);
      const wallet = await this.lockWallet(manager, initialHold.walletId);
      const hold = await this.getHold(manager, holdId);
      const postings = this.releasePostings(wallet, hold.amount);
      const existing = await this.findReplay(manager, operationKey, {
        operationType: 'RELEASE',
        amount: hold.amount,
        holdId,
        postings,
      });
      if (existing) {
        return existing;
      }
      if (hold.holdStatus !== WalletHoldStatus.ACTIVE) {
        throw new ConflictException('Only an active hold can be released');
      }

      const balance = await this.ledgerService.getBalance(
        wallet.walletId,
        manager,
      );
      if (balance.held.lessThan(hold.amount)) {
        throw new ConflictException('Held balance is less than the hold amount');
      }

      const transaction = await this.ledgerService.postTransaction(
        {
          holdId,
          operationType: 'RELEASE',
          amount: hold.amount,
          operationKey,
          postings,
        },
        manager,
      );
      hold.holdStatus = WalletHoldStatus.RELEASED;
      hold.releasedAt = new Date();
      await manager.getRepository(WalletHold).save(hold);
      await this.auditService.record(
        SYSTEM_ACTOR,
        'WALLET_HOLD_RELEASE',
        'Held payment funds returned to available balance',
        transaction.walletTransactionId,
        manager,
      );
      return transaction;
    };

    return transactionManager
      ? execute(transactionManager)
      : this.dataSource.transaction(execute);
  }

  async confirmCharge(
    holdId: string,
    feeAmount: Decimal | string,
    operationKey: string,
    transactionManager?: EntityManager,
  ): Promise<WalletTransaction> {
    const fee = this.toNonNegativeDecimal(feeAmount, 'fee amount');
    this.validateOperationKey(operationKey);

    const execute = async (manager: EntityManager): Promise<WalletTransaction> => {
      const initialHold = await this.getHold(manager, holdId);
      if (fee.greaterThan(initialHold.amount)) {
        throw new ConflictException('Fee cannot exceed the held payment amount');
      }
      const replay = await this.findChargeReplay(
        manager,
        operationKey,
        initialHold,
        fee,
      );
      if (replay) {
        return replay;
      }

      const settledAt = new Date();
      const commissionCalculation =
        await this.commissionService.calculateForPayment(
          initialHold.paymentId,
          fee,
          settledAt,
          manager,
        );
      const walletIds = [
        initialHold.walletId,
        ...(commissionCalculation
          ? [commissionCalculation.agentWalletId]
          : []),
      ];
      const lockedWallets = await this.lockWallets(manager, walletIds);
      const wallet = lockedWallets.get(initialHold.walletId);
      if (!wallet) {
        throw new NotFoundException(
          `Wallet ${initialHold.walletId} was not found`,
        );
      }
      const agentWallet = commissionCalculation
        ? lockedWallets.get(commissionCalculation.agentWalletId) ?? null
        : null;
      if (
        commissionCalculation &&
        (!agentWallet ||
          agentWallet.currencyCode !== wallet.currencyCode ||
          commissionCalculation.agentWalletCurrencyCode !== wallet.currencyCode)
      ) {
        throw new ConflictException(
          'The payment and agent wallets must use the same currency',
        );
      }

      const hold = await this.getHold(manager, holdId);
      if (fee.greaterThan(hold.amount)) {
        throw new ConflictException('Fee cannot exceed the held payment amount');
      }
      const billAmount = hold.amount.minus(fee);
      const commissionAmount =
        commissionCalculation?.commissionAmount ?? new Decimal(0);
      const revenueAccount =
        fee.minus(commissionAmount).isPositive()
          ? await this.getRevenueAccount(manager, wallet.currencyCode)
          : null;
      const billerAccount =
        billAmount.isPositive()
          ? await this.getClearingAccount(
              manager,
              ClearingAccountType.BILLER_PAYABLE,
              wallet.currencyCode,
            )
          : null;
      const postings = this.confirmChargePostings(
        wallet,
        hold.amount,
        fee,
        billAmount,
        revenueAccount,
        billerAccount,
        commissionAmount,
        agentWallet,
      );
      const existing = await this.findChargeReplay(
        manager,
        operationKey,
        hold,
        fee,
      );
      if (existing) {
        return existing;
      }
      if (hold.holdStatus !== WalletHoldStatus.ACTIVE) {
        throw new ConflictException('Only an active hold can be charged');
      }

      const balance = await this.ledgerService.getBalance(
        wallet.walletId,
        manager,
      );
      if (balance.held.lessThan(hold.amount)) {
        throw new ConflictException('Held balance is less than the hold amount');
      }

      const commission = commissionCalculation
        ? await this.commissionService.record(
            manager,
            hold.paymentId,
            commissionCalculation,
            settledAt,
          )
        : null;
      const transaction = await this.ledgerService.postTransaction(
        {
          holdId,
          paymentId: hold.paymentId,
          commissionId: commission?.commissionId ?? null,
          operationType: 'CONFIRM_CHARGE',
          amount: hold.amount,
          operationKey,
          postings,
        },
        manager,
      );
      hold.holdStatus = WalletHoldStatus.FINALIZED;
      hold.finalizedAt = new Date();
      await manager.getRepository(WalletHold).save(hold);
      await this.auditService.record(
        SYSTEM_ACTOR,
        'WALLET_CHARGE',
        commission
          ? 'Held payment charged; biller payable, agent commission, and net fee revenue posted'
          : 'Held payment amount charged; biller payable and fee revenue posted',
        transaction.walletTransactionId,
        manager,
      );
      if (commission) {
        await this.auditService.record(
          SYSTEM_ACTOR,
          'AGENT_COMMISSION_CREDIT',
          `Agent commission of ${commission.commissionAmount.toFixed(2)} ${wallet.currencyCode} credited`,
          transaction.walletTransactionId,
          manager,
        );
      }
      return transaction;
    };

    return transactionManager
      ? execute(transactionManager)
      : this.dataSource.transaction(execute);
  }

  async refund(
    refundRequestId: string,
    operationKey: string,
  ): Promise<WalletTransaction> {
    this.validateOperationKey(operationKey);

    return this.dataSource.transaction((manager) =>
      this.creditApprovedRefund(manager, refundRequestId, operationKey),
    );
  }

  private async creditApprovedRefund(
    manager: EntityManager,
    refundRequestId: string,
    operationKey: string,
  ): Promise<WalletTransaction> {
    const [refundRequest] = await manager.query<RefundRequestDetails[]>(
      `SELECT
         "requested_amount"::text AS "requested_amount",
         "credit_wallet_id",
         "approved_amount"::text AS "approved_amount",
         "request_status",
         "credited_at"
       FROM "refund_request"
       WHERE "refund_request_id" = $1
       FOR UPDATE`,
      [refundRequestId],
    );
    if (!refundRequest) {
      throw new NotFoundException(
        `Refund request ${refundRequestId} was not found`,
      );
    }
    if (refundRequest.request_status.toUpperCase() !== 'APPROVED') {
      throw new ConflictException('Only an approved refund can be credited');
    }
    if (!refundRequest.credit_wallet_id) {
      throw new ConflictException(
        'Approved refund request has no credit wallet',
      );
    }
    const decimalAmount = this.toPositiveDecimal(
      refundRequest.approved_amount,
      'approved refund amount',
    );
    const wallet = await this.lockWallet(
      manager,
      refundRequest.credit_wallet_id,
    );
    const refundSource = await this.getClearingAccount(
      manager,
      ClearingAccountType.REFUND_SOURCE,
      wallet.currencyCode,
    );
    const postings = this.refundPostings(wallet, refundSource, decimalAmount);
    const existing = await this.findReplay(manager, operationKey, {
      operationType: 'REFUND',
      amount: decimalAmount,
      refundRequestId,
      postings,
    });
    if (existing) {
      return existing;
    }

    if (refundRequest.credited_at) {
      const previousRefund = await manager
        .getRepository(WalletTransaction)
        .findOne({
          where: { refundRequestId },
          relations: { ledgerEntries: true },
        });
      if (
        previousRefund &&
        previousRefund.amount.eq(decimalAmount) &&
        this.samePostings(previousRefund.ledgerEntries, postings)
      ) {
        return previousRefund;
      }
      throw new ConflictException('Refund request has already been credited');
    }

    const transaction = await this.ledgerService.postTransaction(
      {
        refundRequestId,
        operationType: 'REFUND',
        amount: decimalAmount,
        operationKey,
        postings,
      },
      manager,
    );
    await manager.query(
      `UPDATE "refund_request"
       SET "credited_at" = CURRENT_TIMESTAMP
       WHERE "refund_request_id" = $1 AND "credited_at" IS NULL`,
      [refundRequestId],
    );
    await this.auditService.record(
      SYSTEM_ACTOR,
      'WALLET_REFUND',
      'Approved refund credited to wallet',
      transaction.walletTransactionId,
      manager,
    );
    return transaction;
  }

  private async requireWallet(walletId: string): Promise<Wallet> {
    const wallet = await this.dataSource
      .getRepository(Wallet)
      .findOne({ where: { walletId } });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${walletId} was not found`);
    }
    return wallet;
  }

  private async lockWallet(
    manager: EntityManager,
    walletId: string,
  ): Promise<Wallet> {
    const wallet = await manager.getRepository(Wallet).findOne({
      where: { walletId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${walletId} was not found`);
    }
    return wallet;
  }

  private async lockWallets(
    manager: EntityManager,
    walletIds: string[],
  ): Promise<Map<string, Wallet>> {
    const wallets = new Map<string, Wallet>();
    for (const walletId of [...new Set(walletIds)].sort()) {
      wallets.set(walletId, await this.lockWallet(manager, walletId));
    }
    return wallets;
  }

  private async findChargeReplay(
    manager: EntityManager,
    operationKey: string,
    hold: WalletHold,
    feeAmount: Decimal,
  ): Promise<WalletTransaction | null> {
    const existing = await manager
      .getRepository(WalletTransaction)
      .findOne({
        where: { operationKey },
        relations: { ledgerEntries: true },
      });
    if (!existing) {
      return null;
    }

    const billerCredits = existing.ledgerEntries
      .filter(
        (entry) =>
          entry.clearingAccountId !== null &&
          entry.direction === LedgerDirection.CREDIT,
      )
      .reduce((total, entry) => total.plus(entry.amount), new Decimal(0));
    if (
      existing.operationType !== 'CONFIRM_CHARGE' ||
      existing.paymentId !== hold.paymentId ||
      existing.holdId !== hold.holdId ||
      !existing.amount.eq(hold.amount) ||
      !billerCredits.eq(hold.amount.minus(feeAmount))
    ) {
      throw new ConflictException(
        'The operation key was already used for a different wallet operation',
      );
    }
    return existing;
  }

  private async getHold(
    manager: EntityManager,
    holdId: string,
  ): Promise<WalletHold> {
    const hold = await manager
      .getRepository(WalletHold)
      .findOne({ where: { holdId } });
    if (!hold) {
      throw new NotFoundException(`Wallet hold ${holdId} was not found`);
    }
    return hold;
  }

  private async getClearingAccount(
    manager: EntityManager,
    accountType: ClearingAccountType,
    currencyCode: string,
  ): Promise<ClearingAccount> {
    const account = await manager.getRepository(ClearingAccount).findOne({
      where: { accountType, currencyCode },
    });
    if (!account) {
      throw new NotFoundException(
        `No ${accountType} clearing account is configured for ${currencyCode}`,
      );
    }
    return account;
  }

  private async getRevenueAccount(
    manager: EntityManager,
    currencyCode: string,
  ): Promise<PayLinkRevenueAccount> {
    const accounts = await manager
      .getRepository(PayLinkRevenueAccount)
      .find({ where: { currencyCode } });
    if (accounts.length !== 1) {
      throw new ConflictException(
        `Expected exactly one PayLink revenue account for ${currencyCode}`,
      );
    }
    return accounts[0];
  }

  private async findReplay(
    manager: EntityManager,
    operationKey: string,
    expected: IdempotentOperation,
  ): Promise<WalletTransaction | null> {
    const existing = await manager.getRepository(WalletTransaction).findOne({
      where: { operationKey },
      relations: { ledgerEntries: true },
    });
    if (!existing) {
      return null;
    }

    const referencesMatch =
      (expected.paymentId === undefined ||
        existing.paymentId === expected.paymentId) &&
      (expected.holdId === undefined || existing.holdId === expected.holdId) &&
      (expected.topUpId === undefined || existing.topUpId === expected.topUpId) &&
      (expected.refundRequestId === undefined ||
        existing.refundRequestId === expected.refundRequestId);
    if (
      existing.operationType !== expected.operationType ||
      !existing.amount.eq(expected.amount) ||
      !referencesMatch ||
      !this.samePostings(existing.ledgerEntries, expected.postings)
    ) {
      throw new ConflictException(
        'The operation key was already used for a different wallet operation',
      );
    }
    return existing;
  }

  private samePostings(
    actual: WalletTransaction['ledgerEntries'],
    expected: LedgerPosting[],
  ): boolean {
    type PostingShape = {
      walletId?: string | null;
      revenueAccountId?: string | null;
      clearingAccountId?: string | null;
      balanceBucket: BalanceBucket;
      direction: LedgerDirection;
      amount: Decimal | string;
      currencyCode: string;
      description: string;
    };
    const normalize = (entries: PostingShape[]) =>
      entries
        .map((entry) =>
          JSON.stringify([
            entry.walletId ?? null,
            entry.revenueAccountId ?? null,
            entry.clearingAccountId ?? null,
            entry.balanceBucket,
            entry.direction,
            new Decimal(entry.amount).toString(),
            entry.currencyCode,
            entry.description,
          ]),
        )
        .sort();
    return (
      JSON.stringify(normalize(actual)) ===
      JSON.stringify(normalize(expected))
    );
  }

  private topUpPostings(
    wallet: Wallet,
    fundingAccount: ClearingAccount,
    amount: Decimal,
  ): LedgerPosting[] {
    return [
      this.walletPosting(
        wallet,
        BalanceBucket.AVAILABLE,
        LedgerDirection.CREDIT,
        amount,
        'Wallet top-up',
      ),
      this.clearingPosting(
        fundingAccount,
        LedgerDirection.DEBIT,
        amount,
        'Top-up funding',
      ),
    ];
  }

  private holdPostings(wallet: Wallet, amount: Decimal): LedgerPosting[] {
    return [
      this.walletPosting(
        wallet,
        BalanceBucket.AVAILABLE,
        LedgerDirection.DEBIT,
        amount,
        'Payment funds held',
      ),
      this.walletPosting(
        wallet,
        BalanceBucket.HELD,
        LedgerDirection.CREDIT,
        amount,
        'Payment funds held',
      ),
    ];
  }

  private releasePostings(wallet: Wallet, amount: Decimal): LedgerPosting[] {
    return [
      this.walletPosting(
        wallet,
        BalanceBucket.HELD,
        LedgerDirection.DEBIT,
        amount,
        'Payment hold released',
      ),
      this.walletPosting(
        wallet,
        BalanceBucket.AVAILABLE,
        LedgerDirection.CREDIT,
        amount,
        'Payment hold released',
      ),
    ];
  }

  private confirmChargePostings(
    wallet: Wallet,
    totalAmount: Decimal,
    feeAmount: Decimal,
    billAmount: Decimal,
    revenueAccount: PayLinkRevenueAccount | null,
    billerAccount: ClearingAccount | null,
    commissionAmount: Decimal,
    agentWallet: Wallet | null,
  ): LedgerPosting[] {
    const postings = [
      this.walletPosting(
        wallet,
        BalanceBucket.HELD,
        LedgerDirection.DEBIT,
        totalAmount,
        'Payment charge',
      ),
    ];
    if (billAmount.isPositive() && billerAccount) {
      postings.push(
        this.clearingPosting(
          billerAccount,
          LedgerDirection.CREDIT,
          billAmount,
          'Biller payable',
        ),
      );
    }
    const platformFee = feeAmount.minus(commissionAmount);
    if (platformFee.isPositive() && revenueAccount) {
      postings.push({
        revenueAccountId: revenueAccount.revenueAccountId,
        balanceBucket: BalanceBucket.AVAILABLE,
        direction: LedgerDirection.CREDIT,
        amount: platformFee,
        currencyCode: wallet.currencyCode,
        description: 'PayLink net service-fee revenue',
      });
    }
    if (commissionAmount.isPositive() && agentWallet) {
      postings.push(
        this.walletPosting(
          agentWallet,
          BalanceBucket.AVAILABLE,
          LedgerDirection.CREDIT,
          commissionAmount,
          'Agent commission',
        ),
      );
    }
    return postings;
  }

  private refundPostings(
    wallet: Wallet,
    refundSource: ClearingAccount,
    amount: Decimal,
  ): LedgerPosting[] {
    return [
      this.walletPosting(
        wallet,
        BalanceBucket.AVAILABLE,
        LedgerDirection.CREDIT,
        amount,
        'Wallet refund',
      ),
      this.clearingPosting(
        refundSource,
        LedgerDirection.DEBIT,
        amount,
        'Refund source',
      ),
    ];
  }

  private walletPosting(
    wallet: Wallet,
    balanceBucket: BalanceBucket,
    direction: LedgerDirection,
    amount: Decimal,
    description: string,
  ): LedgerPosting {
    return {
      walletId: wallet.walletId,
      balanceBucket,
      direction,
      amount,
      currencyCode: wallet.currencyCode,
      description,
    };
  }

  private clearingPosting(
    account: ClearingAccount,
    direction: LedgerDirection,
    amount: Decimal,
    description: string,
  ): LedgerPosting {
    return {
      clearingAccountId: account.clearingAccountId,
      balanceBucket: BalanceBucket.AVAILABLE,
      direction,
      amount,
      currencyCode: account.currencyCode,
      description,
    };
  }

  private validateOperationKey(operationKey: string): void {
    if (!operationKey.trim() || operationKey.length > 255) {
      throw new BadRequestException(
        'operation_key must contain between 1 and 255 characters',
      );
    }
  }

  private toPositiveDecimal(value: Decimal | string, label: string): Decimal {
    const decimal = this.toNonNegativeDecimal(value, label);
    if (!decimal.isPositive()) {
      throw new BadRequestException(`${label} must be greater than zero`);
    }
    return decimal;
  }

  private toNonNegativeDecimal(value: Decimal | string, label: string): Decimal {
    let decimal: Decimal;
    try {
      decimal = new Decimal(value);
    } catch {
      throw new BadRequestException(`${label} must be a valid decimal amount`);
    }
    if (
      !decimal.isFinite() ||
      decimal.isNegative() ||
      decimal.decimalPlaces() > 2 ||
      decimal.greaterThanOrEqualTo('10000000000000000')
    ) {
      throw new BadRequestException(
        `${label} must be non-negative and fit numeric(18,2)`,
      );
    }
    return decimal;
  }
}
