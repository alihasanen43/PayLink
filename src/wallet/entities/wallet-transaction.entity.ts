import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import Decimal from 'decimal.js';
import { decimalTransformer } from '../../database/decimal.transformer';
import { LedgerEntry } from './ledger-entry.entity';
import { TopUp } from './top-up.entity';
import { WalletHold } from './wallet-hold.entity';

@Entity({ name: 'wallet_transaction' })
@Index('UQ_wallet_transaction_operation_key', ['operationKey'], { unique: true })
@Check('CHK_wallet_transaction_amount_positive', '"amount" > 0')
export class WalletTransaction {
  @PrimaryGeneratedColumn('uuid', { name: 'wallet_transaction_id' })
  walletTransactionId!: string;

  @Column({ name: 'payment_id', type: 'uuid', nullable: true })
  paymentId!: string | null;

  @Column({ name: 'hold_id', type: 'uuid', nullable: true })
  holdId!: string | null;

  @ManyToOne(
    () => WalletHold,
    (walletHold) => walletHold.walletTransactions,
    { nullable: true },
  )
  @JoinColumn({ name: 'hold_id' })
  hold!: WalletHold | null;

  @Column({ name: 'top_up_id', type: 'uuid', nullable: true, unique: true })
  topUpId!: string | null;

  @OneToOne(() => TopUp, (topUp) => topUp.walletTransaction, {
    nullable: true,
  })
  @JoinColumn({ name: 'top_up_id' })
  topUp?: TopUp | null;

  @Column({ name: 'commission_id', type: 'uuid', nullable: true, unique: true })
  commissionId!: string | null;

  @Column({
    name: 'refund_request_id',
    type: 'uuid',
    nullable: true,
    unique: true,
  })
  refundRequestId!: string | null;

  @Column({ name: 'operation_type', type: 'varchar', length: 50 })
  operationType!: string;

  @Column({
    name: 'amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: Decimal;

  @Column({ name: 'operation_key', type: 'varchar', length: 255 })
  operationKey!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @OneToMany(
    () => LedgerEntry,
    (ledgerEntry) => ledgerEntry.walletTransaction,
  )
  ledgerEntries!: LedgerEntry[];
}
