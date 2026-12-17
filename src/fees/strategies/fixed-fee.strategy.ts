import { InternalServerErrorException, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { FeeRuleParameters, FeeStrategy } from './fee-strategy.interface';

@Injectable()
export class FixedFeeStrategy implements FeeStrategy {
  calculate(_amount: Decimal, rule: FeeRuleParameters): Decimal {
    const fee = rule.fixedFee;
    if (!fee || fee.isNegative()) {
      throw new InternalServerErrorException(
        'The active fixed fee rule has an invalid fixed_fee',
      );
    }
    return fee.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }
}
