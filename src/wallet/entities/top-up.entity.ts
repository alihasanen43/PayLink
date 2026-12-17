import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import Decimal from 'decimal.js';
import { UserAccount } from '../../accounts/entities/user-account.entity';
import { decimalTransformer } from '../../database/decimal.transformer';
import { Wallet } from './wallet.entity';
import { WalletTransaction } from './wallet-transaction.entity';

export enum TopUpMethod {
  CARD_SIMULATED = 'CARD_SIMULATED',
  AGENT_CASH = 'AGENT_CASH',
}

export enum TopUpStatus {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
}

@Entity({ name: 'top_up' })
@Check('CHK_top_up_amount_positive', '"amount" > 0')
export class TopUp {
  @PrimaryGeneratedColumn('uuid', { name: 'top_up_id' })
  topUpId!: string;

  @Column({ name: 'wallet_id', type: 'uuid' })
  walletId!: string;

  @ManyToOne(() => Wallet, { nullable: false })
  @JoinColumn({ name: 'wallet_id' })
  wallet!: Wallet;

  @Column({ name: 'initiated_by_user_id', type: 'uuid' })
  initiatedByUserId!: string;

  @ManyToOne(() => UserAccount, { nullable: false })
  @JoinColumn({ name: 'initiated_by_user_id' })
  initiatedBy!: UserAccount;

  @Column({ name: 'top_up_method', type: 'varchar', length: 30 })
  topUpMethod!: TopUpMethod;

  @Column({
    name: 'amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: Decimal;

  @Column({ name: 'top_up_status', type: 'varchar', length: 20 })
  topUpStatus!: TopUpStatus;

  @Column({
    name: 'external_reference',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  externalReference!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt!: Date | null;

  @OneToOne(() => WalletTransaction, (transaction) => transaction.topUp)
  walletTransaction?: WalletTransaction;
}
