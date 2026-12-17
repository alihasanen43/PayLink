import { InternalServerErrorException, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { FeeRuleParameters, FeeStrategy } from './fee-strategy.interface';

@Injectable()
export class PercentageFeeStrategy implements FeeStrategy {
  calculate(amount: Decimal, rule: FeeRuleParameters): Decimal {
    const rate = rule.percentageRate;
    const minimum = rule.minimumFee;
    if (!rate || rate.isNegative() || (minimum && minimum.isNegative())) {
      throw new InternalServerErrorException(
        'The active percentage fee rule has invalid percentage parameters',
      );
    }

    const calculatedFee = amount.mul(rate).div(100);
    const fee = minimum ? Decimal.max(calculatedFee, minimum) : calculatedFee;
    return fee.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }
}
