import { AquaCoAdapter } from '../src/biller-integration/adapters/aquaco.adapter';
import { BillerProtocolError } from '../src/biller-integration/clients/biller-client.errors';
import { BillerInquiryRequest } from '../src/biller-integration/dto/biller-inquiry.dto';
import { BillerPaymentRequest } from '../src/biller-integration/dto/biller-payment.dto';
import { copyEnvironment, textResponse } from './fetch-test-utils';

describe('AquaCoAdapter', () => {
  let adapter: AquaCoAdapter;
  const originalEnv = copyEnvironment();

  const inquiryRequest: BillerInquiryRequest = {
    requestReference: 'PAYLINK-INQ-002',
    externalServiceCode: 'WATER-01',
    customerInputs: { accountNumber: '987654321' },
  };

  const paymentRequest: BillerPaymentRequest = {
    paymentReference: 'PAYLINK-PAY-002',
    externalServiceCode: 'WATER-01',
    amountEgp: '45.00',
    customerInputs: { accountNumber: '987654321' },
  };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      AQUACO_BASE_URL: 'http://localhost:4102',
      AQUACO_INQUIRY_PATH: '/soap/inquiry',
      AQUACO_PAYMENT_PATH: '/soap/payment',
      AQUACO_INQUIRY_SOAP_ACTION: 'Inquiry',
      AQUACO_PAYMENT_SOAP_ACTION: 'Payment',
      BILLER_REQUEST_TIMEOUT_MS: '10000',
    };
    adapter = new AquaCoAdapter();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('sends a SOAP-style XML inquiry and normalizes its response', async () => {
    const responseXml = `<?xml version="1.0"?>
      <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
        <soap:Body>
          <InquiryResponse>
            <Status>Success</Status>
            <BillAmount>125.50</BillAmount>
            <ExternalReference>AQUA-INQ-201</ExternalReference>
            <ResponseCode>00</ResponseCode>
            <Message>Bill found</Message>
          </InquiryResponse>
        </soap:Body>
      </soap:Envelope>`;

    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(textResponse(responseXml));

    const result = await adapter.inquire(inquiryRequest);

    expect(result).toEqual({
      status: 'SUCCESS',
      billAmountEgp: '125.50',
      externalReference: 'AQUA-INQ-201',
      responseCode: '00',
      message: 'Bill found',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:4102/soap/inquiry');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      'Content-Type': 'text/xml; charset=utf-8',
      SOAPAction: 'Inquiry',
    });
    expect(String(init?.body)).toContain('<InquiryRequest>');
    expect(String(init?.body)).toContain('<Reference>PAYLINK-INQ-002</Reference>');
    expect(String(init?.body)).toContain('<ServiceCode>WATER-01</ServiceCode>');
    expect(String(init?.body)).toContain('<Name>accountNumber</Name><Value>987654321</Value>');
  });

  it('escapes XML special characters in customer input values', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(textResponse('<Response><Status>Success</Status></Response>'));

    await adapter.inquire({
      ...inquiryRequest,
      customerInputs: { accountNumber: 'A&B <123>' },
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(String(init?.body)).toContain('A&amp;B &lt;123&gt;');
  });

  it('maps AquaCo overpayment rejection into a FAILED result', async () => {
    const responseXml = `
      <PaymentResponse>
        <Status>Rejected</Status>
        <ErrorCode>OVERPAYMENT</ErrorCode>
        <Message>Payment exceeds bill amount</Message>
      </PaymentResponse>`;

    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(textResponse(responseXml));

    const result = await adapter.pay(paymentRequest);

    expect(result).toEqual({
      status: 'FAILED',
      externalPaymentReference: undefined,
      responseCode: 'OVERPAYMENT',
      message: 'Payment exceeds bill amount',
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(init?.headers).toMatchObject({ SOAPAction: 'Payment' });
    expect(String(init?.body)).toContain('<Field><Name>PaymentAmount</Name><Value>45.00</Value></Field>',);
  });

  it('rejects an unrecognized AquaCo response status', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(textResponse('<Response><Status>WAITING</Status></Response>'));

    await expect(adapter.inquire(inquiryRequest))
      .rejects.toBeInstanceOf(BillerProtocolError);
  });
});
