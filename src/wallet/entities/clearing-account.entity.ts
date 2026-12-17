import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { LedgerEntry } from './ledger-entry.entity';

export enum ClearingAccountType {
  TOP_UP_FUNDING = 'TOP_UP_FUNDING',
  BILLER_PAYABLE = 'BILLER_PAYABLE',
  REFUND_SOURCE = 'REFUND_SOURCE',
}

@Entity({ name: 'clearing_account' })
@Check(
  'CHK_clearing_account_type',
  `"account_type" IN ('TOP_UP_FUNDING', 'BILLER_PAYABLE', 'REFUND_SOURCE')`,
)
@Index('UQ_clearing_account_type_currency', ['accountType', 'currencyCode'], {
  unique: true,
})
export class ClearingAccount {
  @PrimaryGeneratedColumn('uuid', { name: 'clearing_account_id' })
  clearingAccountId!: string;

  @Column({ name: 'account_name', type: 'varchar', length: 100, unique: true })
  accountName!: string;

  @Column({ name: 'account_type', type: 'varchar', length: 30 })
  accountType!: ClearingAccountType;

  @Column({ name: 'currency_code', type: 'varchar', length: 3 })
  currencyCode!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @OneToMany(() => LedgerEntry, (ledgerEntry) => ledgerEntry.clearingAccount)
  ledgerEntries!: LedgerEntry[];
}
