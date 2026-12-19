import Decimal from 'decimal.js';
import {
  PaymentRules,
  startOfBusinessDay,
} from '../config/payment-rules.config';

export type VerificationLevelName = 'BASIC' | 'VERIFIED';

export interface FraudContext {
  userId: string;
  /** Limits apply to the bill amount, not the fee (open question Q-44). */
  billAmount: Decimal;
  verificationLevel: VerificationLevelName;
  now: Date;
}

export type FraudReason =
  | 'ACCOUNT_BLOCKED'
  | 'AMOUNT_BELOW_MINIMUM'
  | 'AMOUNT_ABOVE_MAXIMUM'
  | 'DAILY_LIMIT_EXCEEDED'
  | 'VELOCITY_EXCEEDED';

export type FraudResult =
  | { passed: true }
  | { passed: false; reason: FraudReason; message: string };

/** What the rules need from storage; implemented against PostgreSQL in production. */
export interface FraudDataPort {
  isBlocked(userId: string, now: Date): Promise<boolean>;
  /** Sum of bill amounts of in-progress and successful payments since `since`. */
  dailyTotal(userId: string, since: Date): Promise<Decimal>;
  /** Number of payments the user started at or after `since`. */
  recentPaymentCount(userId: string, since: Date): Promise<number>;
  blockAccount(userId: string, until: Date, reason: string): Promise<void>;
}

/**
 * Chain of Responsibility: each rule either rejects the payment or hands over
 * to the next rule. New rules are added without touching existing ones.
 */
export abstract class FraudRule {
  private next: FraudRule | null = null;

  setNext(next: FraudRule): FraudRule {
    this.next = next;
    return next;
  }

  async check(context: FraudContext): Promise<FraudResult> {
    const result = await this.evaluate(context);
    if (!result.passed) return result;
    return this.next ? this.next.check(context) : { passed: true };
  }

  protected abstract evaluate(context: FraudContext): Promise<FraudResult>;
}

const PASS: FraudResult = { passed: true };

export class BlockedAccountRule extends FraudRule {
  constructor(private readonly data: FraudDataPort) {
    super();
  }

  protected async evaluate(context: FraudContext): Promise<FraudResult> {
    if (await this.data.isBlocked(context.userId, context.now)) {
      return {
        passed: false,
        reason: 'ACCOUNT_BLOCKED',
        message: 'This account is currently blocked from making payments',
      };
    }
    return PASS;
  }
}

export class VelocityRule extends FraudRule {
  constructor(
    private readonly rules: PaymentRules,
    private readonly data: FraudDataPort,
  ) {
    super();
  }

  protected async evaluate(context: FraudContext): Promise<FraudResult> {
    const { maxPayments, windowSeconds, blockMinutes } = this.rules.velocity;
    const since = new Date(context.now.getTime() - windowSeconds * 1000);
    const recent = await this.data.recentPaymentCount(context.userId, since);
    if (recent >= maxPayments) {
      const until = new Date(context.now.getTime() + blockMinutes * 60_000);
      await this.data.blockAccount(
        context.userId,
        until,
        `velocity rule: more than ${maxPayments} payments in ${windowSeconds} seconds`,
      );
      return {
        passed: false,
        reason: 'VELOCITY_EXCEEDED',
        message: `Too many payments in a short time; the account is blocked for ${blockMinutes} minutes`,
      };
    }
    return PASS;
  }
}

export class AmountBoundsRule extends FraudRule {
  constructor(private readonly rules: PaymentRules) {
    super();
  }

  protected async evaluate(context: FraudContext): Promise<FraudResult> {
    if (context.billAmount.lt(this.rules.minimumPayment)) {
      return {
        passed: false,
        reason: 'AMOUNT_BELOW_MINIMUM',
        message: `The minimum payment is ${this.rules.minimumPayment.toFixed(2)} EGP`,
      };
    }
    if (context.billAmount.gt(this.rules.maximumPayment)) {
      return {
        passed: false,
        reason: 'AMOUNT_ABOVE_MAXIMUM',
        message: `The maximum single payment is ${this.rules.maximumPayment.toFixed(2)} EGP`,
      };
    }
    return PASS;
  }
}

export class DailyLimitRule extends FraudRule {
  constructor(
    private readonly rules: PaymentRules,
    private readonly data: FraudDataPort,
  ) {
    super();
  }

  protected async evaluate(context: FraudContext): Promise<FraudResult> {
    const since = startOfBusinessDay(context.now, this.rules.businessDayTimeZone);
    const used = await this.data.dailyTotal(context.userId, since);
    const limit = this.rules.dailyLimit[context.verificationLevel];
    if (used.plus(context.billAmount).gt(limit)) {
      return {
        passed: false,
        reason: 'DAILY_LIMIT_EXCEEDED',
        message: `This payment would exceed the daily limit of ${limit.toFixed(2)} EGP`,
      };
    }
    return PASS;
  }
}

/** Order: blocked, velocity, amount bounds, daily limit. */
export function buildFraudChain(rules: PaymentRules, data: FraudDataPort): FraudRule {
  const head = new BlockedAccountRule(data);
  head
    .setNext(new VelocityRule(rules, data))
    .setNext(new AmountBoundsRule(rules))
    .setNext(new DailyLimitRule(rules, data));
  return head;
}
