import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { DataSource, EntityManager, EntityTarget } from 'typeorm';
import { AuditActor, AuditService } from '../src/audit/audit.service';
import { AuditLog } from '../src/audit/audit-log.entity';
import {
  CommissionCalculation,
  CommissionService,
} from '../src/fees/commission.service';
import {
  ClearingAccount,
  ClearingAccountType,
} from '../src/wallet/entities/clearing-account.entity';
import {
  LedgerEntry,
  LedgerDirection,
} from '../src/wallet/entities/ledger-entry.entity';
import { PayLinkRevenueAccount } from '../src/wallet/entities/paylink-revenue-account.entity';
import { Wallet } from '../src/wallet/entities/wallet.entity';
import {
  WalletHold,
  WalletHoldStatus,
} from '../src/wallet/entities/wallet-hold.entity';
import { TopUp, TopUpMethod } from '../src/wallet/entities/top-up.entity';
import { WalletTransaction } from '../src/wallet/entities/wallet-transaction.entity';
import { LedgerService } from '../src/wallet/ledger.service';
import { WalletService } from '../src/wallet/wallet.service';
import { InsufficientFundsException } from '../src/wallet/exceptions/insufficient-funds.exception';

describe('WalletService', () => {
  let service: WalletService;
  let dataSource: DataSource;
  let ledgerService: LedgerService;
  let wallet: Wallet;
  let additionalWallets: Map<string, Wallet>;
  let entries: LedgerEntry[];
  let holds: WalletHold[];
  let topUps: TopUp[];
  let transactions: WalletTransaction[];
  let auditCalls: Array<{ action: string; manager?: EntityManager }>;
  let transactionManagers: EntityManager[];
  let payments: Map<
    string,
    {
      funding_wallet_id: string;
      total_amount: string;
      customer_user_id: string;
    }
  >;
  let refundRequests: Map<
    string,
    {
      requested_amount: string;
      credit_wallet_id: string | null;
      approved_amount: string;
      request_status: string;
      credited_at: Date | null;
      payment_id: string;
      customer_user_id: string;
      reason: string;
    }
  >;
  let clearingAccounts: ClearingAccount[];
  let revenueAccounts: PayLinkRevenueAccount[];
  let walletLocks: Map<string, Promise<void>>;
  let commissionService: {
    calculateForPayment: jest.Mock;
    record: jest.Mock;
  };

  beforeEach(() => {
    wallet = {
      walletId: 'wallet-1',
      ownerUserId: 'customer-1',
      currencyCode: 'EGP',
    } as Wallet;
    additionalWallets = new Map();
    entries = [];
    holds = [];
    topUps = [];
    transactions = [];
    auditCalls = [];
    transactionManagers = [];
    payments = new Map([
      [
        'payment-1',
        {
          funding_wallet_id: wallet.walletId,
          total_amount: '30.00',
          customer_user_id: wallet.ownerUserId,
        },
      ],
      [
        'payment-2',
        {
          funding_wallet_id: wallet.walletId,
          total_amount: '30.00',
          customer_user_id: wallet.ownerUserId,
        },
      ],
    ]);
    refundRequests = new Map([
      [
        'refund-request-1',
        {
          requested_amount: '15.75',
          credit_wallet_id: wallet.walletId,
          approved_amount: '15.75',
          request_status: 'APPROVED',
          credited_at: null,
          payment_id: 'payment-1',
          customer_user_id: wallet.ownerUserId,
          reason: 'Item not received',
        },
      ],
    ]);
    clearingAccounts = [
      {
        clearingAccountId: 'top-up-account',
        accountType: ClearingAccountType.TOP_UP_FUNDING,
        currencyCode: 'EGP',
      } as ClearingAccount,
      {
        clearingAccountId: 'biller-account',
        accountType: ClearingAccountType.BILLER_PAYABLE,
        currencyCode: 'EGP',
      } as ClearingAccount,
      {
        clearingAccountId: 'refund-account',
        accountType: ClearingAccountType.REFUND_SOURCE,
        currencyCode: 'EGP',
      } as ClearingAccount,
    ];
    revenueAccounts = [
      { revenueAccountId: 'revenue-1', currencyCode: 'EGP' } as PayLinkRevenueAccount,
    ];
    walletLocks = new Map();
    ledgerService = new LedgerService({} as DataSource);

    const repositoryFor = (
      entity: EntityTarget<unknown>,
      releases: Array<() => void>,
    ): Record<string, jest.Mock> => {
      if (entity === Wallet) {
        return {
          findOne: jest.fn(async (options) => {
            const walletId = options.where.walletId as string;
            if (options.lock?.mode === 'pessimistic_write') {
              const tail = walletLocks.get(walletId) ?? Promise.resolve();
              let release!: () => void;
              const lockPromise = new Promise<void>((resolve) => {
                release = resolve;
              });
              walletLocks.set(
                walletId,
                tail.then(() => lockPromise),
              );
              await tail;
              releases.push(release);
            }
            return walletId === wallet.walletId
              ? wallet
              : additionalWallets.get(walletId) ?? null;
          }),
        };
      }

      if (entity === WalletHold) {
        return {
          create: jest.fn((value) => value),
          save: jest.fn(async (hold: WalletHold) => {
            if (!hold.holdId) {
              hold.holdId = `hold-${holds.length + 1}`;
            }
            const index = holds.findIndex((saved) => saved.holdId === hold.holdId);
            if (index === -1) {
              holds.push(hold);
            } else {
              holds[index] = hold;
            }
            return hold;
          }),
          findOne: jest.fn(async (options) =>
            holds.find((hold) =>
              Object.entries(options.where as Record<string, unknown>).every(
                ([key, value]) =>
                  hold[key as keyof WalletHold] === value,
              ),
            ) ?? null,
          ),
        };
      }

      if (entity === TopUp) {
        return {
          create: jest.fn((value) => value),
          save: jest.fn(async (topUp: TopUp) => {
            topUp.topUpId = `top-up-${topUps.length + 1}`;
            topUps.push(topUp);
            return topUp;
          }),
          findOne: jest.fn(async (options) =>
            topUps.find((topUp) => topUp.topUpId === options.where.topUpId) ?? null,
          ),
        };
      }

      if (entity === WalletTransaction) {
        return {
          create: jest.fn((value) => value),
          save: jest.fn(async (transaction: WalletTransaction) => {
            transaction.walletTransactionId = `transaction-${transactions.length + 1}`;
            transaction.ledgerEntries = [];
            transactions.push(transaction);
            return transaction;
          }),
          findOne: jest.fn(async (options) => {
            const where = options.where as Partial<WalletTransaction>;
            const found = transactions.find((transaction) =>
              Object.entries(where).every(
                ([key, value]) =>
                  transaction[key as keyof WalletTransaction] === value,
              ),
            );
            if (found && options.relations?.ledgerEntries) {
              found.ledgerEntries = entries.filter(
                (entry) =>
                  entry.walletTransactionId === found.walletTransactionId,
              );
            }
            return found ?? null;
          }),
        };
      }

      if (entity === LedgerEntry) {
        return {
          create: jest.fn((value) => value),
          save: jest.fn(async (savedEntries: LedgerEntry[]) => {
            entries.push(...savedEntries);
            const transaction = savedEntries[0]?.walletTransaction;
            if (transaction) {
              transaction.ledgerEntries = savedEntries;
            }
            return savedEntries;
          }),
          find: jest.fn(async (options) =>
            entries.filter((entry) => entry.walletId === options.where.walletId),
          ),
        };
      }

      if (entity === ClearingAccount) {
        return {
          findOne: jest.fn(async (options) =>
            clearingAccounts.find(
              (account) =>
                account.accountType === options.where.accountType &&
                account.currencyCode === options.where.currencyCode,
            ) ?? null,
          ),
        };
      }

      if (entity === PayLinkRevenueAccount) {
        return {
          find: jest.fn(async (options) =>
            revenueAccounts.filter(
              (account) => account.currencyCode === options.where.currencyCode,
            ),
          ),
        };
      }

      throw new Error('Unexpected repository');
    };

    const managerFor = (): EntityManager => {
      const releases: Array<() => void> = [];
      return {
        query: jest.fn(async (sql: string, parameters: unknown[]) => {
          const [recordId] = parameters as [string];
          if (sql.includes('FROM "payment"')) {
            const payment = payments.get(recordId);
            return payment ? [payment] : [];
          }
          if (sql.includes('INSERT INTO "refund_request"')) {
            const [paymentId, customerUserId, requestedAmount, reason] =
              parameters as [string, string, string, string];
            const refundRequestId = `refund-request-${refundRequests.size + 1}`;
            refundRequests.set(refundRequestId, {
              requested_amount: requestedAmount,
              credit_wallet_id: null,
              approved_amount: '0',
              request_status: 'PENDING',
              credited_at: null,
              payment_id: paymentId,
              customer_user_id: customerUserId,
              reason,
            });
            return [
              {
                refundRequestId,
                paymentId,
                customerUserId,
                requestedAmount,
                reason,
                requestStatus: 'PENDING',
              },
            ];
          }
          if (sql.includes('FROM "refund_request"')) {
            const request = refundRequests.get(recordId);
            return request ? [request] : [];
          }
          if (sql.includes('UPDATE "refund_request"')) {
            const request = refundRequests.get(recordId);
            if (request) {
              if (sql.includes('"approved_amount" = $2')) {
                request.request_status = 'APPROVED';
                request.approved_amount = parameters[1] as string;
                request.credit_wallet_id = parameters[2] as string;
              } else if (sql.includes('"request_status" = \'REJECTED\'')) {
                request.request_status = 'REJECTED';
              } else {
                request.credited_at = new Date();
              }
            }
            return [];
          }
          throw new Error('Unexpected raw query');
        }),
        getRepository: (entity: EntityTarget<unknown>) =>
          repositoryFor(entity, releases),
        releaseLocks: () => releases.forEach((release) => release()),
      } as unknown as EntityManager;
    };

    dataSource = {
      transaction: jest.fn(async (callback) => {
        const manager = managerFor() as EntityManager & {
          releaseLocks: () => void;
        };
        transactionManagers.push(manager);
        try {
          return await callback(manager);
        } finally {
          manager.releaseLocks();
        }
      }),
      getRepository: (entity: EntityTarget<unknown>) =>
        repositoryFor(entity, []),
      query: jest.fn(),
    } as unknown as DataSource;
    ledgerService = new LedgerService(dataSource);
    const auditService = {
      record: jest.fn(
        async (
          _actor: AuditActor,
          action: string,
          _reason: string,
          _walletTransactionId: string | null,
          manager?: EntityManager,
        ) => {
          auditCalls.push({ action, manager });
          return {} as AuditLog;
        },
      ),
    };
    commissionService = {
      calculateForPayment: jest.fn(async () => null),
      record: jest.fn(async () => ({
        commissionId: 'commission-1',
      })),
    };
    service = new WalletService(
      dataSource,
      ledgerService,
      auditService as unknown as AuditService,
      commissionService as unknown as CommissionService,
    );
  });

  const balance = async () => ledgerService.getBalance(wallet.walletId);

  it('returns the completed payment total for a UTC date as Decimal', async () => {
    const query = dataSource.query as jest.Mock;
    query.mockResolvedValueOnce([{ total: '125.50' }]);
    const date = new Date('2026-12-17T14:30:00.000Z');

    await expect(
      service.getDailyPaidTotal(wallet.walletId, date),
    ).resolves.toEqual(new Decimal('125.50'));
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain('"payment_state"');
    expect(query.mock.calls[0][1]).toEqual([
      wallet.walletId,
      new Date('2026-12-17T00:00:00.000Z'),
      new Date('2026-12-18T00:00:00.000Z'),
    ]);
  });

  it('returns zero when no completed payments exist for a UTC date', async () => {
    const query = dataSource.query as jest.Mock;
    query.mockResolvedValueOnce([{ total: '0.00' }]);

    await expect(
      service.getDailyPaidTotal(
        wallet.walletId,
        new Date('2026-12-17T00:00:00.000Z'),
      ),
    ).resolves.toEqual(new Decimal(0));
  });

  it('rejects a daily-total query that returns no aggregate row', async () => {
    const query = dataSource.query as jest.Mock;
    query.mockResolvedValueOnce([]);

    await expect(
      service.getDailyPaidTotal(
        wallet.walletId,
        new Date('2026-12-17T00:00:00.000Z'),
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('creates a refund request only for the matching payment customer', async () => {
    const request = await service.requestRefund(
      'payment-1',
      wallet.ownerUserId,
      '10.25',
      '  item not received  ',
    );

    expect(request).toMatchObject({
      paymentId: 'payment-1',
      customerUserId: wallet.ownerUserId,
      requestedAmount: '10.25',
      reason: 'item not received',
      requestStatus: 'PENDING',
    });
    expect(auditCalls.map((call) => call.action)).toEqual([
      'REFUND_REQUEST_CREATED',
    ]);

    await expect(
      service.requestRefund('payment-1', 'another-customer', '5', 'reason'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('approves and credits a refund once, replaying the same operation key', async () => {
    const request = refundRequests.get('refund-request-1');
    if (request) {
      request.request_status = 'PENDING';
      request.approved_amount = '0';
      request.credit_wallet_id = null;
      request.credited_at = null;
    }

    const first = await service.approveRefundRequest(
      'refund-request-1',
      '10.00',
      wallet.walletId,
      'refund-approval-1',
    );
    const replay = await service.approveRefundRequest(
      'refund-request-1',
      '10.00',
      wallet.walletId,
      'refund-approval-1',
    );

    expect(replay.walletTransactionId).toBe(first.walletTransactionId);
    expect(refundRequests.get('refund-request-1')).toMatchObject({
      request_status: 'APPROVED',
      approved_amount: '10.00',
      credit_wallet_id: wallet.walletId,
    });
    expect(transactions).toHaveLength(1);
    expect((await balance()).available.eq('10.00')).toBe(true);
    expect(auditCalls.map((call) => call.action)).toEqual([
      'WALLET_REFUND',
      'REFUND_REQUEST_APPROVED',
    ]);
  });

  it('rejects over-approval and does not credit a rejected request', async () => {
    const request = refundRequests.get('refund-request-1');
    if (request) {
      request.request_status = 'PENDING';
      request.approved_amount = '0';
      request.credit_wallet_id = null;
      request.credited_at = null;
    }

    await expect(
      service.approveRefundRequest(
        'refund-request-1',
        '20.00',
        wallet.walletId,
        'refund-too-large',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.rejectRefundRequest('refund-request-1', 'Not eligible');
    await expect(
      service.approveRefundRequest(
        'refund-request-1',
        '10.00',
        wallet.walletId,
        'refund-rejected',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(refundRequests.get('refund-request-1')?.request_status).toBe(
      'REJECTED',
    );
    expect(transactions).toHaveLength(0);
    expect(entries).toHaveLength(0);
    expect(auditCalls.map((call) => call.action)).toEqual([
      'REFUND_REQUEST_REJECTED',
    ]);
  });

  it('tops up a wallet and returns the original result for a duplicate key', async () => {
    const first = await service.topUp(
      wallet.walletId,
      '20.50',
      'topup-1',
      TopUpMethod.CARD_SIMULATED,
    );
    const duplicate = await service.topUp(
      wallet.walletId,
      '20.50',
      'topup-1',
      TopUpMethod.CARD_SIMULATED,
    );

    expect(duplicate.topUpId).toBe(first.topUpId);
    expect(topUps).toHaveLength(1);
    expect(transactions).toHaveLength(1);
    expect(entries).toHaveLength(2);
    expect((await balance()).available.eq('20.50')).toBe(true);
    expect(entries.find((entry) => entry.clearingAccountId)?.clearingAccountId)
      .toBe('top-up-account');
    expect(auditCalls).toHaveLength(1);
    expect(auditCalls[0].manager).toBe(transactionManagers[0]);
  });

  it('holds funds, rejects insufficient funds, then releases the hold', async () => {
    await service.topUp(wallet.walletId, '50', 'topup-2', TopUpMethod.AGENT_CASH);
    const hold = await service.hold('payment-1', '30', 'hold-1');
    const duplicate = await service.hold('payment-1', '30', 'hold-1');

    expect(duplicate.holdId).toBe(hold.holdId);
    expect(hold.holdStatus).toBe(WalletHoldStatus.ACTIVE);
    expect((await balance()).available.eq('20')).toBe(true);
    expect((await balance()).held.eq('30')).toBe(true);

    await expect(
      service.hold('payment-2', '30', 'hold-2'),
    ).rejects.toBeInstanceOf(InsufficientFundsException);
    expect(holds).toHaveLength(1);

    const release = await service.release(hold.holdId, 'release-1');
    const duplicateRelease = await service.release(hold.holdId, 'release-1');
    expect(duplicateRelease.walletTransactionId).toBe(
      release.walletTransactionId,
    );
    expect(hold.holdStatus).toBe(WalletHoldStatus.RELEASED);
    expect((await balance()).available.eq('50')).toBe(true);
    expect((await balance()).held.isZero()).toBe(true);
    expect(auditCalls.map((call) => call.action)).toEqual([
      'WALLET_TOP_UP',
      'WALLET_HOLD',
      'WALLET_HOLD_RELEASE',
    ]);
  });

  it('confirms a charge with separate biller and revenue credits', async () => {
    await service.topUp(wallet.walletId, '50', 'topup-3', TopUpMethod.CARD_SIMULATED);
    const hold = await service.hold('payment-1', '30', 'hold-3');
    const charge = await service.confirmCharge(hold.holdId, '2.50', 'charge-1');
    const duplicate = await service.confirmCharge(
      hold.holdId,
      '2.50',
      'charge-1',
    );

    expect(duplicate.walletTransactionId).toBe(charge.walletTransactionId);
    expect(hold.holdStatus).toBe(WalletHoldStatus.FINALIZED);
    expect((await balance()).available.eq('20')).toBe(true);
    expect((await balance()).held.isZero()).toBe(true);
    const chargeEntries = entries.filter(
      (entry) =>
        entry.walletTransactionId === charge.walletTransactionId,
    );
    expect(
      chargeEntries.find((entry) => entry.revenueAccountId)?.amount.eq('2.50'),
    ).toBe(true);
    expect(
      chargeEntries
        .find((entry) => entry.clearingAccountId === 'biller-account')
        ?.amount.eq('27.50'),
    ).toBe(true);
    expect(auditCalls.map((call) => call.action)).toEqual([
      'WALLET_TOP_UP',
      'WALLET_HOLD',
      'WALLET_CHARGE',
    ]);
  });

  it('credits an eligible agent commission with ledger and audit rows atomically', async () => {
    await service.topUp(
      wallet.walletId,
      '50',
      'topup-agent-commission',
      TopUpMethod.CARD_SIMULATED,
    );
    const hold = await service.hold(
      'payment-1',
      '30',
      'hold-agent-commission',
    );
    const agentWallet = {
      walletId: 'agent-wallet-1',
      ownerUserId: 'agent-1',
      currencyCode: 'EGP',
    } as Wallet;
    additionalWallets.set(agentWallet.walletId, agentWallet);
    const calculation: CommissionCalculation = {
      commissionRuleId: 'commission-rule-1',
      agentUserId: 'agent-1',
      agentWalletId: agentWallet.walletId,
      agentWalletCurrencyCode: 'EGP',
      serviceFeeAmount: new Decimal('2.50'),
      commissionRate: new Decimal('20'),
      commissionAmount: new Decimal('0.50'),
    };
    commissionService.calculateForPayment.mockResolvedValue(calculation);
    commissionService.record.mockResolvedValue({
      commissionId: 'commission-1',
      commissionAmount: new Decimal('0.50'),
    });

    const charge = await service.confirmCharge(
      hold.holdId,
      '2.50',
      'charge-agent-commission',
    );
    const duplicate = await service.confirmCharge(
      hold.holdId,
      '2.50',
      'charge-agent-commission',
    );
    const chargeEntries = entries.filter(
      (entry) =>
        entry.walletTransactionId === charge.walletTransactionId,
    );
    const totalDebits = chargeEntries
      .filter((entry) => entry.direction === LedgerDirection.DEBIT)
      .reduce((sum, entry) => sum.plus(entry.amount), new Decimal(0));
    const totalCredits = chargeEntries
      .filter((entry) => entry.direction === LedgerDirection.CREDIT)
      .reduce((sum, entry) => sum.plus(entry.amount), new Decimal(0));

    expect(duplicate.walletTransactionId).toBe(charge.walletTransactionId);
    expect(commissionService.record).toHaveBeenCalledTimes(1);
    expect(charge.commissionId).toBe('commission-1');
    expect(chargeEntries).toHaveLength(4);
    expect(totalDebits.eq('30.00')).toBe(true);
    expect(totalCredits.eq(totalDebits)).toBe(true);
    expect(
      chargeEntries
        .find((entry) => entry.walletId === agentWallet.walletId)
        ?.amount.eq('0.50'),
    ).toBe(true);
    expect(
      chargeEntries
        .find((entry) => entry.revenueAccountId)
        ?.amount.eq('2.00'),
    ).toBe(true);
    expect(
      (await ledgerService.getBalance(agentWallet.walletId)).available.eq(
        '0.50',
      ),
    ).toBe(true);
    expect(commissionService.record).toHaveBeenCalledWith(
      transactionManagers[2],
      'payment-1',
      calculation,
      expect.any(Date),
    );
    expect(auditCalls.slice(-2).map((call) => call.action)).toEqual([
      'WALLET_CHARGE',
      'AGENT_COMMISSION_CREDIT',
    ]);
    expect(
      auditCalls
        .slice(-2)
        .every((call) => call.manager === transactionManagers[2]),
    ).toBe(true);
  });

  it('does not charge an agent payment when its commission rule is missing', async () => {
    await service.topUp(
      wallet.walletId,
      '50',
      'topup-missing-commission-rule',
      TopUpMethod.CARD_SIMULATED,
    );
    const hold = await service.hold(
      'payment-1',
      '30',
      'hold-missing-commission-rule',
    );
    commissionService.calculateForPayment.mockRejectedValue(
      new NotFoundException('No active commission rule'),
    );

    await expect(
      service.confirmCharge(
        hold.holdId,
        '2.50',
        'charge-missing-commission-rule',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(hold.holdStatus).toBe(WalletHoldStatus.ACTIVE);
    expect(
      transactions.some(
        (transaction) => transaction.operationType === 'CONFIRM_CHARGE',
      ),
    ).toBe(false);
    expect(auditCalls.map((call) => call.action)).toEqual([
      'WALLET_TOP_UP',
      'WALLET_HOLD',
    ]);
  });

  it('credits an approved refund from its configured refund-source account', async () => {
    const refund = await service.refund('refund-request-1', 'refund-1');
    const duplicate = await service.refund('refund-request-1', 'refund-1');

    expect(duplicate.walletTransactionId).toBe(refund.walletTransactionId);
    expect(transactions).toHaveLength(1);
    expect((await balance()).available.eq('15.75')).toBe(true);
    expect(entries.find((entry) => entry.clearingAccountId)?.clearingAccountId)
      .toBe('refund-account');
    expect(auditCalls.map((call) => call.action)).toEqual(['WALLET_REFUND']);
  });

  it('does not move funds for a refund request that is not approved', async () => {
    const request = refundRequests.get('refund-request-1');
    if (request) {
      request.request_status = 'PENDING';
    }

    await expect(
      service.refund('refund-request-1', 'refund-pending'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transactions).toHaveLength(0);
    expect(entries).toHaveLength(0);
  });

  it('rejects reusing an operation key for different parameters', async () => {
    await service.topUp(wallet.walletId, '10', 'same-key', TopUpMethod.CARD_SIMULATED);
    await expect(
      service.topUp(wallet.walletId, '11', 'same-key', TopUpMethod.CARD_SIMULATED),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transactions).toHaveLength(1);
    expect((await balance()).available.eq('10')).toBe(true);
  });

  it('rejects a top-up replay that changes the method', async () => {
    await service.topUp(
      wallet.walletId,
      '10',
      'same-method-key',
      TopUpMethod.CARD_SIMULATED,
    );
    await expect(
      service.topUp(
        wallet.walletId,
        '10',
        'same-method-key',
        TopUpMethod.AGENT_CASH,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(topUps).toHaveLength(1);
    expect(transactions).toHaveLength(1);
  });

  it('serializes concurrent holds and allows only one to spend the same funds', async () => {
    await service.topUp(
      wallet.walletId,
      '50',
      'topup-concurrent',
      TopUpMethod.CARD_SIMULATED,
    );
    const results = await Promise.allSettled([
      service.hold('payment-1', '30', 'hold-concurrent-1'),
      service.hold('payment-2', '30', 'hold-concurrent-2'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const rejected = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    expect(rejected?.reason).toBeInstanceOf(InsufficientFundsException);
    expect(holds).toHaveLength(1);
    expect((await balance()).available.eq('20')).toBe(true);
    expect((await balance()).held.eq('30')).toBe(true);
    expect(auditCalls.map((call) => call.action)).toEqual([
      'WALLET_TOP_UP',
      'WALLET_HOLD',
    ]);
  });
});
