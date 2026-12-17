import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import Decimal from 'decimal.js';
import { decimalTransformer } from '../../database/decimal.transformer';
import { UserAccount } from '../../accounts/entities/user-account.entity';

@Entity({ name: 'commission_rule' })
@Check(
  'CHK_commission_rule_rate_range',
  '"commission_rate" >= 0 AND "commission_rate" <= 100',
)
@Check(
  'CHK_commission_rule_effective_range',
  '"effective_to" IS NULL OR "effective_to" >= "effective_from"',
)
export class CommissionRule {
  @PrimaryGeneratedColumn('uuid', { name: 'commission_rule_id' })
  commissionRuleId!: string;

  @Column({
    name: 'commission_rate',
    type: 'numeric',
    precision: 7,
    scale: 4,
    transformer: decimalTransformer,
  })
  commissionRate!: Decimal;

  @Column({ name: 'effective_from', type: 'timestamp' })
  effectiveFrom!: Date;

  @Column({ name: 'effective_to', type: 'timestamp', nullable: true })
  effectiveTo!: Date | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'updated_by_user_id', type: 'uuid', nullable: true })
  updatedByUserId!: string | null;

  @ManyToOne(() => UserAccount, { nullable: true })
  @JoinColumn({ name: 'updated_by_user_id' })
  updatedBy!: UserAccount | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;
}
