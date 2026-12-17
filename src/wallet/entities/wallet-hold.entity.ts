import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import Decimal from 'decimal.js';
import { decimalTransformer } from '../../database/decimal.transformer';
import { Wallet } from './wallet.entity';
import { WalletTransaction } from './wallet-transaction.entity';

export enum WalletHoldStatus {
  ACTIVE = 'ACTIVE',
  RELEASED = 'RELEASED',
  FINALIZED = 'FINALIZED',
}

@Entity({ name: 'wallet_hold' })
@Check('CHK_wallet_hold_amount_positive', '"amount" > 0')
export class WalletHold {
  @PrimaryGeneratedColumn('uuid', { name: 'hold_id' })
  holdId!: string;

  @Column({ name: 'payment_id', type: 'uuid', unique: true })
  paymentId!: string;

  @Column({ name: 'wallet_id', type: 'uuid' })
  walletId!: string;

  @ManyToOne(() => Wallet, (wallet) => wallet.holds, { nullable: false })
  @JoinColumn({ name: 'wallet_id' })
  wallet!: Wallet;

  @Column({
    name: 'amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: Decimal;

  @Column({ name: 'hold_status', type: 'varchar', length: 20 })
  holdStatus!: WalletHoldStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @Column({ name: 'finalized_at', type: 'timestamp', nullable: true })
  finalizedAt!: Date | null;

  @Column({ name: 'released_at', type: 'timestamp', nullable: true })
  releasedAt!: Date | null;

  @OneToMany(
    () => WalletTransaction,
    (walletTransaction) => walletTransaction.hold,
  )
  walletTransactions!: WalletTransaction[];
}
