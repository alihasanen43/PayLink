import { TopUpNetAdapter } from '../src/biller-integration/adapters/topupnet.adapter';
import {
  BillerOperationNotSupportedError,
  BillerProtocolError,
} from '../src/biller-integration/clients/biller-client.errors';
import { BillerInquiryRequest } from '../src/biller-integration/dto/biller-inquiry.dto';
import {
  BillerPaymentRequest,
  TopUpNetCallbackPayload,
} from '../src/biller-integration/dto/biller-payment.dto';
import { copyEnvironment, jsonResponse } from './fetch-test-utils';

describe('TopUpNetAdapter', () => {
  let adapter: TopUpNetAdapter;
  const originalEnv = copyEnvironment();

  const inquiryRequest: BillerInquiryRequest = {
    requestReference: 'PAYLINK-INQ-003',
    externalServiceCode: 'MOBILE-01',
    customerInputs: { phoneNumber: '01012345678' },
  };

  const paymentRequest: BillerPaymentRequest = {
    paymentReference: 'PAYLINK-PAY-003',
    externalServiceCode: 'MOBILE-01',
    amountEgp: '50.00',
    customerInputs: { phoneNumber: '01012345678' },
    callbackUrl: 'http://paylink.local/api/biller-callbacks/topupnet',
  };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      TOPUPNET_BASE_URL: 'http://localhost:4103',
      TOPUPNET_PAYMENT_PATH: '/payments',
      BILLER_REQUEST_TIMEOUT_MS: '10000',
    };
    adapter = new TopUpNetAdapter();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it.each([
    ['accepted', 'PENDING'],
    ['pending', 'PENDING'],
    ['success', 'SUCCESS'],
    ['completed', 'SUCCESS'],
    ['failed', 'FAILED'],
    ['rejected', 'FAILED'],
  ] as const)('maps TopUpNet status %s to %s', async (externalStatus, expectedStatus) => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(jsonResponse({
      status: externalStatus,
      reference: 'TOPUP-301',
      code: '00',
      message: 'Provider response',
    }));

    const result = await adapter.pay(paymentRequest);

    expect(result).toEqual({
      status: expectedStatus,
      externalPaymentReference: 'TOPUP-301',
      responseCode: '00',
      message: 'Provider response',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:4103/payments');
    expect(JSON.parse(String(init?.body))).toEqual({
      reference: 'PAYLINK-PAY-003',
      service_code: 'MOBILE-01',
      amount: '50.00',
      customer_fields: { phoneNumber: '01012345678' },
      callback_url: paymentRequest.callbackUrl,
    });
  });

  it('requires a callback URL before sending a payment request', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');

    await expect(adapter.pay({ ...paymentRequest, callbackUrl: undefined }))
      .rejects.toBeInstanceOf(BillerProtocolError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports live inquiry as unsupported', async () => {
    await expect(adapter.inquire(inquiryRequest))
      .rejects.toBeInstanceOf(BillerOperationNotSupportedError);
  });

  it('normalizes a successful callback', () => {
    const callback: TopUpNetCallbackPayload = {
      paymentReference: 'PAYLINK-PAY-003',
      externalPaymentReference: 'TOPUP-301',
      eventId: 'EVENT-301',
      status: 'success',
    };

    expect(adapter.normalizeCallback(callback)).toEqual({
      paymentReference: 'PAYLINK-PAY-003',
      externalPaymentReference: 'TOPUP-301',
      externalEventId: 'EVENT-301',
      status: 'SUCCESS',
    });
  });

  it('normalizes a failed callback', () => {
    expect(adapter.normalizeCallback({
      paymentReference: 'PAYLINK-PAY-003',
      status: 'failed',
    })).toEqual({
      paymentReference: 'PAYLINK-PAY-003',
      externalPaymentReference: undefined,
      externalEventId: undefined,
      status: 'FAILED',
    });
  });

  it('rejects an invalid callback status at runtime', () => {
    const malformedCallback = {
      paymentReference: 'PAYLINK-PAY-003',
      status: 'maybe',
    } as unknown as TopUpNetCallbackPayload;

    expect(() => adapter.normalizeCallback(malformedCallback))
      .toThrow(BillerProtocolError);
  });

  it('rejects a callback without a payment reference', () => {
    const malformedCallback = {
      paymentReference: '   ',
      status: 'success',
    } as TopUpNetCallbackPayload;

    expect(() => adapter.normalizeCallback(malformedCallback))
      .toThrow(BillerProtocolError);
  });
});
