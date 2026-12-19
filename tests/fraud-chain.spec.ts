import Decimal from 'decimal.js';
import {
  FraudContext,
  FraudDataPort,
  buildFraudChain,
} from '../src/payment-processing/fraud/fraud-chain';
import {
  PaymentRules,
  loadPaymentRules,
  startOfBusinessDay,
} from '../src/payment-processing/config/payment-rules.config';

const rules: PaymentRules = loadPaymentRules({});
const now = new Date('2026-12-18T10:00:00Z');

function fakeData(overrides: Partial<FraudDataPort> = {}): jest.Mocked<FraudDataPort> {
  return {
    isBlocked: jest.fn().mockResolvedValue(false),
    dailyTotal: jest.fn().mockResolvedValue(new Decimal(0)),
    recentPaymentCount: jest.fn().mockResolvedValue(0),
    blockAccount: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  } as jest.Mocked<FraudDataPort>;
}

function ctx(amount: string, level: 'BASIC' | 'VERIFIED' = 'BASIC'): FraudContext {
  return { userId: 'u1', billAmount: new Decimal(amount), verificationLevel: level, now };
}

describe('payment rules configuration', () => {
  it('uses the brief defaults when nothing is configured', () => {
    expect(rules.dailyLimit.BASIC.toString()).toBe('5000');
    expect(rules.dailyLimit.VERIFIED.toString()).toBe('30000');
    expect(rules.minimumPayment.toString()).toBe('5');
    expect(rules.maximumPayment.toString()).toBe('10000');
    expect(rules.velocity).toEqual({ maxPayments: 5, windowSeconds: 60, blockMinutes: 10 });
  });

  it('reads overrides from the environment instead of code', () => {
    const custom = loadPaymentRules({
      PAYMENT_DAILY_LIMIT_BASIC: '1000',
      PAYMENT_VELOCITY_MAX: '2',
      PAYMENT_BLOCK_MINUTES: '30',
    });
    expect(custom.dailyLimit.BASIC.toString()).toBe('1000');
    expect(custom.velocity.maxPayments).toBe(2);
    expect(custom.velocity.blockMinutes).toBe(30);
  });

  it('rejects invalid configuration values', () => {
    expect(() => loadPaymentRules({ PAYMENT_DAILY_LIMIT_BASIC: 'abc' })).toThrow();
    expect(() => loadPaymentRules({ PAYMENT_VELOCITY_MAX: '0' })).toThrow();
  });

  it('computes the start of the business day in Cairo time', () => {
    // 2026-12-18T22:30Z is 00:30 on the 19th in Cairo (UTC+2 in winter).
    const start = startOfBusinessDay(new Date('2026-12-18T22:30:00Z'), 'Africa/Cairo');
    expect(start.toISOString()).toBe('2026-12-18T22:00:00.000Z');
    const earlier = startOfBusinessDay(new Date('2026-12-18T10:00:00Z'), 'Africa/Cairo');
    expect(earlier.toISOString()).toBe('2026-12-17T22:00:00.000Z');
  });
});

describe('fraud checks as a chain of rules', () => {
  it('passes a normal payment', async () => {
    const chain = buildFraudChain(rules, fakeData());
    await expect(chain.check(ctx('350.00'))).resolves.toEqual({ passed: true });
  });

  it('rejects a blocked account first and runs no other rule', async () => {
    const data = fakeData({ isBlocked: jest.fn().mockResolvedValue(true) });
    const result = await buildFraudChain(rules, data).check(ctx('350'));
    expect(result).toMatchObject({ passed: false, reason: 'ACCOUNT_BLOCKED' });
    expect(data.dailyTotal).not.toHaveBeenCalled();
    expect(data.recentPaymentCount).not.toHaveBeenCalled();
  });

  it.each([
    ['5.00', true],
    ['4.99', false],
    ['10000.00', true],
    ['10000.01', false],
  ])('single-payment bounds: %s passes=%s', async (amount, passes) => {
    const result = await buildFraudChain(rules, fakeData()).check(ctx(amount, 'VERIFIED'));
    expect(result.passed).toBe(passes);
    if (!passes) {
      expect(['AMOUNT_BELOW_MINIMUM', 'AMOUNT_ABOVE_MAXIMUM']).toContain(
        (result as { reason: string }).reason,
      );
    }
  });

  it('applies the basic daily limit of 5,000 EGP including earlier payments', async () => {
    const data = fakeData({ dailyTotal: jest.fn().mockResolvedValue(new Decimal('4900')) });
    const ok = await buildFraudChain(rules, data).check(ctx('100'));
    expect(ok.passed).toBe(true);
    const bad = await buildFraudChain(rules, data).check(ctx('100.01'));
    expect(bad).toMatchObject({ passed: false, reason: 'DAILY_LIMIT_EXCEEDED' });
  });

  it('gives verified accounts the 30,000 EGP daily limit', async () => {
    const data = fakeData({ dailyTotal: jest.fn().mockResolvedValue(new Decimal('25000')) });
    expect((await buildFraudChain(rules, data).check(ctx('5000', 'VERIFIED'))).passed).toBe(true);
    expect((await buildFraudChain(rules, data).check(ctx('5000.01', 'VERIFIED'))).passed).toBe(false);
  });

  it('counts the daily total from the start of the business day', async () => {
    const data = fakeData();
    await buildFraudChain(rules, data).check(ctx('100'));
    const since = data.dailyTotal.mock.calls[0][1];
    expect(since.toISOString()).toBe('2026-12-17T22:00:00.000Z');
  });

  it('blocks the account for 10 minutes on the 6th payment within 60 seconds', async () => {
    const data = fakeData({ recentPaymentCount: jest.fn().mockResolvedValue(5) });
    const result = await buildFraudChain(rules, data).check(ctx('50'));
    expect(result).toMatchObject({ passed: false, reason: 'VELOCITY_EXCEEDED' });
    expect(data.recentPaymentCount).toHaveBeenCalledWith('u1', new Date('2026-12-18T09:59:00Z'));
    expect(data.blockAccount).toHaveBeenCalledWith(
      'u1',
      new Date('2026-12-18T10:10:00Z'),
      expect.stringContaining('velocity'),
    );
  });

  it('allows the 5th payment within 60 seconds', async () => {
    const data = fakeData({ recentPaymentCount: jest.fn().mockResolvedValue(4) });
    expect((await buildFraudChain(rules, data).check(ctx('50'))).passed).toBe(true);
    expect(data.blockAccount).not.toHaveBeenCalled();
  });
});
