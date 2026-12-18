import { createHmac } from 'node:crypto';
import { BillerConfigurationError, BillerHttpError, BillerProtocolError } from '../src/biller-integration/clients/biller-client.errors';
import { ElectroCoAdapter } from '../src/biller-integration/adapters/electroco.adapter';
import { BillerInquiryRequest } from '../src/biller-integration/dto/biller-inquiry.dto';
import { BillerPaymentRequest } from '../src/biller-integration/dto/biller-payment.dto';
import { copyEnvironment, jsonResponse, textResponse } from './fetch-test-utils';

describe('ElectroCoAdapter', () => {
  let adapter: ElectroCoAdapter;
  const originalEnv = copyEnvironment();

  const inquiryRequest: BillerInquiryRequest = {
    requestReference: 'PAYLINK-INQ-001',
    externalServiceCode: 'ELEC-01',
    customerInputs: { meterNumber: '123456789' },
  };

  const paymentRequest: BillerPaymentRequest = {
    paymentReference: 'PAYLINK-PAY-001',
    externalServiceCode: 'ELEC-01',
    amountEgp: '12.34',
    customerInputs: { meterNumber: '123456789' },
  };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      ELECTROCO_BASE_URL: 'http://localhost:4101',
      ELECTROCO_INQUIRY_PATH: '/api/v2/inquiry',
      ELECTROCO_PAYMENT_PATH: '/api/v2/payments',
      ELECTROCO_API_SECRET: 'test-electroco-secret',
      BILLER_REQUEST_TIMEOUT_MS: '10000',
    };
    adapter = new ElectroCoAdapter();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('converts an EGP payment amount into integer piasters and signs the request', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(jsonResponse({
      status: 'paid',
      external_reference: 'ECO-PAY-101',
      response_code: '00',
      message: 'Payment completed',
    }));

    const result = await adapter.pay(paymentRequest);

    expect(result).toEqual({
      status: 'SUCCESS',
      externalPaymentReference: 'ECO-PAY-101',
      responseCode: '00',
      message: 'Payment completed',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:4101/api/v2/payments');

    const sentPayload = JSON.parse(String(init?.body));
    expect(sentPayload).toEqual({
      api_version: 2,
      payment_ref: 'PAYLINK-PAY-001',
      service_code: 'ELEC-01',
      amount_piasters: '1234',
      customer_fields: { meterNumber: '123456789' },
    });

    // This verifies the current starter's HMAC-SHA256/X-Signature implementation.
    // The actual mock-server contract must confirm the algorithm and header name.
    const expectedSignature = createHmac('sha256', 'test-electroco-secret')
      .update(JSON.stringify(sentPayload))
      .digest('hex');
    expect(init?.headers).toMatchObject({ 'X-Signature': expectedSignature });
  });

  it('converts an inquiry amount from piasters into an EGP decimal string', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(jsonResponse({
      status: 'success',
      bill_amount_piasters: '12550',
      external_reference: 'ECO-INQ-101',
      response_code: '00',
    }));

    const result = await adapter.inquire(inquiryRequest);

    expect(result).toEqual({
      status: 'SUCCESS',
      billAmountEgp: '125.50',
      externalReference: 'ECO-INQ-101',
      responseCode: '00',
      message: undefined,
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:4101/api/v2/inquiry');
    expect(JSON.parse(String(init?.body))).toEqual({
      api_version: 2,
      request_ref: 'PAYLINK-INQ-001',
      service_code: 'ELEC-01',
      customer_fields: { meterNumber: '123456789' },
    });
  });

  it.each(['12.345', '-1.00', 'not-a-number']) (
    'rejects invalid EGP amount %s before sending a request', async (amountEgp) => {
      const fetchMock = jest.spyOn(globalThis, 'fetch');

      await expect(adapter.pay({ ...paymentRequest, amountEgp }))
        .rejects.toBeInstanceOf(BillerProtocolError);

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('rejects a missing ElectroCo API secret before sending a request', async () => {
    delete process.env.ELECTROCO_API_SECRET;
    const fetchMock = jest.spyOn(globalThis, 'fetch');

    await expect(adapter.pay(paymentRequest))
      .rejects.toBeInstanceOf(BillerConfigurationError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an unrecognized response status', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'maybe' }));

    await expect(adapter.pay(paymentRequest))
      .rejects.toBeInstanceOf(BillerProtocolError);
  });

  it('turns a non-2xx response into a BillerHttpError', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(textResponse('service unavailable', 503));

    await expect(adapter.pay(paymentRequest))
      .rejects.toBeInstanceOf(BillerHttpError);
  });
});
