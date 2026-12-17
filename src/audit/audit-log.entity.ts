import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserAccount } from '../accounts/entities/user-account.entity';
import { WalletTransaction } from '../wallet/entities/wallet-transaction.entity';

@Entity({ name: 'audit_log' })
export class AuditLog {
  @PrimaryGeneratedColumn('uuid', { name: 'audit_log_id' })
  auditLogId!: string;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId!: string | null;

  @ManyToOne(() => UserAccount, { nullable: true })
  @JoinColumn({ name: 'actor_user_id' })
  actorUser!: UserAccount | null;

  @Column({ name: 'wallet_transaction_id', type: 'uuid', nullable: true })
  walletTransactionId!: string | null;

  @ManyToOne(() => WalletTransaction, { nullable: true })
  @JoinColumn({ name: 'wallet_transaction_id' })
  walletTransaction!: WalletTransaction | null;

  @Column({ name: 'actor_type', type: 'varchar', length: 30 })
  actorType!: string;

  @Column({ name: 'actor_identifier', type: 'varchar', length: 255 })
  actorIdentifier!: string;

  @Column({ name: 'action_type', type: 'varchar', length: 100 })
  actionType!: string;

  @Column({ name: 'target_type', type: 'varchar', length: 50 })
  targetType!: string;

  @Column({ name: 'target_id', type: 'varchar', length: 255 })
  targetId!: string;

  @Column({ name: 'reason', type: 'varchar', length: 500 })
  reason!: string;

  @CreateDateColumn({ name: 'occurred_at', type: 'timestamp' })
  occurredAt!: Date;
}
