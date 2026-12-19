import { EventBus } from '../src/events/event-bus.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { BillerTimeoutError } from '../src/biller-integration/clients/biller-client.errors';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';
import { PaymentEventBus, PaymentNotification } from '../src/payment-processing/payment-event-bus';
import { PaymentRepository } from '../src/payment-processing/payment.repository';
import { PaymentsService } from '../src/payment-processing/payments.service';
import {
  Harness,
  createHarness,
  describeDb,
  paidImmediately,
} from './support/payment-harness';

describeDb('PaymentsService (PostgreSQL integration)', () => {
  let h: Harness;
  let payments: PaymentsService;
  let events: PaymentNotification[];

  beforeAll(async () => {
    h = await createHarness();
    h.billers
      .on(BillerCode.ELECTRO_CO, paidImmediately)
      .on(BillerCode.AQUA_CO, paidImmediately)
      .on(BillerCode.TOP_UP_NET, async (r) => ({ status: 'PENDING', externalPaymentReference: `T-${r.paymentReference}` }));
    const bus = new PaymentEventBus();
    events = [];
    bus.subscribe((e) => {
      events.push(e);
    });
    payments = new PaymentsService(
      h.dataSource,
      h.fees,
      h.wallet,
      h.billers,
      bus,
      h.rules,
      new PaymentRepository(h.dataSource),
      new EventBus(h.dataSource),
    );
  });

  afterAll(async () => {
    await h.close();
  });

  beforeEach(() => {
    events.length = 0;
    h.billers.calls.length = 0;
  });

  const request = (customerUserId: string, over: Record<string, unknown> = {}) => ({
    idempotencyKey: `key-${Math.random().toString(36).slice(2)}`,
    customerUserId,
    billerServiceId: h.services.electro,
    amount: '350.00',
    customerInputs: { meterNumber: '12345678' },
    ...over,
  });

  it('pays a bill: holds funds, calls the biller, charges once and records the history', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const result = await payments.pay(request(c.userId));

    expect(result).toMatchObject({
      state: 'COMPLETED',
      billAmount: '350.00',
      serviceFee: '2.50',
      totalAmount: '352.50',
      idempotentReplay: false,
    });
    expect(await h.balance(c.walletId)).toEqual({ available: '647.50', held: '0.00' });
    expect(h.billers.calls).toHaveLength(1);
    expect(h.billers.calls[0].request).toMatchObject({
      amountEgp: '350.00',
      externalServiceCode: 'ELEC-1',
      paymentReference: result.paymentReference,
    });

    const history = await payments.getByReference(result.paymentReference);
    expect(history.history.map((x) => x.newState)).toEqual([
      'INITIATED',
      'FUNDS_HELD',
      'SENT_TO_BILLER',
      'COMPLETED',
    ]);
    expect(events.map((e) => e.type)).toEqual(['PAYMENT_COMPLETED']);
    const outbox = await h.dataSource.query(
      `SELECT topic, payload FROM event_outbox WHERE topic = 'payment.updated' ORDER BY created_at DESC LIMIT 1`,
    );
    expect(outbox[0].payload).toMatchObject({
      paymentId: result.paymentId,
      reference: result.paymentReference,
      billerCode: 'ELECTROCO',
      amount: '350.00',
      status: 'Completed',
      customerId: c.userId,
      version: 4,
    });
    const jobs = await h.dataSource.query(
      `SELECT handler FROM event_job WHERE event_key = $1 ORDER BY handler`,
      [`payment:${result.paymentId}:4`],
    );
    expect(jobs.map((job: { handler: string }) => job.handler)).toEqual([
      'notifications.payment',
      'reconciliation.payment',
    ]);
  });

  // Hard case 1
  it('HC1: the same payment sent twice is charged once and the second call returns the first result', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const req = request(c.userId);
    const first = await payments.pay(req);
    const second = await payments.pay({ ...req });

    expect(second.paymentId).toBe(first.paymentId);
    expect(second.paymentReference).toBe(first.paymentReference);
    expect(second.idempotentReplay).toBe(true);
    expect(h.billers.calls).toHaveLength(1);
    expect(await h.balance(c.walletId)).toEqual({ available: '647.50', held: '0.00' });
  });

  it('HC1: two identical requests arriving at the same moment create one payment', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const req = request(c.userId);
    const [a, b] = await Promise.all([payments.pay(req), payments.pay({ ...req })]);

    expect(a.paymentId).toBe(b.paymentId);
    expect(h.billers.calls).toHaveLength(1);
    const [{ count }] = await h.dataSource.query(
      `SELECT count(*)::int AS count FROM payment WHERE customer_user_id=$1`,
      [c.userId],
    );
    expect(count).toBe(1);
    expect(await h.balance(c.walletId)).toEqual({ available: '647.50', held: '0.00' });
  });

  it('rejects an idempotency key reused with different request data (Q-16)', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const req = request(c.userId);
    await payments.pay(req);
    await expect(payments.pay({ ...req, amount: '360.00' })).rejects.toBeInstanceOf(ConflictException);
    expect(h.billers.calls).toHaveLength(1);
  });

  it('inquires the bill and shows amount, fee and total before paying (FR-8)', async () => {
    const quote = await payments.inquire({ billerServiceId: h.services.electro, customerInputs: { meterNumber: '12345678' } });
    expect(quote).toMatchObject({ billAmount: '350.00', serviceFee: '2.50', totalAmount: '352.50' });
    expect(h.billers.inquiries).toHaveLength(1);
    expect(h.billers.inquiries[0].request.externalServiceCode).toBe('ELEC-1');
  });

  it('reports a failed inquiry as a clear error and does not invent an amount', async () => {
    h.billers.inquiryResult = { status: 'FAILED', message: 'Meter not found' };
    await expect(
      payments.inquire({ billerServiceId: h.services.electro, customerInputs: { meterNumber: 'NOT-FOUND' } }),
    ).rejects.toThrow('Meter not found');
    h.billers.inquiryResult = { status: 'SUCCESS', billAmountEgp: '350.00' };
  });

  it('has no live inquiry for TopUpNet (the customer supplies the amount)', async () => {
    await expect(
      payments.inquire({ billerServiceId: h.services.topup, customerInputs: { phoneNumber: '01012345678' } }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('validates the request before creating anything', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    await expect(payments.pay(request(c.userId, { idempotencyKey: '' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(payments.pay(request(c.userId, { amount: '-5' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(payments.pay(request(c.userId, { amount: '10.001' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(payments.pay(request(c.userId, { billerServiceId: '00000000-0000-0000-0000-000000000000' }))).rejects.toThrow();
  });

  // Hard case 2
  it('HC2: a biller that answers after the timeout leaves the payment Unknown with the money still held', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    h.billers.on(BillerCode.ELECTRO_CO, () => new Promise((resolve) => setTimeout(() => resolve({ status: 'SUCCESS' }), 400)));
    const result = await payments.pay(request(c.userId, { customerInputs: { meterNumber: 'SLOW-12S' } }));

    expect(result.state).toBe('UNKNOWN');
    expect(result.message).toMatch(/being processed/i);
    expect(await h.balance(c.walletId)).toEqual({ available: '647.50', held: '352.50' });
    const [{ count }] = await h.dataSource.query(
      `SELECT count(*)::int AS count FROM requery_attempt WHERE payment_id=$1`,
      [result.paymentId],
    );
    expect(count).toBe(3);
    expect(events.map((e) => e.type)).toEqual(['PAYMENT_UNKNOWN']);
    h.billers.on(BillerCode.ELECTRO_CO, paidImmediately);
  });

  it('treats a transport error from the biller as Unknown, never as a refund', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    h.billers.on(BillerCode.ELECTRO_CO, async () => {
      throw new BillerTimeoutError('timed out', 'ELECTRO_CO');
    });
    const result = await payments.pay(request(c.userId));
    expect(result.state).toBe('UNKNOWN');
    expect((await h.balance(c.walletId)).held).toBe('352.50');
    h.billers.on(BillerCode.ELECTRO_CO, paidImmediately);
  });

  // Hard case 3
  it('HC3: a biller refusal fails the payment, releases the hold and tells the customer why', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    h.billers.on(BillerCode.AQUA_CO, async () => ({
      status: 'FAILED',
      responseCode: 'OVERPAYMENT',
      message: 'Payment exceeds the bill amount',
    }));
    const result = await payments.pay(request(c.userId, { billerServiceId: h.services.aqua, amount: '500.00' }));

    expect(result.state).toBe('REFUNDED');
    expect(await h.balance(c.walletId)).toEqual({ available: '1000.00', held: '0.00' });
    const detail = await payments.getByReference(result.paymentReference);
    expect(detail.history.map((x) => x.newState)).toEqual([
      'INITIATED',
      'FUNDS_HELD',
      'SENT_TO_BILLER',
      'FAILED',
      'REFUNDED',
    ]);
    const failed = events.find((e) => e.type === 'PAYMENT_FAILED');
    expect(failed).toMatchObject({ reason: expect.stringContaining('Payment exceeds the bill amount') });
    h.billers.on(BillerCode.AQUA_CO, paidImmediately);
  });

  // Hard case 4
  it('HC4: two simultaneous payments with funds for one: one succeeds, one is Rejected, balance never negative', async () => {
    const c = await h.createCustomer({ balance: '400' });
    const [a, b] = await Promise.all([
      payments.pay(request(c.userId)),
      payments.pay(request(c.userId)),
    ]);
    const states = [a.state, b.state].sort();
    expect(states).toEqual(['COMPLETED', 'REJECTED']);
    const rejected = a.state === 'REJECTED' ? a : b;
    expect(rejected.rejectionReason).toBe('INSUFFICIENT_FUNDS');
    expect(await h.balance(c.walletId)).toEqual({ available: '47.50', held: '0.00' });
    expect(h.billers.calls).toHaveLength(1);
  });

  it('rejects a payment above the daily limit and records the reason without holding money', async () => {
    const c = await h.createCustomer({ balance: '20000', level: 'BASIC' });
    for (let i = 0; i < 2; i++) {
      expect((await payments.pay(request(c.userId, { amount: '2400.00' }))).state).toBe('COMPLETED');
    }
    const result = await payments.pay(request(c.userId, { amount: '300.00' }));
    expect(result).toMatchObject({ state: 'REJECTED', rejectionReason: 'DAILY_LIMIT_EXCEEDED' });
    expect((await h.balance(c.walletId)).held).toBe('0.00');
    expect(events.at(-1)?.type).toBe('PAYMENT_REJECTED');
  });

  it('lets a verified account use the higher daily limit', async () => {
    const c = await h.createCustomer({ balance: '20000', level: 'VERIFIED' });
    for (let i = 0; i < 3; i++) {
      expect((await payments.pay(request(c.userId, { amount: '2400.00' }))).state).toBe('COMPLETED');
    }
  });

  it('blocks the account for 10 minutes on the 6th payment inside 60 seconds', async () => {
    const c = await h.createCustomer({ balance: '5000', level: 'VERIFIED' });
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await payments.pay(request(c.userId, { amount: '10.00' })));
    expect(results.slice(0, 5).every((r) => r.state === 'COMPLETED')).toBe(true);
    expect(results[5]).toMatchObject({ state: 'REJECTED', rejectionReason: 'VELOCITY_EXCEEDED' });

    const after = await payments.pay(request(c.userId, { amount: '10.00' }));
    expect(after).toMatchObject({ state: 'REJECTED', rejectionReason: 'ACCOUNT_BLOCKED' });
    const [block] = await h.dataSource.query(`SELECT block_source, blocked_until FROM account_block WHERE account_id=$1`, [c.userId]);
    expect(block.block_source).toBe('VELOCITY_RULE');
  });

  it('honours a SUPPORT account_block row and allows payment after the row is lifted', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const [block] = await h.dataSource.query(
      `INSERT INTO account_block (account_id, block_source, reason)
       VALUES ($1, 'SUPPORT', 'support review') RETURNING account_block_id`,
      [c.userId],
    );

    const blocked = await payments.pay(request(c.userId));
    expect(blocked).toMatchObject({ state: 'REJECTED', rejectionReason: 'ACCOUNT_BLOCKED' });
    expect(await h.balance(c.walletId)).toEqual({ available: '1000.00', held: '0.00' });

    await h.dataSource.query(
      `UPDATE account_block SET lifted_at = CURRENT_TIMESTAMP WHERE account_block_id = $1`,
      [block.account_block_id],
    );
    const afterLift = await payments.pay(
      request(c.userId, { amount: '100.00' }),
    );

    expect(afterLift.state).toBe('COMPLETED');

    expect(await h.balance(c.walletId)).toEqual({
      available: '897.50',
      held: '0.00',
    });
  });

  it('keeps a TopUpNet payment in SentToBiller after the "accepted" reply and holds the money', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const result = await payments.pay(request(c.userId, {
      billerServiceId: h.services.topup,
      amount: '100.00',
      customerInputs: { phoneNumber: '01012345678' },
    }));
    expect(result.state).toBe('SENT_TO_BILLER');
    expect((await h.balance(c.walletId)).held).toBe('102.50');
    expect(h.billers.calls[0].request.callbackUrl).toMatch(/\/callbacks\/topupnet$/);
  });

  it('credits 40% of the service fee to the agent wallet when an agent pays for a customer', async () => {
    const agent = await h.createCustomer({ role: 'AGENT' });
    const customer = await h.createCustomer({ balance: '1000' });
    await h.dataSource.query(
      `INSERT INTO commission_rule (commission_rate, effective_from, is_active) VALUES (40, '2020-01-01', true)`,
    );
    const result = await payments.pay(request(customer.userId, { agentUserId: agent.userId }));

    expect(result.state).toBe('COMPLETED');
    expect(await h.balance(agent.walletId)).toEqual({ available: '1.00', held: '0.00' });
    expect(await h.balance(customer.walletId)).toEqual({ available: '647.50', held: '0.00' });
  });

  it('refuses an agentUserId that does not belong to an agent', async () => {
    const customer = await h.createCustomer({ balance: '1000' });
    const notAgent = await h.createCustomer({});
    await expect(payments.pay(request(customer.userId, { agentUserId: notAgent.userId }))).rejects.toBeInstanceOf(BadRequestException);
  });
});
