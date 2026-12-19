import { BadRequestException, Logger, UnauthorizedException } from '@nestjs/common';
import { BillerProtocolError } from '../src/biller-integration/clients/biller-client.errors';
import { NormalizedBillerCallback, TopUpNetCallbackPayload } from '../src/biller-integration/dto/biller-payment.dto';
import { TopUpNetService } from '../src/biller-integration/services/topupnet.service';
import { BillerCallbackService } from '../src/payment-processing/biller-callback.service';
import { PaymentState } from '../src/payment-processing/domain/payment-state';
import { PaymentRepository, PaymentRecord } from '../src/payment-processing/payment.repository';
import { PaymentsService } from '../src/payment-processing/payments.service';

const normalized: NormalizedBillerCallback = {
  paymentReference: 'PL-100',
  externalPaymentReference: 'TOP-100',
  externalEventId: 'event-100',
  status: 'SUCCESS',
};

function payment(state: PaymentState): PaymentRecord {
  return {
    paymentId: 'payment-1',
    paymentReference: normalized.paymentReference,
    customerUserId: 'customer-1',
    agentUserId: null,
    fundingWalletId: 'wallet-1',
    billerServiceId: 'service-1',
    billAmount: '100.00',
    serviceFee: '2.50',
    totalAmount: '102.50',
    state,
    rejectionReason: state === PaymentState.FAILED ? 'DECLINED' : null,
    externalPaymentReference: null,
    customerInputs: { phone: '01000000000' },
    createdAt: new Date('2026-12-18T00:00:00Z'),
  };
}

function buildService(options: {
  state?: PaymentState;
  callbackId?: string | null;
  secret?: string;
  normalize?: jest.Mock;
  applyError?: Error;
} = {}) {
  const record = options.state ? payment(options.state) : null;
  const repo = {
    getPaymentByReference: jest.fn().mockResolvedValue(record),
    getBillerIdForPayment: jest.fn().mockResolvedValue('biller-1'),
    insertCallback: jest.fn().mockResolvedValue(options.callbackId === undefined ? 'callback-1' : options.callbackId),
    finishCallback: jest.fn().mockResolvedValue(undefined),
    deleteCallback: jest.fn().mockResolvedValue(undefined),
  };
  const payments = {
    applyBillerOutcome: options.applyError
      ? jest.fn().mockRejectedValue(options.applyError)
      : jest.fn().mockResolvedValue(undefined),
  };
  const topUpNet = {
    normalizeCallback: options.normalize ?? jest.fn().mockReturnValue(normalized),
  };
  const service = new BillerCallbackService(
    repo as unknown as PaymentRepository,
    payments as unknown as PaymentsService,
    topUpNet as unknown as TopUpNetService,
    options.secret ? { TOPUPNET_CALLBACK_SECRET: options.secret } : {},
  );
  return { service, repo, payments, topUpNet };
}

const payload: TopUpNetCallbackPayload = {
  paymentReference: normalized.paymentReference,
  externalPaymentReference: normalized.externalPaymentReference,
  eventId: normalized.externalEventId,
  status: 'success',
};

