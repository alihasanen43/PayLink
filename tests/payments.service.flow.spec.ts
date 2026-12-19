import Decimal from 'decimal.js';
import { BadRequestException, ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { EventBus } from '../src/events/event-bus.service';
import {
  BillerConfigurationError,
  BillerOperationNotSupportedError,
  BillerTimeoutError,
} from '../src/biller-integration/clients/biller-client.errors';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';
import { BillerGateway } from '../src/payment-processing/ports';
import { loadPaymentRules } from '../src/payment-processing/config/payment-rules.config';
import { PaymentEvent, PaymentState, PaymentStateMachine } from '../src/payment-processing/domain/payment-state';
import { PaymentEventBus, PaymentNotification } from '../src/payment-processing/payment-event-bus';
import { PaymentRecord, PaymentRepository } from '../src/payment-processing/payment.repository';
import { PaymentsService, PayCommand } from '../src/payment-processing/payments.service';
import { FeeCalculatorService } from '../src/fees/fee-calculator.service';
import { WalletService } from '../src/wallet/wallet.service';
import { InsufficientFundsException } from '../src/wallet/exceptions/insufficient-funds.exception';

function flowHarness(options: {
  billerName?: string;
  billerResult?: { status: 'SUCCESS' | 'FAILED' | 'PENDING'; externalPaymentReference?: string; message?: string; responseCode?: string };
  billerError?: Error;
  holdError?: Error;
  customerRole?: string;
  withOutbox?: boolean;
} = {}) {
  let current: PaymentRecord | null = null;
  const history: Array<{ previous: PaymentState | null; next: PaymentState; event: PaymentEvent }> = [];
  const billerService = {
    billerServiceId: 'service-1',
    billerId: 'biller-1',
    billerName: options.billerName ?? 'ElectroCo',
    externalServiceCode: 'ELEC-1',
    serviceStatus: 'ACTIVE',
    billerStatus: 'ACTIVE',
  };
  const repository = {
    getBillerService: jest.fn().mockResolvedValue(billerService),
    getActiveFeeRuleId: jest.fn().mockResolvedValue('fee-rule-1'),
    lockCustomer: jest.fn().mockResolvedValue(undefined),
    findIdempotency: jest.fn().mockResolvedValue(null),
    getPaymentByIdempotencyRecord: jest.fn().mockImplementation(async () => current),
    getAccount: jest.fn().mockImplementation(async (userId: string) => ({
      userId,
      role: options.customerRole ?? 'CUSTOMER',
      verificationLevel: 'BASIC',
      walletId: `wallet-${userId}`,
    })),
    createIdempotency: jest.fn().mockResolvedValue('idempotency-1'),
    insertPayment: jest.fn().mockImplementation(async (_manager: unknown, value: {
      customerUserId: string;
      agentUserId: string | null;
      fundingWalletId: string;
      billerServiceId: string;
      billAmount: string;
      serviceFee: string;
      totalAmount: string;
      customerInputs: Record<string, string>;
    }) => {
      current = {
        paymentId: 'payment-1',
        paymentReference: 'PL-FLOW-1',
        customerUserId: value.customerUserId,
        agentUserId: value.agentUserId,
        fundingWalletId: value.fundingWalletId,
        billerServiceId: value.billerServiceId,
        billAmount: value.billAmount,
        serviceFee: value.serviceFee,
        totalAmount: value.totalAmount,
        state: PaymentState.INITIATED,
        rejectionReason: null,
        externalPaymentReference: null,
        customerInputs: value.customerInputs,
        createdAt: new Date('2026-12-18T10:00:00Z'),
      };
      return current;
    }),
    addHistory: jest.fn().mockImplementation(async (
      _db: unknown,
      _id: string,
      previous: PaymentState | null,
      next: PaymentState,
      event: PaymentEvent,
    ) => {
      history.push({ previous, next, event });
    }),
    fraudData: jest.fn().mockReturnValue({
      isBlocked: jest.fn().mockResolvedValue(false),
      dailyTotal: jest.fn().mockResolvedValue(new Decimal(0)),
      recentPaymentCount: jest.fn().mockResolvedValue(0),
      blockAccount: jest.fn().mockResolvedValue(undefined),
    }),
    transition: jest.fn().mockImplementation(async (
      _db: unknown,
      paymentId: string,
      from: PaymentState,
      event: PaymentEvent,
      _source: string,
      patch: { rejectionReason?: string; externalReference?: string; now?: Date } = {},
    ) => {
      if (!current || current.paymentId !== paymentId || current.state !== from) return false;
      const next = PaymentStateMachine.next(from, event);
      current = {
        ...current,
        state: next,
        rejectionReason: patch.rejectionReason ?? current.rejectionReason,
        externalPaymentReference: patch.externalReference ?? current.externalPaymentReference,
      };
      history.push({ previous: from, next, event });
      return true;
    }),
    getPayment: jest.fn().mockImplementation(async () => current),
    getPaymentForUpdate: jest.fn().mockImplementation(async () => current),
    getPaymentEventMetadata: jest.fn().mockResolvedValue({
      billerName: options.billerName ?? 'ElectroCo',
      phone: '01012345678',
      email: 'customer@example.com',
      version: 4,
    }),
    getHoldId: jest.fn().mockResolvedValue('hold-1'),
    scheduleRequeries: jest.fn().mockResolvedValue(undefined),
    setExternalReference: jest.fn().mockImplementation(async (_id: string, reference: string) => {
      if (current) current.externalPaymentReference = reference;
    }),
  };
  const wallet = {
    hold: options.holdError ? jest.fn().mockRejectedValue(options.holdError) : jest.fn().mockResolvedValue(undefined),
    confirmCharge: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
  };
  const fees = {
    quote: jest.fn().mockResolvedValue({ amount: '100.00', fee: '2.50', total: '102.50' }),
  };
  const billers = {
    pay: options.billerError
      ? jest.fn().mockRejectedValue(options.billerError)
      : jest.fn().mockResolvedValue(options.billerResult ?? { status: 'SUCCESS' }),
    inquire: jest.fn().mockResolvedValue({ status: 'SUCCESS', billAmountEgp: '100.00' }),
  };
  const dataSource = {
    transaction: jest.fn(async (work: (manager: EntityManager) => Promise<unknown>) => work({} as EntityManager)),
  };
  const outbox = { publishPayment: jest.fn().mockResolvedValue(undefined) };
  const eventBus = new PaymentEventBus();
  const events: PaymentNotification[] = [];
  eventBus.subscribe((event) => { events.push(event); });
  const service = new PaymentsService(
    dataSource as unknown as DataSource,
    fees as unknown as FeeCalculatorService,
    wallet as unknown as WalletService,
    billers as unknown as BillerGateway,
    eventBus,
    loadPaymentRules({ BILLER_REQUEST_TIMEOUT_MS: '50' }),
    repository as unknown as PaymentRepository,
    options.withOutbox ? outbox as unknown as EventBus : undefined,
  );
  const command: PayCommand = {
    idempotencyKey: 'flow-key-1',
    customerUserId: 'customer-1',
    billerServiceId: 'service-1',
    amount: '100.00',
    customerInputs: { accountNumber: '123' },
  };
  return { service, repository, wallet, fees, billers, dataSource, events, command, history, outbox, current: () => current };
}

describe('PaymentsService payment orchestration', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('holds funds, sends the biller request, confirms the wallet charge and publishes completion', async () => {
    const h = flowHarness();
    const result = await h.service.pay(h.command);

    expect(result).toMatchObject({ state: PaymentState.COMPLETED, billAmount: '100.00', totalAmount: '102.50' });
    expect(h.wallet.hold).toHaveBeenCalledWith('payment-1', '102.50', 'pay-hold-payment-1');
    expect(h.billers.pay).toHaveBeenCalledWith(BillerCode.ELECTRO_CO, expect.objectContaining({
      amountEgp: '100.00',
      externalServiceCode: 'ELEC-1',
      paymentReference: 'PL-FLOW-1',
    }));
    expect(h.wallet.confirmCharge).toHaveBeenCalledWith('hold-1', '2.50', 'pay-confirm-payment-1', expect.anything());
    expect(h.wallet.release).not.toHaveBeenCalled();
    expect(h.events.map((event) => event.type)).toEqual(['PAYMENT_COMPLETED']);
    expect(h.history.map((item) => item.next)).toEqual([
      PaymentState.INITIATED,
      PaymentState.FUNDS_HELD,
      PaymentState.SENT_TO_BILLER,
      PaymentState.COMPLETED,
    ]);
  });

  it('releases held funds after a definitive biller refusal and publishes one failure event', async () => {
    const h = flowHarness({ billerResult: { status: 'FAILED', responseCode: 'DECLINED', message: 'Card declined' } });
    const result = await h.service.pay(h.command);

    expect(result).toMatchObject({ state: PaymentState.REFUNDED, rejectionReason: 'DECLINED: Card declined' });
    expect(h.wallet.release).toHaveBeenCalledWith('hold-1', 'pay-release-payment-1', expect.anything());
    expect(h.wallet.confirmCharge).not.toHaveBeenCalled();
    expect(h.events).toHaveLength(1);
    expect(h.events[0]).toMatchObject({ type: 'PAYMENT_FAILED', reason: 'DECLINED: Card declined' });
  });

  it('keeps an accepted TopUpNet request pending and stores its external reference', async () => {
    const h = flowHarness({
      billerName: 'TopUpNet',
      billerResult: { status: 'PENDING', externalPaymentReference: 'TOPUP-REF-1' },
    });
    const result = await h.service.pay({
      ...h.command,
      billerServiceId: 'service-1',
      customerInputs: { phoneNumber: '01012345678' },
    });

    expect(result.state).toBe(PaymentState.SENT_TO_BILLER);
    expect(h.repository.setExternalReference).toHaveBeenCalledWith('payment-1', 'TOPUP-REF-1');
    expect(h.wallet.confirmCharge).not.toHaveBeenCalled();
    expect(h.wallet.release).not.toHaveBeenCalled();
    expect(h.billers.pay).toHaveBeenCalledWith(BillerCode.TOP_UP_NET, expect.objectContaining({
      callbackUrl: expect.stringMatching(/\/callbacks\/topupnet$/),
    }));
  });

  it('moves a timed-out biller payment to Unknown, retains the hold and schedules three retries', async () => {
    const h = flowHarness({ billerError: new BillerTimeoutError('provider timed out', 'ELECTRO_CO') });
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const result = await h.service.pay(h.command);

    expect(result.state).toBe(PaymentState.UNKNOWN);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^Payment \S+ is Unknown: provider timed out$/));
    expect(h.repository.scheduleRequeries).toHaveBeenCalledWith(
      'payment-1',
      expect.any(Date),
      [1, 5, 15],
      expect.anything(),
    );
    expect(h.wallet.confirmCharge).not.toHaveBeenCalled();
    expect(h.wallet.release).not.toHaveBeenCalled();
    expect(h.events.map((event) => event.type)).toEqual(['PAYMENT_UNKNOWN']);
  });

  it('rejects before calling the biller when the wallet cannot place a hold', async () => {
    const h = flowHarness({ holdError: new InsufficientFundsException() });
    const result = await h.service.pay(h.command);

    expect(result).toMatchObject({ state: PaymentState.REJECTED, rejectionReason: 'INSUFFICIENT_FUNDS' });
    expect(h.billers.pay).not.toHaveBeenCalled();
    expect(h.wallet.confirmCharge).not.toHaveBeenCalled();
    expect(h.wallet.release).not.toHaveBeenCalled();
    expect(h.events.map((event) => event.type)).toEqual(['PAYMENT_REJECTED']);
  });

  it('refunds when the biller request was rejected locally before it could reach the provider', async () => {
    const h = flowHarness({ billerError: new BillerConfigurationError('missing provider key', 'ELECTRO_CO') });
    const result = await h.service.pay(h.command);
    expect(result.state).toBe(PaymentState.REFUNDED);
    expect(h.wallet.release).toHaveBeenCalledTimes(1);
    expect(h.wallet.confirmCharge).not.toHaveBeenCalled();
  });

  it('does not treat a generic hold failure as insufficient funds', async () => {
    const h = flowHarness({ holdError: new Error('wallet database unavailable') });
    await expect(h.service.pay(h.command)).rejects.toThrow('wallet database unavailable');
    expect(h.billers.pay).not.toHaveBeenCalled();
    expect(h.current()?.state).toBe(PaymentState.REJECTED);
  });

  it('rejects an agent id that does not belong to an AGENT account', async () => {
    const h = flowHarness();
    h.repository.getAccount.mockImplementation(async (userId: string) => ({
      userId,
      role: 'CUSTOMER',
      verificationLevel: 'BASIC',
      walletId: `wallet-${userId}`,
    }));
    await expect(h.service.pay({ ...h.command, agentUserId: 'not-an-agent' })).rejects.toBeInstanceOf(BadRequestException);
    expect(h.repository.insertPayment).not.toHaveBeenCalled();
  });

  it('rejects when the account or its wallet is missing', async () => {
    const h = flowHarness();
    h.repository.getAccount.mockResolvedValueOnce(null as never);
    await expect(h.service.pay(h.command)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('treats a generic biller transport error as Unknown and retains the wallet hold', async () => {
    const h = flowHarness({ billerError: new Error('connection reset') });
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const result = await h.service.pay(h.command);
    expect(result.state).toBe(PaymentState.UNKNOWN);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^Payment \S+ is Unknown: connection reset$/));
    expect(h.wallet.release).not.toHaveBeenCalled();
    expect(h.repository.scheduleRequeries).toHaveBeenCalledTimes(1);
    expect(h.events.map((event) => event.type)).toEqual(['PAYMENT_UNKNOWN']);
  });

  it('refunds safely when the biller operation is unsupported locally', async () => {
    const h = flowHarness({
      billerError: new BillerOperationNotSupportedError('inquiry is unsupported', 'TOP_UP_NET'),
    });
    const result = await h.service.pay(h.command);
    expect(result.state).toBe(PaymentState.REFUNDED);
    expect(h.wallet.release).toHaveBeenCalledTimes(1);
    expect(h.wallet.confirmCharge).not.toHaveBeenCalled();
  });

  it('does not charge or publish again when a completed payment receives a repeated success', async () => {
    const h = flowHarness();
    await h.service.pay(h.command);
    h.events.length = 0;

    const result = await h.service.applyBillerOutcome('payment-1', 'SUCCESS', 'duplicate-callback');

    expect(result.state).toBe(PaymentState.COMPLETED);
    expect(h.wallet.confirmCharge).toHaveBeenCalledTimes(1);
    expect(h.events).toHaveLength(0);
  });

  it('does not move a completed payment to Unknown or schedule retries', async () => {
    const h = flowHarness();
    await h.service.pay(h.command);
    h.events.length = 0;
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const result = await h.service.markUnknown('payment-1', new Error('late timeout'));

    expect(result.state).toBe(PaymentState.COMPLETED);
    expect(warn).not.toHaveBeenCalled();
    expect(h.repository.scheduleRequeries).not.toHaveBeenCalled();
    expect(h.events).toHaveLength(0);
  });

  it('reports a missing payment when callback-window expiry tries to mark it Unknown', async () => {
    const h = flowHarness();
    await expect(h.service.markUnknown('missing-payment')).rejects.toBeInstanceOf(NotFoundException);
    expect(h.repository.transition).not.toHaveBeenCalled();
  });

  it('does not schedule a retry when the guarded Unknown transition loses a race', async () => {
    const h = flowHarness({
      billerName: 'TopUpNet',
      billerResult: { status: 'PENDING', externalPaymentReference: 'TOPUP-REF-2' },
    });
    await h.service.pay(h.command);
    h.repository.transition.mockResolvedValueOnce(false);
    h.events.length = 0;

    const result = await h.service.markUnknown('payment-1');

    expect(result.state).toBe(PaymentState.SENT_TO_BILLER);
    expect(h.repository.scheduleRequeries).not.toHaveBeenCalled();
    expect(h.events).toHaveLength(0);
  });

  it('rejects a biller success when the guarded state transition loses a race', async () => {
    const h = flowHarness({
      billerName: 'TopUpNet',
      billerResult: { status: 'PENDING', externalPaymentReference: 'TOPUP-REF-3' },
    });
    await h.service.pay(h.command);
    h.repository.transition.mockResolvedValueOnce(false);
    h.events.length = 0;

    await expect(h.service.applyBillerOutcome('payment-1', 'SUCCESS', 'topupnet-callback'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(h.events).toHaveLength(0);
  });

  it('publishes a Completed settlement event to the durable outbox inside the transaction', async () => {
    const h = flowHarness({ withOutbox: true });
    await h.service.pay(h.command);

    expect(h.repository.getPaymentEventMetadata).toHaveBeenCalledWith('payment-1', expect.anything());
    expect(h.outbox.publishPayment).toHaveBeenCalledWith(expect.objectContaining({
      paymentId: 'payment-1',
      reference: 'PL-FLOW-1',
      billerCode: 'ELECTROCO',
      amount: '100.00',
      status: 'Completed',
      customerId: 'customer-1',
      settlementDate: '2026-12-18',
      version: 4,
    }), expect.anything());
  });
});
