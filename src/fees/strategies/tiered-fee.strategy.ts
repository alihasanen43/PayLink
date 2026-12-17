import { InternalServerErrorException, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { FeeRuleParameters, FeeStrategy } from './fee-strategy.interface';

@Injectable()
export class TieredFeeStrategy implements FeeStrategy {
  calculate(amount: Decimal, rule: FeeRuleParameters): Decimal {
    const threshold = rule.tierThreshold;
    const feeAtOrBelow = rule.feeAtOrBelowThreshold;
    const feeAbove = rule.feeAboveThreshold;
    if (
      !threshold ||
      threshold.isNegative() ||
      !feeAtOrBelow ||
      feeAtOrBelow.isNegative() ||
      !feeAbove ||
      feeAbove.isNegative()
    ) {
      throw new InternalServerErrorException(
        'The active tiered fee rule has invalid tier parameters',
      );
    }

    const fee = amount.lte(threshold) ? feeAtOrBelow : feeAbove;
    return fee.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }
}
