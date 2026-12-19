import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';
import { BillerGateway } from '../src/payment-processing/ports';
import { loadPaymentRules } from '../src/payment-processing/config/payment-rules.config';
import { PaymentEvent, PaymentState } from '../src/payment-processing/domain/payment-state';
import { PaymentEventBus, PaymentNotification } from '../src/payment-processing/payment-event-bus';
import { PaymentRecord, PaymentRepository } from '../src/payment-processing/payment.repository';
import { PaymentsService, PayCommand } from '../src/payment-processing/payments.service';
import { FeeCalculatorService } from '../src/fees/fee-calculator.service';
import { WalletService } from '../src/wallet/wallet.service';

const customerId = 'customer-1';
const serviceId = 'service-1';

function payment(state = PaymentState.COMPLETED, rejectionReason: string | null = null): PaymentRecord {
  return {
    paymentId: 'payment-1',
    paymentReference: 'PL-100',
    customerUserId: customerId,
    agentUserId: null,
    fundingWalletId: 'wallet-1',
    billerServiceId: serviceId,
    billAmount: '100.00',
    serviceFee: '2.50',
    totalAmount: '102.50',
    state,
    rejectionReason,
    externalPaymentReference: null,
    customerInputs: { accountNumber: '123' },
    createdAt: new Date('2026-12-18T10:00:00Z'),
  };
}

function validCommand(over: Partial<PayCommand> = {}): PayCommand {
  return {
    idempotencyKey: 'request-1',
    customerUserId: customerId,
    billerServiceId: serviceId,
    amount: '100.00',
    customerInputs: { accountNumber: '123' },
    ...over,
  };
}

function requestFingerprint(command: PayCommand): string {
  const inputs = Object.entries(command.customerInputs).sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256')
    .update(JSON.stringify([
      command.customerUserId,
      command.agentUserId ?? null,
      command.billerServiceId,
      command.amount,
      inputs,
    ]))
    .digest('hex');
}

function setup() {
  const billerService = {
    billerServiceId: serviceId,
    billerId: 'biller-1',
    billerName: 'ElectroCo',
    externalServiceCode: 'ELEC-1',
    serviceStatus: 'ACTIVE',
    billerStatus: 'ACTIVE',
  };
  const repository = {
    getBillerService: jest.fn().mockResolvedValue(billerService),
    getActiveFeeRuleId: jest.fn().mockResolvedValue('fee-rule-1'),
    getPaymentByReference: jest.fn().mockResolvedValue(payment()),
    getHistory: jest.fn().mockResolvedValue([]),
    lockCustomer: jest.fn().mockResolvedValue(undefined),
    findIdempotency: jest.fn().mockResolvedValue(null),
    getPaymentByIdempotencyRecord: jest.fn().mockResolvedValue(payment()),
    getAccount: jest.fn().mockResolvedValue({
      userId: customerId,
      role: 'CUSTOMER',
      verificationLevel: 'BASIC',
      walletId: 'wallet-1',
    }),
    createIdempotency: jest.fn().mockResolvedValue('idempotency-1'),
    insertPayment: jest.fn().mockResolvedValue(payment(PaymentState.INITIATED)),
    addHistory: jest.fn().mockResolvedValue(undefined),
    fraudData: jest.fn().mockReturnValue({
      isBlocked: jest.fn().mockResolvedValue(false),
      dailyTotal: jest.fn().mockResolvedValue({ plus: () => ({ gt: () => false }) }),
      recentPaymentCount: jest.fn().mockResolvedValue(0),
      blockAccount: jest.fn().mockResolvedValue(undefined),
    }),
    transition: jest.fn().mockResolvedValue(true),
    getPayment: jest.fn().mockResolvedValue(payment()),
  };
  const feeService = {
    quote: jest.fn().mockResolvedValue({ amount: '100.00', fee: '2.50', total: '102.50' }),
  };
  const wallet = {};
  const billers = {
    pay: jest.fn().mockResolvedValue({ status: 'SUCCESS' }),
    inquire: jest.fn().mockResolvedValue({ status: 'SUCCESS', billAmountEgp: '100.00', externalReference: 'EXT-1' }),
  };
  const dataSource = {
    transaction: jest.fn(async (work: (manager: EntityManager) => Promise<unknown>) => work({} as EntityManager)),
  };
  const eventBus = new PaymentEventBus();
  const events: PaymentNotification[] = [];
  eventBus.subscribe((event) => { events.push(event); });
  const service = new PaymentsService(
    dataSource as unknown as DataSource,
    feeService as unknown as FeeCalculatorService,
    wallet as unknown as WalletService,
    billers as unknown as BillerGateway,
    eventBus,
    loadPaymentRules(),
    repository as unknown as PaymentRepository,
  );
  return { service, repository, feeService, billers, dataSource, events, billerService };
}