describe('BillerCallbackService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('rejects a callback when a configured shared secret is missing or incorrect', async () => {
    const { service, repo } = buildService({ secret: 'expected-secret' });
    await expect(service.handleTopUpNet(payload)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.handleTopUpNet(payload, 'wrong-secret')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repo.insertCallback).not.toHaveBeenCalled();
  });

  it('converts a provider protocol error into a bad request', async () => {
    const normalize = jest.fn().mockImplementation(() => { throw new BillerProtocolError('bad callback', 'TOP_UP_NET'); });
    const { service, repo } = buildService({ normalize });
    await expect(service.handleTopUpNet(payload)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.insertCallback).not.toHaveBeenCalled();
  });

  it('records and acknowledges a callback for an unknown payment reference', async () => {
    const { service, repo } = buildService();
    await expect(service.handleTopUpNet(payload)).resolves.toEqual({ result: 'UNKNOWN_REFERENCE' });
    expect(repo.insertCallback).toHaveBeenCalledWith(expect.objectContaining({ paymentId: null, billerId: null }));
    expect(repo.finishCallback).toHaveBeenCalledWith('callback-1', 'UNKNOWN_REFERENCE', expect.any(Date));
  });

  it('ignores a duplicate callback based on its persisted fingerprint', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { service, repo, payments } = buildService({ callbackId: null });
    await expect(service.handleTopUpNet(payload)).resolves.toEqual({ result: 'DUPLICATE_IGNORED' });
    expect(repo.finishCallback).not.toHaveBeenCalled();
    expect(payments.applyBillerOutcome).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Duplicate TopUpNet callback ignored'));
  });

  it.each([PaymentState.SENT_TO_BILLER, PaymentState.UNKNOWN])(
    'applies a successful callback when the payment is %s',
    async (state) => {
      const { service, repo, payments } = buildService({ state });
      await expect(service.handleTopUpNet(payload)).resolves.toEqual({ result: 'APPLIED' });
      expect(payments.applyBillerOutcome).toHaveBeenCalledWith('payment-1', 'SUCCESS', 'topupnet-callback', {
        reason: 'TopUpNet reported the top-up failed',
        externalReference: 'TOP-100',
      });
      expect(repo.finishCallback).toHaveBeenCalledWith('callback-1', 'APPLIED', expect.any(Date));
    },
  );

  it('applies a failed callback as a failed biller outcome', async () => {
    const failed = { ...normalized, status: 'FAILED' as const };
    const normalize = jest.fn().mockReturnValue(failed);
    const { service, payments } = buildService({ state: PaymentState.SENT_TO_BILLER, normalize });
    await expect(service.handleTopUpNet({ ...payload, status: 'failed' })).resolves.toEqual({ result: 'APPLIED' });
    expect(payments.applyBillerOutcome).toHaveBeenCalledWith('payment-1', 'FAILED', 'topupnet-callback', expect.any(Object));
  });

  it.each([
    [PaymentState.COMPLETED, 'SUCCESS'],
    [PaymentState.FAILED, 'FAILED'],
    [PaymentState.REFUNDED, 'FAILED'],
  ] as const)('ignores a repeated outcome when payment is %s', async (state, status) => {
    const value = { ...normalized, status };
    const normalize = jest.fn().mockReturnValue(value);
    const { service, payments } = buildService({ state, normalize });
    await expect(service.handleTopUpNet(payload)).resolves.toEqual({ result: 'DUPLICATE_IGNORED' });
    expect(payments.applyBillerOutcome).not.toHaveBeenCalled();
  });

  it.each([
    [PaymentState.COMPLETED, 'FAILED'],
    [PaymentState.FAILED, 'SUCCESS'],
    [PaymentState.REFUNDED, 'SUCCESS'],
  ] as const)(
    'flags a contradictory callback for a final %s payment',
    async (state, status) => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const normalize = jest.fn().mockReturnValue({ ...normalized, status });
      const { service, payments } = buildService({ state, normalize });
      const result = await service.handleTopUpNet(payload);
      expect(result.result).toBe('CONFLICT_FLAGGED');
      expect(payments.applyBillerOutcome).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledWith(expect.stringContaining('Contradictory TopUpNet callback'));
    },
  );

  it('records callbacks for non-final states that cannot currently accept a biller result', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { service, repo, payments } = buildService({ state: PaymentState.INITIATED });
    await expect(service.handleTopUpNet(payload)).resolves.toEqual({ result: 'IGNORED_INVALID_STATE' });
    expect(repo.finishCallback).toHaveBeenCalledWith('callback-1', 'IGNORED_INVALID_STATE', expect.any(Date));
    expect(payments.applyBillerOutcome).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('ignored in state INITIATED'));
  });

  it('deletes the callback record when applying the payment result fails so provider redelivery can retry', async () => {
    const failure = new Error('wallet transaction failed');
    const { service, repo } = buildService({ state: PaymentState.SENT_TO_BILLER, applyError: failure });
    await expect(service.handleTopUpNet(payload)).rejects.toBe(failure);
    expect(repo.deleteCallback).toHaveBeenCalledWith('callback-1');
    expect(repo.finishCallback).not.toHaveBeenCalled();
  });
});
