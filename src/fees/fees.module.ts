import { Module } from '@nestjs/common';
import { CommissionService } from './commission.service';
import { FeeCalculatorService } from './fee-calculator.service';
import { FeeStrategyRegistry } from './fee-strategy.registry';
import { FeesController } from './fees.controller';
import { FixedFeeStrategy } from './strategies/fixed-fee.strategy';
import { PercentageFeeStrategy } from './strategies/percentage-fee.strategy';
import { TieredFeeStrategy } from './strategies/tiered-fee.strategy';

@Module({
  controllers: [FeesController],
  providers: [
    FeeCalculatorService,
    CommissionService,
    FeeStrategyRegistry,
    FixedFeeStrategy,
    PercentageFeeStrategy,
    TieredFeeStrategy,
  ],
  exports: [FeeCalculatorService, CommissionService],
})
export class FeesModule {}
