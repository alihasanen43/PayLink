import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { BalanceBucket, LedgerDirection, LedgerEntry } from './entities/ledger-entry.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';

export interface LedgerPosting {
  walletId?: string;
  revenueAccountId?: string;
  clearingAccountId?: string;
  balanceBucket: BalanceBucket;
  direction: LedgerDirection;
  amount: Decimal | string;
  currencyCode: string;
  description: string;
}

export interface CreateWalletTransaction {
  paymentId?: string | null;
  holdId?: string | null;
  topUpId?: string | null;
  commissionId?: string | null;
  refundRequestId?: string | null;
  operationType: string;
  amount: Decimal | string;
  operationKey: string;
  postings: LedgerPosting[];
}

export interface WalletBalance {
  available: Decimal;
  held: Decimal;
}

@Injectable()
export class LedgerService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async postTransaction(
    input: CreateWalletTransaction,
    transactionManager?: EntityManager,
  ): Promise<WalletTransaction> {
    const amount = this.toPositiveDecimal(input.amount, 'transaction amount');
    this.validatePostings(input.postings);

    const debitTotals = new Map<string, Decimal>();
    const creditTotals = new Map<string, Decimal>();
    for (const posting of input.postings) {
      const postingAmount = this.toPositiveDecimal(posting.amount, 'posting amount');
      const totals =
        posting.direction === LedgerDirection.DEBIT ? debitTotals : creditTotals;
      totals.set(
        posting.currencyCode,
        (totals.get(posting.currencyCode) ?? new Decimal(0)).plus(postingAmount),
      );
    }

    const currencies = new Set([
      ...debitTotals.keys(),
      ...creditTotals.keys(),
    ]);
    if (currencies.size !== 1) {
      throw new BadRequestException(
        'A wallet transaction must use exactly one currency',
      );
    }
    for (const currencyCode of currencies) {
      if (
        !(debitTotals.get(currencyCode) ?? new Decimal(0)).eq(
          creditTotals.get(currencyCode) ?? new Decimal(0),
        )
      ) {
        throw new BadRequestException(
          `Ledger postings are not balanced for ${currencyCode}`,
        );
      }
    }
    if (!amount.eq(debitTotals.values().next().value ?? new Decimal(0))) {
      throw new BadRequestException(
        'Transaction amount must equal the total debit postings',
      );
    }

    const persist = async (manager: EntityManager): Promise<WalletTransaction> => {
      const transactionRepository = manager.getRepository(WalletTransaction);
      const walletTransaction = transactionRepository.create({
        paymentId: input.paymentId ?? null,
        holdId: input.holdId ?? null,
        topUpId: input.topUpId ?? null,
        commissionId: input.commissionId ?? null,
        refundRequestId: input.refundRequestId ?? null,
        operationType: input.operationType,
        amount,
        operationKey: input.operationKey,
      });
      const savedTransaction = await transactionRepository.save(walletTransaction);

      const entryRepository = manager.getRepository(LedgerEntry);
      const entries = input.postings.map((posting) =>
        entryRepository.create({
          walletTransactionId: savedTransaction.walletTransactionId,
          walletTransaction: savedTransaction,
          walletId: posting.walletId ?? null,
          wallet: posting.walletId ? { walletId: posting.walletId } : null,
          revenueAccountId: posting.revenueAccountId ?? null,
          clearingAccountId: posting.clearingAccountId ?? null,
          clearingAccount: posting.clearingAccountId
            ? { clearingAccountId: posting.clearingAccountId }
            : null,
          balanceBucket: posting.balanceBucket,
          direction: posting.direction,
          amount: this.toPositiveDecimal(posting.amount, 'posting amount'),
          currencyCode: posting.currencyCode,
          description: posting.description,
        }),
      );
      await entryRepository.save(entries);
      return savedTransaction;
    };

    return transactionManager
      ? persist(transactionManager)
      : this.dataSource.transaction(persist);
  }

  async getBalance(
    walletId: string,
    transactionManager?: EntityManager,
  ): Promise<WalletBalance> {
    if (!walletId) {
      throw new BadRequestException('walletId is required');
    }

    const repository = transactionManager
      ? transactionManager.getRepository(LedgerEntry)
      : this.dataSource.getRepository(LedgerEntry);
    const entries = await repository
      .find({ where: { walletId } });

    let available = new Decimal(0);
    let held = new Decimal(0);
    for (const entry of entries) {
      const signedAmount =
        entry.direction === LedgerDirection.CREDIT
          ? entry.amount
          : entry.amount.negated();
      if (entry.balanceBucket === BalanceBucket.AVAILABLE) {
        available = available.plus(signedAmount);
      } else if (entry.balanceBucket === BalanceBucket.HELD) {
        held = held.plus(signedAmount);
      }
    }

    return { available, held };
  }

  private validatePostings(postings: LedgerPosting[]): void {
    if (postings.length < 2) {
      throw new BadRequestException(
        'A wallet transaction must contain at least two ledger postings',
      );
    }

    for (const posting of postings) {
      const ownerCount = [
        posting.walletId,
        posting.revenueAccountId,
        posting.clearingAccountId,
      ].filter(Boolean).length;
      if (ownerCount !== 1) {
        throw new BadRequestException(
          'Each ledger posting must belong to exactly one ledger account',
        );
      }
      if (
        !Object.values(BalanceBucket).includes(posting.balanceBucket) ||
        !Object.values(LedgerDirection).includes(posting.direction)
      ) {
        throw new BadRequestException('Invalid ledger bucket or direction');
      }
      if (!posting.currencyCode || !posting.description) {
        throw new BadRequestException(
          'Each ledger posting requires a currency and description',
        );
      }
    }
  }

  private toPositiveDecimal(value: Decimal | string, label: string): Decimal {
    let decimal: Decimal;
    try {
      decimal = new Decimal(value);
    } catch {
      throw new BadRequestException(`${label} must be a valid decimal amount`);
    }
    if (
      !decimal.isFinite() ||
      !decimal.isPositive() ||
      decimal.decimalPlaces() > 2 ||
      decimal.greaterThanOrEqualTo('10000000000000000')
    ) {
      throw new BadRequestException(`${label} must be greater than zero`);
    }
    return decimal;
  }
}
