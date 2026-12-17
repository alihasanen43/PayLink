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
import { UserAccount } from '../../accounts/entities/user-account.entity';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { CommissionRule } from './commission-rule.entity';

export enum CommissionStatus {
  CREDITED = 'CREDITED',
}

@Entity({ name: 'commission' })
@Index('UQ_commission_payment_id', ['paymentId'], { unique: true })
@Check('CHK_commission_service_fee_nonnegative', '"service_fee_amount" >= 0')
@Check(
  'CHK_commission_rate_range',
  '"commission_rate" >= 0 AND "commission_rate" <= 100',
)
@Check(
  'CHK_commission_amount_positive',
  '"commission_amount" > 0 AND "commission_amount" <= "service_fee_amount"',
)
@Check('CHK_commission_status', `"commission_status" IN ('CREDITED')`)
export class Commission {
  @PrimaryGeneratedColumn('uuid', { name: 'commission_id' })
  commissionId!: string;

  @Column({ name: 'payment_id', type: 'uuid' })
  paymentId!: string;

  @Column({ name: 'commission_rule_id', type: 'uuid' })
  commissionRuleId!: string;

  @ManyToOne(() => CommissionRule, { nullable: false })
  @JoinColumn({ name: 'commission_rule_id' })
  commissionRule!: CommissionRule;

  @Column({ name: 'agent_user_id', type: 'uuid' })
  agentUserId!: string;

  @ManyToOne(() => UserAccount, { nullable: false })
  @JoinColumn({ name: 'agent_user_id' })
  agent!: UserAccount;

  @Column({ name: 'agent_wallet_id', type: 'uuid' })
  agentWalletId!: string;

  @ManyToOne(() => Wallet, { nullable: false })
  @JoinColumn({ name: 'agent_wallet_id' })
  agentWallet!: Wallet;

  @Column({
    name: 'service_fee_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  serviceFeeAmount!: Decimal;

  @Column({
    name: 'commission_rate',
    type: 'numeric',
    precision: 7,
    scale: 4,
    transformer: decimalTransformer,
  })
  commissionRate!: Decimal;

  @Column({
    name: 'commission_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  commissionAmount!: Decimal;

  @Column({ name: 'commission_status', type: 'varchar', length: 20 })
  commissionStatus!: CommissionStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @Column({ name: 'credited_at', type: 'timestamp' })
  creditedAt!: Date;
}
