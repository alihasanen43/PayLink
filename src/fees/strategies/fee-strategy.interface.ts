import Decimal from 'decimal.js';

export enum FeeCalculationType {
  FIXED = 'FIXED',
  PERCENTAGE = 'PERCENTAGE',
  TIERED = 'TIERED',
}

export interface FeeRuleParameters {
  calculationType: string;
  billerServiceId: string;
  billerId: string;
  fixedFee: Decimal | null;
  percentageRate: Decimal | null;
  minimumFee: Decimal | null;
  tierThreshold: Decimal | null;
  feeAtOrBelowThreshold: Decimal | null;
  feeAboveThreshold: Decimal | null;
}

export interface PromotionWindow {
  billerId: string;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
}

export interface FeeStrategy {
  calculate(amount: Decimal, rule: FeeRuleParameters): Decimal;
}
