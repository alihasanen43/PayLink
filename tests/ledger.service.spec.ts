import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import Decimal from 'decimal.js';
import { DataSource, EntityManager, EntityTarget } from 'typeorm';
import { BalanceBucket, LedgerDirection, LedgerEntry } from '../src/wallet/entities/ledger-entry.entity';
import { WalletTransaction } from '../src/wallet/entities/wallet-transaction.entity';
import { LedgerPosting, LedgerService } from '../src/wallet/ledger.service';

describe('LedgerService', () => {
  let service: LedgerService;
  let dataSource: DataSource;
  let entries: LedgerEntry[];
  let transactions: WalletTransaction[];
  let transactionRepository: {
    create: jest.Mock;
    save: jest.Mock;
  };
  let entryRepository: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
  };

  beforeEach(() => {
    entries = [];
    transactions = [];
    transactionRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => {
        const saved = {
          ...value,
          walletTransactionId: `transaction-${transactions.length + 1}`,
        };
        transactions.push(saved);
        return saved;
      }),
    };
    entryRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (values: LedgerEntry[]) => {
        entries.push(...values);
        return values;
      }),
      find: jest.fn(async ({ where }: { where: { walletId: string } }) =>
        entries.filter((entry) => entry.walletId === where.walletId),
      ),
    };
    const manager = {
      getRepository: (entity: EntityTarget<unknown>) =>
        entity === WalletTransaction ? transactionRepository : entryRepository,
    };
    dataSource = {
      transaction: jest.fn(
        async (callback: (manager: EntityManager) => Promise<unknown>) =>
          callback(manager as unknown as EntityManager),
      ),
      getRepository: jest.fn(() => entryRepository),
    } as unknown as DataSource;
    service = new LedgerService(dataSource);
  });

  const posting = (
    overrides: Partial<LedgerPosting> = {},
  ): LedgerPosting => ({
    walletId: 'wallet-1',
    balanceBucket: BalanceBucket.AVAILABLE,
    direction: LedgerDirection.CREDIT,
    amount: '10.25',
    currencyCode: 'EGP',
    description: 'test posting',
    ...overrides,
  });

  const transactionInput = (
    postings: LedgerPosting[],
    amount = '10.25',
  ) => ({
    operationType: 'TEST',
    amount,
    operationKey: 'operation-1',
    postings,
  });

  it('creates one transaction and persists balanced entries atomically', async () => {
    const result = await service.postTransaction(
      transactionInput([
        posting(),
        posting({
          walletId: undefined,
          revenueAccountId: 'revenue-1',
          direction: LedgerDirection.DEBIT,
        }),
      ]),
    );

    expect(result.walletTransactionId).toBe('transaction-1');
    expect(transactions).toHaveLength(1);
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.walletTransactionId)).toEqual([
      'transaction-1',
      'transaction-1',
    ]);
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects unbalanced postings before opening a database transaction', async () => {
    await expect(
      service.postTransaction(
        transactionInput([
          posting(),
          posting({
            walletId: undefined,
            revenueAccountId: 'revenue-1',
            direction: LedgerDirection.DEBIT,
            amount: '10.24',
          }),
        ]),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('requires the transaction amount to match the balanced posting total', async () => {
    await expect(
      service.postTransaction(
        transactionInput(
          [
            posting(),
            posting({
              walletId: undefined,
              revenueAccountId: 'revenue-1',
              direction: LedgerDirection.DEBIT,
            }),
          ],
          '10.24',
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects fewer than two entries and postings without exactly one owner', async () => {
    await expect(
      service.postTransaction(transactionInput([posting()])),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.postTransaction(
        transactionInput([
          posting({ revenueAccountId: 'revenue-1' }),
          posting({
            walletId: undefined,
            revenueAccountId: 'revenue-1',
            direction: LedgerDirection.DEBIT,
          }),
        ]),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('computes available and held balances from debit and credit entries', async () => {
    entries.push(
      {
        walletId: 'wallet-1',
        balanceBucket: BalanceBucket.AVAILABLE,
        direction: LedgerDirection.CREDIT,
        amount: new Decimal('12.30'),
      } as LedgerEntry,
      {
        walletId: 'wallet-1',
        balanceBucket: BalanceBucket.AVAILABLE,
        direction: LedgerDirection.DEBIT,
        amount: new Decimal('2.10'),
      } as LedgerEntry,
      {
        walletId: 'wallet-1',
        balanceBucket: BalanceBucket.HELD,
        direction: LedgerDirection.CREDIT,
        amount: new Decimal('4.25'),
      } as LedgerEntry,
    );

    const balance = await service.getBalance('wallet-1');
    expect(balance.available.eq('10.20')).toBe(true);
    expect(balance.held.eq('4.25')).toBe(true);
  });

  it('matches ledger sums after a randomized 50-operation sequence', async () => {
    let seed = 193;
    const random = (): number => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    let expectedAvailable = new Decimal(0);
    let expectedHeld = new Decimal(0);

    for (let index = 0; index < 50; index += 1) {
      const amount = new Decimal(Math.floor(random() * 100000 + 1)).div(100);
      const bucket =
        random() < 0.5 ? BalanceBucket.AVAILABLE : BalanceBucket.HELD;
      const direction =
        random() < 0.5 ? LedgerDirection.CREDIT : LedgerDirection.DEBIT;
      const amountString = amount.toString();
      const walletPosting = posting({
        balanceBucket: bucket,
        direction,
        amount: amountString,
      });
      const revenuePosting = posting({
        walletId: undefined,
        revenueAccountId: 'revenue-1',
        direction:
          direction === LedgerDirection.CREDIT
            ? LedgerDirection.DEBIT
            : LedgerDirection.CREDIT,
        amount: amountString,
      });

      await service.postTransaction(
        transactionInput([walletPosting, revenuePosting], amountString),
      );

      const signedAmount =
        direction === LedgerDirection.CREDIT ? amount : amount.negated();
      if (bucket === BalanceBucket.AVAILABLE) {
        expectedAvailable = expectedAvailable.plus(signedAmount);
      } else {
        expectedHeld = expectedHeld.plus(signedAmount);
      }
    }

    const balance = await service.getBalance('wallet-1');
    const ledgerAvailable = entries
      .filter(
        (entry) =>
          entry.walletId === 'wallet-1' &&
          entry.balanceBucket === BalanceBucket.AVAILABLE,
      )
      .reduce(
        (total, entry) =>
          total.plus(
            entry.direction === LedgerDirection.CREDIT
              ? entry.amount
              : entry.amount.negated(),
          ),
        new Decimal(0),
      );
    const ledgerHeld = entries
      .filter(
        (entry) =>
          entry.walletId === 'wallet-1' &&
          entry.balanceBucket === BalanceBucket.HELD,
      )
      .reduce(
        (total, entry) =>
          total.plus(
            entry.direction === LedgerDirection.CREDIT
              ? entry.amount
              : entry.amount.negated(),
          ),
        new Decimal(0),
      );

    expect(transactions).toHaveLength(50);
    expect(entries).toHaveLength(100);
    expect(balance.available.eq(expectedAvailable)).toBe(true);
    expect(balance.held.eq(expectedHeld)).toBe(true);
    expect(balance.available.eq(ledgerAvailable)).toBe(true);
    expect(balance.held.eq(ledgerHeld)).toBe(true);
  });
});
