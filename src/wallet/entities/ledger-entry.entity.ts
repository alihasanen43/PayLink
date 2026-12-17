import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import Decimal from 'decimal.js';
import { decimalTransformer } from '../../database/decimal.transformer';
import { ClearingAccount } from './clearing-account.entity';
import { PayLinkRevenueAccount } from './paylink-revenue-account.entity';
import { Wallet } from './wallet.entity';
import { WalletTransaction } from './wallet-transaction.entity';

export enum BalanceBucket {
  AVAILABLE = 'AVAILABLE',
  HELD = 'HELD',
}

export enum LedgerDirection {
  DEBIT = 'DEBIT',
  CREDIT = 'CREDIT',
}

@Entity({ name: 'ledger_entry' })
@Check(
  'CHK_ledger_entry_exactly_one_owner',
  '(("wallet_id" IS NOT NULL)::int + ("revenue_account_id" IS NOT NULL)::int + ("clearing_account_id" IS NOT NULL)::int) = 1',
)
@Check('CHK_ledger_entry_amount_positive', '"amount" > 0')
@Index('IDX_ledger_entry_wallet_bucket', ['walletId', 'balanceBucket'])
export class LedgerEntry {
  @PrimaryGeneratedColumn('uuid', { name: 'ledger_entry_id' })
  ledgerEntryId!: string;

  @Column({ name: 'wallet_transaction_id', type: 'uuid' })
  walletTransactionId!: string;

  @ManyToOne(
    () => WalletTransaction,
    (walletTransaction) => walletTransaction.ledgerEntries,
    { nullable: false },
  )
  @JoinColumn({ name: 'wallet_transaction_id' })
  walletTransaction!: WalletTransaction;

  @Column({ name: 'wallet_id', type: 'uuid', nullable: true })
  walletId!: string | null;

  @ManyToOne(() => Wallet, (wallet) => wallet.ledgerEntries, {
    nullable: true,
  })
  @JoinColumn({ name: 'wallet_id' })
  wallet!: Wallet | null;

  @Column({ name: 'revenue_account_id', type: 'uuid', nullable: true })
  revenueAccountId!: string | null;

  @Column({ name: 'clearing_account_id', type: 'uuid', nullable: true })
  clearingAccountId!: string | null;

  @ManyToOne(
    () => ClearingAccount,
    (clearingAccount) => clearingAccount.ledgerEntries,
    { nullable: true },
  )
  @JoinColumn({ name: 'clearing_account_id' })
  clearingAccount!: ClearingAccount | null;

  @ManyToOne(
    () => PayLinkRevenueAccount,
    (revenueAccount) => revenueAccount.ledgerEntries,
    { nullable: true },
  )
  @JoinColumn({ name: 'revenue_account_id' })
  revenueAccount!: PayLinkRevenueAccount | null;

  @Column({ name: 'balance_bucket', type: 'varchar', length: 20 })
  balanceBucket!: BalanceBucket;

  @Column({ name: 'direction', type: 'varchar', length: 10 })
  direction!: LedgerDirection;

  @Column({
    name: 'amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: Decimal;

  @Column({ name: 'currency_code', type: 'varchar', length: 3 })
  currencyCode!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @Column({ name: 'description', type: 'varchar', length: 255 })
  description!: string;
}
