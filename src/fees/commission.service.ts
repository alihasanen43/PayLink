import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { EntityManager } from 'typeorm';
import { Commission, CommissionStatus } from './entities/commission.entity';

interface EligiblePaymentRow {
  agentUserId: string | null;
  agentWalletId: string | null;
  agentWalletCurrencyCode: string | null;
  serviceFeeAmount: string;
}

interface CommissionRuleRow {
  commissionRuleId: string;
  commissionRate: string;
}

export interface CommissionCalculation {
  commissionRuleId: string;
  agentUserId: string;
  agentWalletId: string;
  agentWalletCurrencyCode: string;
  serviceFeeAmount: Decimal;
  commissionRate: Decimal;
  commissionAmount: Decimal;
}

@Injectable()
export class CommissionService {
  async calculateForPayment(
    paymentId: string,
    serviceFeeAmount: Decimal,
    effectiveAt: Date,
    manager: EntityManager,
  ): Promise<CommissionCalculation | null> {
    const [payment] = await manager.query<EligiblePaymentRow[]>(
      `
        SELECT
          p.agent_user_id AS "agentUserId",
          agent_wallet.wallet_id AS "agentWalletId",
          agent_wallet.currency_code AS "agentWalletCurrencyCode",
          p.service_fee AS "serviceFeeAmount"
        FROM payment p
        LEFT JOIN wallet agent_wallet
          ON agent_wallet.owner_user_id = p.agent_user_id
        WHERE p.payment_id = $1
      `,
      [paymentId],
    );
    if (!payment) {
      throw new NotFoundException(`Payment ${paymentId} was not found`);
    }
    if (!new Decimal(payment.serviceFeeAmount).eq(serviceFeeAmount)) {
      throw new ConflictException(
        'Commission service fee must match the payment service fee',
      );
    }
    if (serviceFeeAmount.lte(0)) {
      return null;
    }
    if (!payment.agentUserId) {
      return null;
    }
    if (!payment.agentWalletId || !payment.agentWalletCurrencyCode) {
      throw new ConflictException(
        'The payment agent does not have an initialized wallet',
      );
    }

    const [rule] = await manager.query<CommissionRuleRow[]>(
      `
        SELECT
          commission_rule_id AS "commissionRuleId",
          commission_rate AS "commissionRate"
        FROM commission_rule
        WHERE is_active = TRUE
          AND effective_from <= $1
          AND (effective_to IS NULL OR effective_to >= $1)
        ORDER BY effective_from DESC
        LIMIT 1
        FOR SHARE
      `,
      [effectiveAt],
    );
    if (!rule) {
      throw new NotFoundException(
        'No active commission rule is configured for this payment',
      );
    }

    const commissionRate = new Decimal(rule.commissionRate);
    if (
      !commissionRate.isFinite() ||
      commissionRate.isNegative() ||
      commissionRate.greaterThan(100)
    ) {
      throw new InternalServerErrorException(
        'The active commission rule has an invalid commission_rate',
      );
    }
    const commissionAmount = serviceFeeAmount
      .mul(commissionRate)
      .div(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (commissionAmount.isZero()) {
      return null;
    }

    return {
      commissionRuleId: rule.commissionRuleId,
      agentUserId: payment.agentUserId,
      agentWalletId: payment.agentWalletId,
      agentWalletCurrencyCode: payment.agentWalletCurrencyCode,
      serviceFeeAmount,
      commissionRate,
      commissionAmount,
    };
  }

  async record(
    manager: EntityManager,
    paymentId: string,
    calculation: CommissionCalculation,
    creditedAt: Date,
  ): Promise<Commission> {
    const repository = manager.getRepository(Commission);
    return repository.save(
      repository.create({
        paymentId,
        commissionRuleId: calculation.commissionRuleId,
        agentUserId: calculation.agentUserId,
        agentWalletId: calculation.agentWalletId,
        serviceFeeAmount: calculation.serviceFeeAmount,
        commissionRate: calculation.commissionRate,
        commissionAmount: calculation.commissionAmount,
        commissionStatus: CommissionStatus.CREDITED,
        creditedAt,
      }),
    );
  }
}
