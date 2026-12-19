import {
  BadRequestException,
  Inject,
  InternalServerErrorException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { DataSource } from 'typeorm';
import { FeeStrategyRegistry } from './fee-strategy.registry';
import {
  FeeRuleParameters,
  PromotionWindow,
} from './strategies/fee-strategy.interface';
import { PromotionFeeStrategy } from './strategies/promotion-fee.strategy';

interface FeeRuleRow {
  calculationType: string;
  billerServiceId: string;
  billerId: string;
  effectiveFrom: Date | string;
  minimumAmount: string;
  maximumAmount: string;
  fixedFee: string | null;
  percentageRate: string | null;
  minimumFee: string | null;
  tierThreshold: string | null;
  feeAtOrBelowThreshold: string | null;
  feeAboveThreshold: string | null;
}

interface PromotionRow {
  billerId: string;
  startsAt: Date | string;
  endsAt: Date | string;
  isActive: boolean;
}

export interface FeeQuote {
  amount: string;
  fee: string;
  total: string;
}

@Injectable()
export class FeeCalculatorService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    private readonly registry: FeeStrategyRegistry,
  ) {}

  async quote(
    billerServiceId: string,
    amountInput: string,
    effectiveAt = new Date(),
  ): Promise<FeeQuote> {
    const amount = this.parseAmount(amountInput);
    const [ruleRow, nextRuleRow] = await this.dataSource.query<FeeRuleRow[]>(
      `
        SELECT
          fr.calculation_type AS "calculationType",
          fr.biller_service_id AS "billerServiceId",
          bs.biller_id AS "billerId",
          fr.effective_from AS "effectiveFrom",
          bs.minimum_amount AS "minimumAmount",
          bs.maximum_amount AS "maximumAmount",
          fr.fixed_fee AS "fixedFee",
          fr.percentage_rate AS "percentageRate",
          fr.minimum_fee AS "minimumFee",
          fr.tier_threshold AS "tierThreshold",
          fr.fee_at_or_below_threshold AS "feeAtOrBelowThreshold",
          fr.fee_above_threshold AS "feeAboveThreshold"
        FROM fee_rule fr
        JOIN biller_service bs
          ON bs.biller_service_id = fr.biller_service_id
        WHERE fr.biller_service_id = $1
          AND fr.is_active = TRUE
          AND fr.effective_from <= $2
          AND (fr.effective_to IS NULL OR fr.effective_to >= $2)
        ORDER BY fr.effective_from DESC
        LIMIT 2
      `,
      [billerServiceId, effectiveAt],
    );
    if (!ruleRow) {
      throw new NotFoundException(
        'No active fee rule is configured for this biller service',
      );
    }
    if (
      nextRuleRow &&
      effectiveFromsMatch(ruleRow.effectiveFrom, nextRuleRow.effectiveFrom)
    ) {
      throw new InternalServerErrorException(
        'Multiple active fee rules have the same latest effective_from',
      );
    }
    if (
      amount.lt(ruleRow.minimumAmount) ||
      amount.gt(ruleRow.maximumAmount)
    ) {
      throw new BadRequestException(
        'amount must be within the configured biller service limits',
      );
    }

    const [promotionRow] = await this.dataSource.query<PromotionRow[]>(
      `
        SELECT
          p.biller_id AS "billerId",
          p.starts_at AS "startsAt",
          p.ends_at AS "endsAt",
          p.is_active AS "isActive"
        FROM promotion p
        WHERE p.biller_id = $1
          AND p.is_active = TRUE
          AND p.starts_at <= $2
          AND p.ends_at >= $2
        ORDER BY p.starts_at DESC
        LIMIT 1
      `,
      [ruleRow.billerId, effectiveAt],
    );

    const rule = this.toFeeRuleParameters(ruleRow);
    const promotion = promotionRow
      ? this.toPromotionWindow(promotionRow)
      : null;
    const strategy = this.registry.get(rule.calculationType);
    const discountedStrategy = new PromotionFeeStrategy(
      strategy,
      promotion,
      effectiveAt,
    );
    const fee = discountedStrategy
      .calculate(amount, rule)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const total = amount
      .plus(fee)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    return {
      amount: amount.toFixed(2),
      fee: fee.toFixed(2),
      total: total.toFixed(2),
    };
  }

  private parseAmount(amountInput: string): Decimal {
    if (!/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(amountInput)) {
      throw new BadRequestException(
        'amount must be a positive decimal with at most two decimal places',
      );
    }
    const amount = new Decimal(amountInput);
    if (!amount.isFinite() || amount.lte(0)) {
      throw new BadRequestException('amount must be greater than zero');
    }
    return amount;
  }

  private toFeeRuleParameters(row: FeeRuleRow): FeeRuleParameters {
    return {
      calculationType: row.calculationType,
      billerServiceId: row.billerServiceId,
      billerId: row.billerId,
      fixedFee: this.toDecimalOrNull(row.fixedFee),
      percentageRate: this.toDecimalOrNull(row.percentageRate),
      minimumFee: this.toDecimalOrNull(row.minimumFee),
      tierThreshold: this.toDecimalOrNull(row.tierThreshold),
      feeAtOrBelowThreshold: this.toDecimalOrNull(
        row.feeAtOrBelowThreshold,
      ),
      feeAboveThreshold: this.toDecimalOrNull(row.feeAboveThreshold),
    };
  }

  private toDecimalOrNull(value: string | null): Decimal | null {
    return value === null ? null : new Decimal(value);
  }

  private toPromotionWindow(row: PromotionRow): PromotionWindow {
    return {
      billerId: row.billerId,
      startsAt:
        row.startsAt instanceof Date ? row.startsAt : new Date(row.startsAt),
      endsAt: row.endsAt instanceof Date ? row.endsAt : new Date(row.endsAt),
      isActive: row.isActive,
    };
  }
}

function effectiveFromsMatch(
  first: Date | string,
  second: Date | string,
): boolean {
  return new Date(first).getTime() === new Date(second).getTime();
}
