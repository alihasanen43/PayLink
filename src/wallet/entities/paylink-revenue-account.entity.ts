import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { LedgerEntry } from './ledger-entry.entity';

@Entity({ name: 'paylink_revenue_account' })
export class PayLinkRevenueAccount {
  @PrimaryGeneratedColumn('uuid', { name: 'revenue_account_id' })
  revenueAccountId!: string;

  @Column({ name: 'account_name', type: 'varchar', length: 100, unique: true })
  accountName!: string;

  @Column({ name: 'currency_code', type: 'varchar', length: 3 })
  currencyCode!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @OneToMany(() => LedgerEntry, (ledgerEntry) => ledgerEntry.revenueAccount)
  ledgerEntries!: LedgerEntry[];
}
