import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { FixedFeeStrategy } from './strategies/fixed-fee.strategy';
import { PercentageFeeStrategy } from './strategies/percentage-fee.strategy';
import { TieredFeeStrategy } from './strategies/tiered-fee.strategy';
import {
  FeeCalculationType,
  FeeStrategy,
} from './strategies/fee-strategy.interface';

@Injectable()
export class FeeStrategyRegistry {
  private readonly strategies: ReadonlyMap<string, FeeStrategy>;

  constructor(
    fixed: FixedFeeStrategy,
    percentage: PercentageFeeStrategy,
    tiered: TieredFeeStrategy,
  ) {
    this.strategies = new Map<string, FeeStrategy>([
      [FeeCalculationType.FIXED, fixed],
      [FeeCalculationType.PERCENTAGE, percentage],
      [FeeCalculationType.TIERED, tiered],
    ]);
  }

  get(calculationType: string): FeeStrategy {
    const strategy = this.strategies.get(calculationType);
    if (!strategy) {
      throw new InternalServerErrorException(
        `Unsupported fee calculation_type: ${calculationType}`,
      );
    }
    return strategy;
  }
}
