import { Logger } from '@nestjs/common';
import { loadPaymentRules } from '../src/payment-processing/config/payment-rules.config';
import { RequeryPaymentCommand, RequeryService, UnavailableBillerStatus } from '../src/payment-processing/requery.service';
import { PaymentRepository } from '../src/payment-processing/payment.repository';
import { PaymentsService } from '../src/payment-processing/payments.service';
import { BillerStatus, BillerStatusPort } from '../src/payment-processing/ports';

const attempt = {
  requeryAttemptId: 'attempt-1',
  paymentId: 'payment-1',
  attemptNumber: 1,
  billerName: 'ElectroCo',
  paymentReference: 'PL-100',
};

function commandHarness(answer: BillerStatus = 'UNAVAILABLE', billerName = 'ElectroCo') {
  const status = { queryStatus: jest.fn().mockResolvedValue(answer) };
  const payments = { applyBillerOutcome: jest.fn().mockResolvedValue(undefined) };
  const repo = { recordRequeryResult: jest.fn().mockResolvedValue(undefined) };
  const logger = { warn: jest.fn() } as unknown as Logger;
  const command = new RequeryPaymentCommand(
    { ...attempt, billerName },
    status as unknown as BillerStatusPort,
    payments as unknown as PaymentsService,
    repo as unknown as PaymentRepository,
    3,
    logger,
  );
  return { command, status, payments, repo, logger };
}

function serviceHarness(options: {
  due?: typeof attempt[];
  claimed?: boolean[];
  answer?: BillerStatus;
  queryError?: Error;
  stale?: Array<{ paymentId: string }>;
} = {}) {
  let claimIndex = 0;
  const repo = {
    findDueRequeries: jest.fn().mockResolvedValue(options.due ?? []),
    claimRequery: jest.fn().mockImplementation(async () => options.claimed?.[claimIndex++] ?? true),
    recordRequeryResult: jest.fn().mockResolvedValue(undefined),
    findStalePending: jest.fn().mockResolvedValue(options.stale ?? []),
  };
  const payments = {
    applyBillerOutcome: jest.fn().mockResolvedValue(undefined),
    markUnknown: jest.fn().mockResolvedValue(undefined),
  };
  const status = {
    queryStatus: options.queryError
      ? jest.fn().mockRejectedValue(options.queryError)
      : jest.fn().mockResolvedValue(options.answer ?? 'UNAVAILABLE'),
  };
  const rules = loadPaymentRules({ PAYMENT_CALLBACK_WINDOW_MINUTES: '10' });
  const service = new RequeryService(
    repo as unknown as PaymentRepository,
    payments as unknown as PaymentsService,
    status as unknown as BillerStatusPort,
    rules,
  );
  return { service, repo, payments, status };
}

describe('RequeryPaymentCommand', () => {
  it('resolves a payment when the original biller reference is reported paid', async () => {
    const { command, status, payments, repo } = commandHarness('PAID');
    await expect(command.execute()).resolves.toBe('RESOLVED');
    expect(status.queryStatus).toHaveBeenCalledWith(expect.any(String), 'PL-100');
    expect(payments.applyBillerOutcome).toHaveBeenCalledWith('payment-1', 'SUCCESS', 'requery');
    expect(repo.recordRequeryResult).toHaveBeenCalledWith('attempt-1', 'PAID');
  });

  it('fails and releases through PaymentsService when the biller reports refused', async () => {
    const { command, payments, repo } = commandHarness('REFUSED');
    await expect(command.execute()).resolves.toBe('RESOLVED');
    expect(payments.applyBillerOutcome).toHaveBeenCalledWith('payment-1', 'FAILED', 'requery', {
      reason: 'The biller reports it did not receive the payment',
    });
    expect(repo.recordRequeryResult).toHaveBeenCalledWith('attempt-1', 'REFUSED');
  });

  it.each(['PENDING', 'UNAVAILABLE'] as const)('keeps the payment Unknown for a %s answer', async (answer) => {
    const { command, payments } = commandHarness(answer);
    await expect(command.execute()).resolves.toBe('STILL_UNKNOWN');
    expect(payments.applyBillerOutcome).not.toHaveBeenCalled();
  });

  it('does not query a biller when the catalog name has no registered adapter', async () => {
    const { command, status, repo } = commandHarness('PAID', 'Unknown Provider');
    await expect(command.execute()).resolves.toBe('STILL_UNKNOWN');
    expect(status.queryStatus).not.toHaveBeenCalled();
    expect(repo.recordRequeryResult).toHaveBeenCalledWith('attempt-1', 'UNAVAILABLE');
  });

  it('warns after the configured final attempt remains unavailable', async () => {
    const { logger } = commandHarness('UNAVAILABLE');
    const finalCommand = new RequeryPaymentCommand(
      { ...attempt, attemptNumber: 3 },
      { queryStatus: jest.fn().mockResolvedValue('UNAVAILABLE') },
      { applyBillerOutcome: jest.fn() } as unknown as PaymentsService,
      { recordRequeryResult: jest.fn() } as unknown as PaymentRepository,
      3,
      logger,
    );
    await expect(finalCommand.execute()).resolves.toBe('STILL_UNKNOWN');
    expect((logger as unknown as { warn: jest.Mock }).warn).toHaveBeenCalledWith(expect.stringContaining('after 3 re-queries'));
  });
});

