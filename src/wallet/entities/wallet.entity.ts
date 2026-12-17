import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserAccount } from '../../accounts/entities/user-account.entity';
import { LedgerEntry } from './ledger-entry.entity';
import { WalletHold } from './wallet-hold.entity';

@Entity({ name: 'wallet' })
export class Wallet {
  @PrimaryGeneratedColumn('uuid', { name: 'wallet_id' })
  walletId!: string;

  @Column({ name: 'owner_user_id', type: 'uuid', unique: true })
  ownerUserId!: string;

  @OneToOne(() => UserAccount, (userAccount) => userAccount.wallet, {
    nullable: false,
  })
  @JoinColumn({ name: 'owner_user_id' })
  owner!: UserAccount;

  @Column({ name: 'currency_code', type: 'varchar', length: 3 })
  currencyCode!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @OneToMany(() => LedgerEntry, (ledgerEntry) => ledgerEntry.wallet)
  ledgerEntries!: LedgerEntry[];

  @OneToMany(() => WalletHold, (walletHold) => walletHold.wallet)
  holds!: WalletHold[];
}