describe('PaymentsService command and query validation', () => {
  it('rejects malformed payment commands before reading biller data', async () => {
    const { service, repository } = setup();
    await expect(service.pay(validCommand({ idempotencyKey: ' ' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ idempotencyKey: 'x'.repeat(256) }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ customerUserId: '' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ billerServiceId: '' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ amount: 'not-a-number' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ amount: '0' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ amount: '1.001' }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ customerInputs: ['not', 'an', 'object'] as unknown as Record<string, string> })))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(service.pay(validCommand({ customerInputs: { invalid: 1 as unknown as string } })))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(repository.getBillerService).not.toHaveBeenCalled();
  });

  it('rejects missing or inactive biller services', async () => {
    const { service, repository } = setup();
    repository.getBillerService.mockResolvedValueOnce(null as never);
    await expect(service.pay(validCommand())).rejects.toBeInstanceOf(NotFoundException);

    repository.getBillerService.mockResolvedValueOnce({ ...setup().billerService, serviceStatus: 'DISABLED' });
    await expect(service.pay(validCommand())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a catalog biller that has no registered integration', async () => {
    const { service, repository } = setup();
    repository.getBillerService.mockResolvedValueOnce({
      billerServiceId: serviceId,
      billerId: 'unknown-biller',
      billerName: 'UnregisteredCo',
      externalServiceCode: 'UNKNOWN-1',
      serviceStatus: 'ACTIVE',
      billerStatus: 'ACTIVE',
    });
    await expect(service.pay(validCommand())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns the existing payment for an identical idempotency replay', async () => {
    const { service, repository } = setup();
    const command = validCommand();
    repository.findIdempotency.mockResolvedValueOnce({ id: 'idempotency-1', fingerprint: requestFingerprint(command) });
    repository.getPaymentByIdempotencyRecord.mockResolvedValueOnce(payment(PaymentState.COMPLETED));

    const result = await service.pay(command);

    expect(result).toMatchObject({ state: PaymentState.COMPLETED, idempotentReplay: true, message: 'Payment completed' });
    expect(repository.insertPayment).not.toHaveBeenCalled();
  });

  it('rejects reuse of an idempotency key with a different request fingerprint', async () => {
    const { service, repository } = setup();
    repository.findIdempotency.mockResolvedValueOnce({ id: 'idempotency-1', fingerprint: 'different-fingerprint' });
    await expect(service.pay(validCommand())).rejects.toBeInstanceOf(ConflictException);
  });

  it('persists and publishes a fraud rejection without attempting a wallet hold or biller call', async () => {
    const { service, repository, billers, events } = setup();
    const record = payment(PaymentState.INITIATED);
    repository.insertPayment.mockResolvedValueOnce(record);
    repository.fraudData.mockReturnValueOnce({
      isBlocked: jest.fn().mockResolvedValue(true),
      dailyTotal: jest.fn(),
      recentPaymentCount: jest.fn(),
      blockAccount: jest.fn(),
    });
    repository.transition.mockImplementationOnce(async (_manager, _id, _from, event) => {
      expect(event).toBe(PaymentEvent.REJECTED);
      Object.assign(record, { state: PaymentState.REJECTED, rejectionReason: 'ACCOUNT_BLOCKED' });
      return true;
    });
    repository.getPayment.mockImplementation(async () => record);

    const result = await service.pay(validCommand());

    expect(result).toMatchObject({ state: PaymentState.REJECTED, rejectionReason: 'ACCOUNT_BLOCKED' });
    expect(repository.transition).toHaveBeenCalledWith(
      expect.anything(), 'payment-1', PaymentState.INITIATED, PaymentEvent.REJECTED,
      'fraud-chain', expect.objectContaining({ rejectionReason: 'ACCOUNT_BLOCKED' }),
    );
    expect(billers.pay).not.toHaveBeenCalled();
    expect(events.map((event) => event.type)).toEqual(['PAYMENT_REJECTED']);
  });

  it('returns a clear error for an unavailable biller service during inquiry', async () => {
    const { service, repository } = setup();
    repository.getBillerService.mockResolvedValueOnce(null as never);
    await expect(service.inquire({ billerServiceId: serviceId, customerInputs: {} })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects inquiry when the biller has no registered adapter', async () => {
    const { service, repository } = setup();
    repository.getBillerService.mockResolvedValueOnce({
      billerServiceId: serviceId,
      billerId: 'x',
      billerName: 'UnregisteredCo',
      externalServiceCode: 'X',
      serviceStatus: 'ACTIVE',
      billerStatus: 'ACTIVE',
    });
    await expect(service.inquire({ billerServiceId: serviceId, customerInputs: {} })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects TopUpNet live inquiry because the customer supplies the amount', async () => {
    const { service, repository, billers } = setup();
    repository.getBillerService.mockResolvedValueOnce({
      billerServiceId: serviceId,
      billerId: 'topup',
      billerName: 'TopUpNet',
      externalServiceCode: 'TOPUP-1',
      serviceStatus: 'ACTIVE',
      billerStatus: 'ACTIVE',
    });
    await expect(service.inquire({ billerServiceId: serviceId, customerInputs: {} })).rejects.toBeInstanceOf(BadRequestException);
    expect(billers.inquire).not.toHaveBeenCalled();
  });

  it('rejects a biller inquiry that cannot return a positive bill amount', async () => {
    const { service, billers } = setup();
    billers.inquire.mockResolvedValueOnce({ status: 'FAILED', message: 'Account not found' });
    await expect(service.inquire({ billerServiceId: serviceId, customerInputs: {} })).rejects.toThrow('Account not found');
    billers.inquire.mockResolvedValueOnce({ status: 'SUCCESS' });
    await expect(service.inquire({ billerServiceId: serviceId, customerInputs: {} })).rejects.toThrow('could not return a bill');
  });

  it('returns the bill amount, service fee, total and provider reference for a successful inquiry', async () => {
    const { service, billers, feeService } = setup();
    const result = await service.inquire({ billerServiceId: serviceId, customerInputs: { accountNumber: '123' } });
    expect(result).toEqual({
      billerServiceId: serviceId,
      billAmount: '100.00',
      serviceFee: '2.50',
      totalAmount: '102.50',
      externalReference: 'EXT-1',
    });
    expect(billers.inquire).toHaveBeenCalledWith(BillerCode.ELECTRO_CO, expect.objectContaining({ externalServiceCode: 'ELEC-1' }));
    expect(feeService.quote).toHaveBeenCalledWith(serviceId, '100.00');
  });

  it('returns payment details with lifecycle history and reports an unknown reference', async () => {
    const { service, repository } = setup();
    repository.getPaymentByReference.mockResolvedValueOnce(null as never);
    await expect(service.getByReference('missing')).rejects.toBeInstanceOf(NotFoundException);

    repository.getPaymentByReference.mockResolvedValueOnce(payment(PaymentState.REFUNDED, 'DECLINED'));
    repository.getHistory.mockResolvedValueOnce([{ previousState: 'FAILED', newState: 'REFUNDED', event: 'HOLD_RELEASED', source: 'test', changedAt: new Date() }]);
    const detail = await service.getByReference('PL-100');
    expect(detail).toMatchObject({ state: PaymentState.REFUNDED, rejectionReason: 'DECLINED', history: [{ newState: 'REFUNDED' }] });
    expect(detail.message).toContain('money was returned');
  });

  it('uses the default rejection and refund messages when a reason is absent', async () => {
    const { service, repository } = setup();
    repository.getPaymentByReference.mockResolvedValueOnce(payment(PaymentState.REJECTED));
    await expect(service.getByReference('PL-100')).resolves.toMatchObject({ message: 'The payment was rejected' });
    repository.getPaymentByReference.mockResolvedValueOnce(payment(PaymentState.FAILED));
    await expect(service.getByReference('PL-100')).resolves.toMatchObject({ message: 'The payment failed and your money was returned: the biller refused it' });
  });
});