describe('RequeryService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.PAYMENT_REQUERY_POLL_MS;
  });

  it('claims due attempts, skips already-claimed rows and counts resolved payments', async () => {
    const second = { ...attempt, requeryAttemptId: 'attempt-2', attemptNumber: 2 };
    const { service, repo, payments, status } = serviceHarness({
      due: [attempt, second],
      claimed: [false, true],
      answer: 'PAID',
    });
    await expect(service.runDue(new Date())).resolves.toEqual({ checked: 1, resolved: 1 });
    expect(repo.claimRequery).toHaveBeenCalledTimes(2);
    expect(status.queryStatus).toHaveBeenCalledTimes(1);
    expect(payments.applyBillerOutcome).toHaveBeenCalledTimes(1);
  });

  it('records a claimed attempt even when the provider query throws and continues the cycle', async () => {
    const { service, status } = serviceHarness({ due: [attempt], queryError: new Error('provider offline') });
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await expect(service.runDue()).resolves.toEqual({ checked: 1, resolved: 0 });
    expect(status.queryStatus).toHaveBeenCalledTimes(1);
    expect(logger).toHaveBeenCalledWith(expect.stringContaining('provider offline'));
  });

  it('expires each stale TopUpNet payment using the configured callback window', async () => {
    const { service, repo, payments } = serviceHarness({ stale: [{ paymentId: 'p1' }, { paymentId: 'p2' }] });
    const now = new Date('2026-12-18T12:00:00Z');
    await expect(service.expireStalePending(now)).resolves.toBe(2);
    expect(repo.findStalePending).toHaveBeenCalledWith(new Date(now.getTime() - 10 * 60_000));
    expect(payments.markUnknown).toHaveBeenNthCalledWith(1, 'p1', expect.any(Error));
    expect(payments.markUnknown).toHaveBeenNthCalledWith(2, 'p2', expect.any(Error));
  });

  it('runs expiry and re-query work during a tick', async () => {
    const { service, payments, repo } = serviceHarness({ stale: [{ paymentId: 'p1' }] });
    const expired = jest.spyOn(service, 'expireStalePending');
    const due = jest.spyOn(service, 'runDue').mockResolvedValue({ checked: 2, resolved: 1 });
    await service.tick(new Date());
    expect(expired).toHaveBeenCalledTimes(1);
    expect(due).toHaveBeenCalledTimes(1);
    expect(payments.markUnknown).toHaveBeenCalledWith('p1', expect.any(Error));
    expect(repo.findStalePending).toHaveBeenCalledTimes(1);
  });

  it('logs an expiry/re-query cycle failure without leaking a rejected promise', async () => {
    const { service } = serviceHarness();
    jest.spyOn(service, 'expireStalePending').mockRejectedValue(new Error('database down'));
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await expect(service.tick()).resolves.toBeUndefined();
    expect(logger).toHaveBeenCalledWith(expect.stringContaining('database down'));
  });

  it('starts and clears its polling timer when polling is enabled', () => {
    process.env.PAYMENT_REQUERY_POLL_MS = '1000';
    const timer = { unref: jest.fn() } as unknown as NodeJS.Timeout;
    const schedule = jest.spyOn(global, 'setInterval').mockReturnValue(timer);
    const clear = jest.spyOn(global, 'clearInterval').mockImplementation(() => undefined);
    const { service } = serviceHarness();
    service.onModuleInit();
    expect(schedule).toHaveBeenCalledWith(expect.any(Function), 1000);
    expect(timer.unref).toHaveBeenCalledTimes(1);
    service.onModuleDestroy();
    expect(clear).toHaveBeenCalledWith(timer);
  });

  it('does not create a polling timer when the configured interval is zero', () => {
    process.env.PAYMENT_REQUERY_POLL_MS = '0';
    const schedule = jest.spyOn(global, 'setInterval');
    const { service } = serviceHarness();
    service.onModuleInit();
    expect(schedule).not.toHaveBeenCalled();
    service.onModuleDestroy();
  });

  it('provides an explicit unavailable status response until an adapter supports status lookup', async () => {
    await expect(new UnavailableBillerStatus().queryStatus()).resolves.toBe('UNAVAILABLE');
  });
});
