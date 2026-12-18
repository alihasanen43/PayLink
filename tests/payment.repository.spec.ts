import { NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { PaymentEvent, PaymentState } from '../src/payment-processing/domain/payment-state';
import { PaymentRepository, PaymentRecord } from '../src/payment-processing/payment.repository';

function record(): PaymentRecord {
  return {
    paymentId: 'payment-1',
    paymentReference: 'PL-100',
    customerUserId: 'customer-1',
    agentUserId: null,
    fundingWalletId: 'wallet-1',
    billerServiceId: 'service-1',
    billAmount: '100.00',
    serviceFee: '2.50',
    totalAmount: '102.50',
    state: PaymentState.SENT_TO_BILLER,
    rejectionReason: null,
    externalPaymentReference: null,
    customerInputs: { accountNumber: '123' },
    createdAt: new Date('2026-12-18T10:00:00Z'),
  };
}

function setup() {
  const dataSource = { query: jest.fn() };
  const manager = { query: jest.fn() };
  return {
    repository: new PaymentRepository(dataSource as unknown as DataSource),
    dataSource,
    manager,
  };
}

describe('PaymentRepository query and persistence methods', () => {
  it('reads biller service, active fee rule and customer account records', async () => {
    const { repository, dataSource } = setup();
    dataSource.query
      .mockResolvedValueOnce([{ billerServiceId: 'bs-1', billerName: 'ElectroCo', serviceStatus: 'ACTIVE' }])
      .mockResolvedValueOnce([{ fee_rule_id: 'fee-1' }])
      .mockResolvedValueOnce([{ userId: 'u1', role: 'CUSTOMER', verificationLevel: 'BASIC', walletId: 'w1' }]);

    await expect(repository.getBillerService('bs-1')).resolves.toMatchObject({ billerName: 'ElectroCo' });
    await expect(repository.getActiveFeeRuleId('bs-1', new Date())).resolves.toBe('fee-1');
    await expect(repository.getAccount('u1')).resolves.toMatchObject({ userId: 'u1', walletId: 'w1' });
  });

  it('throws when no active fee rule exists', async () => {
    const { repository, dataSource } = setup();
    dataSource.query.mockResolvedValueOnce([]);
    await expect(repository.getActiveFeeRuleId('bs-1', new Date())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns null for biller, account, payment, metadata and reference lookups with no matching rows', async () => {
    const { repository, dataSource, manager } = setup();
    dataSource.query.mockResolvedValue([]);
    manager.query.mockResolvedValue([]);

    await expect(repository.getBillerService('missing')).resolves.toBeNull();
    await expect(repository.getAccount('missing')).resolves.toBeNull();
    await expect(repository.getPayment('missing')).resolves.toBeNull();
    await expect(repository.getPaymentEventMetadata('missing')).resolves.toBeNull();
    await expect(repository.getPaymentForUpdate('missing', manager as unknown as EntityManager)).resolves.toBeNull();
    await expect(repository.getPaymentByReference('missing')).resolves.toBeNull();
    await expect(repository.getPaymentByIdempotencyRecord('missing', manager as unknown as EntityManager)).resolves.toBeNull();
    await expect(repository.getBillerIdForPayment('missing')).resolves.toBeNull();
    await expect(repository.getBillerNameForPayment('missing')).resolves.toBeNull();
  });

  it('locks a customer and creates or finds an idempotency record', async () => {
    const { repository, manager } = setup();
    manager.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'idem-1', fingerprint: 'hash' }])
      .mockResolvedValueOnce([{ id: 'idem-2' }]);

    await repository.lockCustomer(manager as unknown as EntityManager, 'u1');
    await expect(repository.findIdempotency(manager as unknown as EntityManager, 'u1', 'PAY_BILL', 'key'))
      .resolves.toEqual({ id: 'idem-1', fingerprint: 'hash' });
    await expect(repository.createIdempotency(manager as unknown as EntityManager, 'u1', 'PAY_BILL', 'key-2', 'hash-2', new Date()))
      .resolves.toBe('idem-2');
  });

  it('inserts a payment and reloads its persisted record', async () => {
    const { repository, manager } = setup();
    manager.query
      .mockResolvedValueOnce([{ paymentId: 'payment-1' }])
      .mockResolvedValueOnce([record()]);
    const result = await repository.insertPayment(manager as unknown as EntityManager, {
      idempotencyRecordId: 'idem-1',
      customerUserId: 'customer-1',
      agentUserId: null,
      fundingWalletId: 'wallet-1',
      billerServiceId: 'service-1',
      feeRuleId: 'fee-1',
      billAmount: '100.00',
      serviceFee: '2.50',
      totalAmount: '102.50',
      customerInputs: { accountNumber: '123' },
      now: new Date(),
    });
    expect(result).toMatchObject({ paymentId: 'payment-1', state: PaymentState.SENT_TO_BILLER });
    expect(manager.query).toHaveBeenCalledTimes(2);
  });

  it('reads payment, event metadata, row-locked payment, reference, idempotency payment and history', async () => {
    const { repository, dataSource, manager } = setup();
    dataSource.query
      .mockResolvedValueOnce([record()])
      .mockResolvedValueOnce([{ billerName: 'ElectroCo', phone: '0100', email: 'x@example.com', version: 3 }])
      .mockResolvedValueOnce([record()])
      .mockResolvedValueOnce([{ previousState: 'FUNDS_HELD', newState: 'SENT_TO_BILLER' }]);
    manager.query
      .mockResolvedValueOnce([record()])
      .mockResolvedValueOnce([record()]);

    await expect(repository.getPayment('payment-1')).resolves.toMatchObject({ paymentReference: 'PL-100' });
    await expect(repository.getPaymentEventMetadata('payment-1')).resolves.toMatchObject({ billerName: 'ElectroCo', version: 3 });
    await expect(repository.getPaymentForUpdate('payment-1', manager as unknown as EntityManager)).resolves.toMatchObject({ paymentId: 'payment-1' });
    await expect(repository.getPaymentByReference('PL-100')).resolves.toMatchObject({ paymentId: 'payment-1' });
    await expect(repository.getPaymentByIdempotencyRecord('idem-1', manager as unknown as EntityManager)).resolves.toMatchObject({ paymentId: 'payment-1' });
    await expect(repository.getHistory('payment-1')).resolves.toEqual([{ previousState: 'FUNDS_HELD', newState: 'SENT_TO_BILLER' }]);
  });

  it('adds lifecycle history and performs guarded transitions using both TypeORM result shapes', async () => {
    const { repository, manager } = setup();
    manager.query
      .mockResolvedValueOnce([[{ paymentId: 'payment-1' }], 1])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await expect(repository.transition(
      manager as unknown as EntityManager,
      'payment-1',
      PaymentState.SENT_TO_BILLER,
      PaymentEvent.BILLER_CONFIRMED,
      'test',
    )).resolves.toBe(true);
    await expect(repository.transition(
      manager as unknown as EntityManager,
      'payment-1',
      PaymentState.SENT_TO_BILLER,
      PaymentEvent.BILLER_CONFIRMED,
      'test',
    )).resolves.toBe(false);
    await repository.addHistory(
      manager as unknown as EntityManager,
      'payment-1',
      PaymentState.SENT_TO_BILLER,
      PaymentState.COMPLETED,
      'BILLER_CONFIRMED',
      'test',
      new Date(),
    );
    expect(manager.query).toHaveBeenCalledTimes(4);
  });

  it('rejects an illegal lifecycle transition before writing SQL', async () => {
    const { repository, manager } = setup();
    await expect(repository.transition(
      manager as unknown as EntityManager,
      'payment-1',
      PaymentState.UNKNOWN,
      PaymentEvent.HOLD_RELEASED,
      'test',
    )).rejects.toThrow('cannot handle event');
    expect(manager.query).not.toHaveBeenCalled();
  });

  it('treats a non-row update result as a lost guarded transition', async () => {
    const { repository, manager } = setup();
    manager.query.mockResolvedValueOnce(undefined);
    await expect(repository.transition(
      manager as unknown as EntityManager,
      'payment-1',
      PaymentState.SENT_TO_BILLER,
      PaymentEvent.BILLER_CONFIRMED,
      'test',
    )).resolves.toBe(false);
    expect(manager.query).toHaveBeenCalledTimes(1);
  });

  it('updates external references and reads a wallet hold id', async () => {
    const { repository, dataSource } = setup();
    dataSource.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ hold_id: 'hold-1' }]);
    await repository.setExternalReference('payment-1', 'EXT-1');
    await expect(repository.getHoldId('payment-1')).resolves.toBe('hold-1');
  });

  it('throws if a payment has no wallet hold', async () => {
    const { repository, dataSource } = setup();
    dataSource.query.mockResolvedValueOnce([]);
    await expect(repository.getHoldId('payment-1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('exposes fraud data operations for block, totals, velocity and temporary blocking', async () => {
    const { repository, manager } = setup();
    manager.query
      .mockResolvedValueOnce([{ '?column?': 1 }])
      .mockResolvedValueOnce([{ total: '225.50' }])
      .mockResolvedValueOnce([{ count: 4 }])
      .mockResolvedValueOnce([]);
    const fraud = repository.fraudData(manager as unknown as EntityManager, 'payment-1');
    await expect(fraud.isBlocked('u1', new Date())).resolves.toBe(true);
    const total = await fraud.dailyTotal('u1', new Date());
    expect(total.toFixed(2)).toBe('225.50');
    await expect(fraud.recentPaymentCount('u1', new Date())).resolves.toBe(4);
    await expect(fraud.blockAccount('u1', new Date(), 'velocity')).resolves.toBeUndefined();
  });

  it('creates retry schedules, finds due retries, claims them once and records their results', async () => {
    const { repository, dataSource } = setup();
    dataSource.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ requeryAttemptId: 'r1', paymentId: 'p1', attemptNumber: 1 }])
      .mockResolvedValueOnce([[{ '?column?': 1 }], 1])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    await repository.scheduleRequeries('p1', new Date(), [1, 5, 15]);
    await expect(repository.findDueRequeries(new Date())).resolves.toEqual([
      { requeryAttemptId: 'r1', paymentId: 'p1', attemptNumber: 1 },
    ]);
    await expect(repository.claimRequery('r1', new Date())).resolves.toBe(true);
    await expect(repository.claimRequery('r1', new Date())).resolves.toBe(false);
    await repository.recordRequeryResult('r1', 'PAID');
  });

  it('finds stale TopUpNet payments', async () => {
    const { repository, dataSource } = setup();
    dataSource.query.mockResolvedValueOnce([{ paymentId: 'p1' }]);
    await expect(repository.findStalePending(new Date())).resolves.toEqual([{ paymentId: 'p1' }]);
  });

  it('deduplicates callback inserts and supports callback lifecycle updates', async () => {
    const { repository, dataSource } = setup();
    dataSource.query
      .mockResolvedValueOnce([{ id: 'callback-1' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const input = {
      billerId: 'biller-1',
      paymentId: 'payment-1',
      externalReference: 'EXT-1',
      externalEventId: 'event-1',
      fingerprint: 'fingerprint',
      eventType: 'SUCCESS',
      payloadHash: 'payload-hash',
      payload: '{"status":"success"}',
      now: new Date(),
    };
    await expect(repository.insertCallback(input)).resolves.toBe('callback-1');
    await expect(repository.insertCallback(input)).resolves.toBeNull();
    await repository.deleteCallback('callback-1');
    await repository.finishCallback('callback-1', 'APPLIED', new Date());
  });

  it('looks up biller ids and names for payments', async () => {
    const { repository, dataSource } = setup();
    dataSource.query
      .mockResolvedValueOnce([{ biller_id: 'biller-1' }])
      .mockResolvedValueOnce([{ biller_name: 'TopUpNet' }]);
    await expect(repository.getBillerIdForPayment('payment-1')).resolves.toBe('biller-1');
    await expect(repository.getBillerNameForPayment('payment-1')).resolves.toBe('TopUpNet');
  });
});
