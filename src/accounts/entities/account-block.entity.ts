import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserAccount } from './user-account.entity';

@Entity({ name: 'account_block' })
@Index('UQ_account_block_active_account', ['accountId'], {
  unique: true,
  where: '"lifted_at" IS NULL',
})
export class AccountBlock {
  @PrimaryGeneratedColumn('uuid', { name: 'account_block_id' })
  accountBlockId!: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @ManyToOne(() => UserAccount, { nullable: false })
  @JoinColumn({ name: 'account_id' })
  account!: UserAccount;

  @Column({ name: 'created_by_user_id', type: 'uuid', nullable: true })
  createdByUserId!: string | null;

  @Column({ name: 'lifted_by_user_id', type: 'uuid', nullable: true })
  liftedByUserId!: string | null;

  @Column({ name: 'block_source', type: 'varchar', length: 30 })
  blockSource!: string;

  @Column({ name: 'reason', type: 'varchar', length: 500 })
  reason!: string;

  @CreateDateColumn({ name: 'blocked_at', type: 'timestamp' })
  blockedAt!: Date;

  @Column({ name: 'blocked_until', type: 'timestamp', nullable: true })
  blockedUntil!: Date | null;

  @Column({ name: 'lifted_at', type: 'timestamp', nullable: true })
  liftedAt!: Date | null;
}
