import Decimal from 'decimal.js';
import {
  FeeRuleParameters,
  FeeStrategy,
  PromotionWindow,
} from './fee-strategy.interface';

export class PromotionFeeStrategy implements FeeStrategy {
  constructor(
    private readonly strategy: FeeStrategy,
    private readonly promotion: PromotionWindow | null,
    private readonly effectiveAt: Date,
  ) {}

  calculate(amount: Decimal, rule: FeeRuleParameters): Decimal {
    const promotion = this.promotion;
    if (
      promotion?.isActive &&
      promotion.billerId === rule.billerId &&
      this.effectiveAt >= promotion.startsAt &&
      this.effectiveAt <= promotion.endsAt
    ) {
      return new Decimal(0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    }

    return this.strategy
      .calculate(amount, rule)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }
}
