import { EventBus } from '../src/events/event-bus.service';
import { BadRequestException, Logger, UnauthorizedException } from '@nestjs/common';
import { BillerTimeoutError } from '../src/biller-integration/clients/biller-client.errors';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';
import { TopUpNetAdapter } from '../src/biller-integration/adapters/topupnet.adapter';
import { TopUpNetService } from '../src/biller-integration/services/topupnet.service';
import { BillerCallbackService } from '../src/payment-processing/biller-callback.service';
import { PaymentEventBus, PaymentNotification } from '../src/payment-processing/payment-event-bus';
import { PaymentRepository } from '../src/payment-processing/payment.repository';
import { PaymentsService } from '../src/payment-processing/payments.service';
import { BillerStatus, BillerStatusPort } from '../src/payment-processing/ports';
import { RequeryService } from '../src/payment-processing/requery.service';
import { Harness, createHarness, describeDb } from './support/payment-harness';

describeDb('Asynchronous biller results (PostgreSQL integration)', () => {
  let h: Harness;
  let payments: PaymentsService;
  let callbacks: BillerCallbackService;
  let requery: RequeryService;
  let repo: PaymentRepository;
  let events: PaymentNotification[];
  let statusAnswer: BillerStatus;
  const statusCalls: string[] = [];

  beforeAll(async () => {
    h = await createHarness({ PAYMENT_CALLBACK_WINDOW_MINUTES: '10' });
    h.billers
      .on(BillerCode.ELECTRO_CO, async () => {
        throw new BillerTimeoutError('timed out', 'ELECTRO_CO');
      })
      .on(BillerCode.TOP_UP_NET, async (r) => ({ status: 'PENDING', externalPaymentReference: `T-${r.paymentReference}` }));
    const bus = new PaymentEventBus();
    events = [];
    bus.subscribe((e) => {
      events.push(e);
    });
    repo = new PaymentRepository(h.dataSource);
    payments = new PaymentsService(h.dataSource, h.fees, h.wallet, h.billers, bus, h.rules, repo, new EventBus(h.dataSource));
    const topUpNet = new TopUpNetService(new TopUpNetAdapter());
    callbacks = new BillerCallbackService(repo, payments, topUpNet, {});
    const status: BillerStatusPort = {
      queryStatus: async (_code, reference) => {
        statusCalls.push(reference);
        return statusAnswer;
      },
    };
    requery = new RequeryService(repo, payments, status, h.rules);
  });

  afterAll(async () => {
    await h.close();
  });

  beforeEach(() => {
    events.length = 0;
    statusCalls.length = 0;
    statusAnswer = 'UNAVAILABLE';
  });

  const pay = (customerUserId: string, service: string, over: Record<string, unknown> = {}) =>
    payments.pay({
      idempotencyKey: `k-${Math.random().toString(36).slice(2)}`,
      customerUserId,
      billerServiceId: service,
      amount: '100.00',
      customerInputs: { phoneNumber: '01012345678' },
      ...over,
    });

  const topUpPending = async (balance = '1000') => {
    const c = await h.createCustomer({ balance });
    const p = await pay(c.userId, h.services.topup);
    expect(p.state).toBe('SENT_TO_BILLER');
    return { c, p };
  };

  const unknownPayment = async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const p = await pay(c.userId, h.services.electro, { customerInputs: { meterNumber: 'SLOW-12S' } });
    expect(p.state).toBe('UNKNOWN');
    return { c, p };
  };

  describe('TopUpNet callbacks', () => {
    it('completes the payment when a success callback arrives', async () => {
      const { c, p } = await topUpPending();
      const res = await callbacks.handleTopUpNet({ paymentReference: p.paymentReference, eventId: 'e1', status: 'success' });
      expect(res.result).toBe('APPLIED');
      expect((await payments.getByReference(p.paymentReference)).state).toBe('COMPLETED');
      expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '0.00' });
    });

    // Hard case 6
    it('HC6: a duplicate "success" callback completes the payment once and is ignored and logged', async () => {
      const { c, p } = await topUpPending();
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const payload = { paymentReference: p.paymentReference, eventId: 'dup-1', status: 'success' as const };
      const first = await callbacks.handleTopUpNet(payload);
      const second = await callbacks.handleTopUpNet({ ...payload });

      expect(first.result).toBe('APPLIED');
      expect(second.result).toBe('DUPLICATE_IGNORED');
      expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '0.00' });
      expect(events.filter((e) => e.type === 'PAYMENT_COMPLETED' && e.paymentReference === p.paymentReference)).toHaveLength(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Duplicate'));
      warn.mockRestore();
    });

    it('two identical callbacks arriving at the same moment still charge once', async () => {
      const { c, p } = await topUpPending();
      const payload = { paymentReference: p.paymentReference, eventId: 'race-1', status: 'success' as const };
      const results = await Promise.all([callbacks.handleTopUpNet(payload), callbacks.handleTopUpNet({ ...payload })]);
      expect(results.map((r) => r.result).sort()).toEqual(['APPLIED', 'DUPLICATE_IGNORED']);
      expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '0.00' });
    });

    it('refunds the customer when a failed callback arrives', async () => {
      const { c, p } = await topUpPending();
      await callbacks.handleTopUpNet({ paymentReference: p.paymentReference, eventId: 'f1', status: 'failed' });
      expect((await payments.getByReference(p.paymentReference)).state).toBe('REFUNDED');
      expect(await h.balance(c.walletId)).toEqual({ available: '1000.00', held: '0.00' });
      expect(events.map((e) => e.type)).toContain('PAYMENT_FAILED');
    });

    it('flags a contradictory callback for support and changes nothing (Q-23)', async () => {
      const { c, p } = await topUpPending();
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      await callbacks.handleTopUpNet({ paymentReference: p.paymentReference, eventId: 'a', status: 'success' });
      const res = await callbacks.handleTopUpNet({ paymentReference: p.paymentReference, eventId: 'b', status: 'failed' });
      expect(res.result).toBe('CONFLICT_FLAGGED');
      expect((await payments.getByReference(p.paymentReference)).state).toBe('COMPLETED');
      expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '0.00' });
      expect(error).toHaveBeenCalled();
      error.mockRestore();
    });

    it('ignores a callback for an unknown reference without moving money (Q-22)', async () => {
      const res = await callbacks.handleTopUpNet({ paymentReference: 'PL-DOES-NOT-EXIST', eventId: 'x', status: 'success' });
      expect(res.result).toBe('UNKNOWN_REFERENCE');
    });

    it('resolves a payment that had already become Unknown when a late callback arrives', async () => {
      const { c, p } = await topUpPending();
      await payments.markUnknown(p.paymentId);
      expect((await h.balance(c.walletId)).held).toBe('102.50');
      await callbacks.handleTopUpNet({ paymentReference: p.paymentReference, eventId: 'late', status: 'success' });
      expect((await payments.getByReference(p.paymentReference)).state).toBe('COMPLETED');
    });

    it('serializes a success callback against callback-window expiry before wallet settlement', async () => {
      const { c, p } = await topUpPending();
      const originalConfirmCharge = h.wallet.confirmCharge.bind(h.wallet);
      const originalGetPaymentForUpdate = repo.getPaymentForUpdate.bind(repo);
      let confirmStarted!: () => void;
      let allowConfirm!: () => void;
      let timeoutLockAttempted!: () => void;
      const started = new Promise<void>((resolve) => { confirmStarted = resolve; });
      const continueConfirm = new Promise<void>((resolve) => { allowConfirm = resolve; });
      const timeoutAttempted = new Promise<void>((resolve) => { timeoutLockAttempted = resolve; });
      let paymentLockCalls = 0;

      const lockSpy = jest.spyOn(repo, 'getPaymentForUpdate').mockImplementation((id, manager) => {
        const pending = originalGetPaymentForUpdate(id, manager);
        paymentLockCalls += 1;
        if (paymentLockCalls === 2) timeoutLockAttempted();
        return pending;
      });
      const confirmSpy = jest.spyOn(h.wallet, 'confirmCharge').mockImplementation(async (
        holdId,
        feeAmount,
        operationKey,
        transactionManager,
      ) => {
        confirmStarted();
        await continueConfirm;
        return originalConfirmCharge(holdId, feeAmount, operationKey, transactionManager);
      });

      try {
        const callbackPromise = callbacks.handleTopUpNet({
          paymentReference: p.paymentReference,
          eventId: 'callback-timeout-race',
          status: 'success',
        });
        await started;

        // This would win between the old pre-read and wallet posting. The row lock now
        // makes the expiry wait until the callback and its ledger posting commit.
        const timeoutPromise = payments.markUnknown(p.paymentId, new Error('test callback-window expiry'));
        await timeoutAttempted;
        allowConfirm();

        const [callbackResult, timeoutResult] = await Promise.all([callbackPromise, timeoutPromise]);
        expect(callbackResult.result).toBe('APPLIED');
        expect(timeoutResult.state).toBe('COMPLETED');
        expect((await payments.getByReference(p.paymentReference)).state).toBe('COMPLETED');
        expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '0.00' });
        const history = await h.dataSource.query(
          `SELECT new_state FROM payment_state_history WHERE payment_id=$1 ORDER BY changed_at, state_history_id`,
          [p.paymentId],
        );
        expect(history.map((entry: { new_state: string }) => entry.new_state)).not.toContain('UNKNOWN');
      } finally {
        allowConfirm();
        confirmSpy.mockRestore();
        lockSpy.mockRestore();
      }
    });


    it('rejects malformed callbacks and wrong secrets', async () => {
      await expect(callbacks.handleTopUpNet({ status: 'success' } as never)).rejects.toBeInstanceOf(BadRequestException);
      const secured = new BillerCallbackService(
        new PaymentRepository(h.dataSource),
        payments,
        new TopUpNetService(new TopUpNetAdapter()),
        { TOPUPNET_CALLBACK_SECRET: 's3cret' },
      );
      await expect(
        secured.handleTopUpNet({ paymentReference: 'x', status: 'success' }, 'wrong'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('re-querying Unknown payments', () => {
    const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

    it('does not query before the 1-minute mark', async () => {
      await unknownPayment();
      const out = await requery.runDue(new Date());
      expect(out.checked).toBe(0);
    });

    it('completes the payment when the biller says it was paid, without re-sending the charge', async () => {
      const { c, p } = await unknownPayment();
      const sent = h.billers.calls.length;
      statusAnswer = 'PAID';
      const out = await requery.runDue(later(2));
      expect(out.resolved).toBeGreaterThanOrEqual(1);
      expect((await payments.getByReference(p.paymentReference)).state).toBe('COMPLETED');
      expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '0.00' });
      expect(h.billers.calls).toHaveLength(sent);
      expect(statusCalls).toContain(p.paymentReference);
    });

    it('fails and refunds the payment when the biller says it was never received', async () => {
      const { c, p } = await unknownPayment();
      statusAnswer = 'REFUSED';
      await requery.runDue(later(2));
      expect((await payments.getByReference(p.paymentReference)).state).toBe('REFUNDED');
      expect(await h.balance(c.walletId)).toEqual({ available: '1000.00', held: '0.00' });
    });

    it('keeps it Unknown with the hold when the biller cannot answer, using at most 3 attempts', async () => {
      const { c, p } = await unknownPayment();
      statusAnswer = 'UNAVAILABLE';
      await requery.runDue(later(2));
      await requery.runDue(later(6));
      await requery.runDue(later(16));
      const again = await requery.runDue(later(60));
      expect(again.checked).toBe(0);
      expect(statusCalls.filter((r) => r === p.paymentReference)).toHaveLength(3);
      expect((await payments.getByReference(p.paymentReference)).state).toBe('UNKNOWN');
      expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '102.50' });
    });

    it('a callback and a re-query racing each other charge exactly once', async () => {
      const { c, p } = await topUpPending();
      await payments.markUnknown(p.paymentId);
      statusAnswer = 'PAID';
      await Promise.all([
        callbacks.handleTopUpNet({ paymentReference: p.paymentReference, eventId: 'r', status: 'success' }),
        requery.runDue(later(2)),
      ]);
      expect((await payments.getByReference(p.paymentReference)).state).toBe('COMPLETED');
      expect(await h.balance(c.walletId)).toEqual({ available: '897.50', held: '0.00' });
      expect(events.filter((e) => e.type === 'PAYMENT_COMPLETED' && e.paymentReference === p.paymentReference)).toHaveLength(1);
    });

    it('moves a TopUpNet payment to Unknown when the callback window passes (Q-24)', async () => {
      const { c, p } = await topUpPending();
      expect(await requery.expireStalePending(new Date())).toBe(0);
      expect(await requery.expireStalePending(later(11))).toBeGreaterThanOrEqual(1);
      expect((await payments.getByReference(p.paymentReference)).state).toBe('UNKNOWN');
      expect((await h.balance(c.walletId)).held).toBe('102.50');
    });
  });
});
