import {
  BillerConfigurationError,
  BillerHttpError,
  BillerProtocolError,
  BillerTimeoutError,
  BillerTransportError,
} from '../src/biller-integration/clients/biller-client.errors';
import { BaseBillerClient } from '../src/biller-integration/clients/base-biller-client';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';
import {
  BillerInquiryRequest,
  BillerInquiryResult,
} from '../src/biller-integration/dto/biller-inquiry.dto';
import {
  BillerPaymentRequest,
  BillerPaymentResult,
} from '../src/biller-integration/dto/biller-payment.dto';
import type {
  BillerPaymentStatus,
} from '../src/biller-integration/clients/biller-client.interface';

/** Exposes the protected helpers without changing production visibility. */
class TestBillerClient extends BaseBillerClient {
  protected readonly billerCode = BillerCode.ELECTRO_CO;

  inquire(_request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    void _request;
    return Promise.resolve({} as BillerInquiryResult);
  }

  pay(_request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    void _request;
    return Promise.resolve({} as BillerPaymentResult);
  }

  queryPaymentStatus(
  _paymentReference: string,
): Promise<BillerPaymentStatus> {
  void _paymentReference;
  return Promise.resolve('UNAVAILABLE');
}
  getEndpoint(baseUrlEnv: string, pathEnv: string, defaultPath: string): string {
    return this.endpoint(baseUrlEnv, pathEnv, defaultPath);
  }

  getTimeoutMs(): number {
    return this.timeoutMs();
  }

  sendJson<T>(
    url: string,
    body: unknown,
    headers?: Record<string, string>,
  ): Promise<T> {
    return this.postJson<T>(url, body, headers);
  }

  sendXml(
    url: string,
    xml: string,
    headers?: Record<string, string>,
  ): Promise<string> {
    return this.postXml(url, xml, headers);
  }
}

describe('BaseBillerClient', () => {
  const BASE_URL_ENV = 'TEST_BILLER_BASE_URL';
  const PATH_ENV = 'TEST_BILLER_PATH';
  const TIMEOUT_ENV = 'BILLER_REQUEST_TIMEOUT_MS';
  let client: TestBillerClient;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    client = new TestBillerClient();
    delete process.env[BASE_URL_ENV];
    delete process.env[PATH_ENV];
    delete process.env[TIMEOUT_ENV];
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    delete process.env[BASE_URL_ENV];
    delete process.env[PATH_ENV];
    delete process.env[TIMEOUT_ENV];
  });

  describe('endpoint()', () => {
    it('throws a configuration error when the base URL environment variable is missing', () => {
      expect(() => client.getEndpoint(BASE_URL_ENV, PATH_ENV, '/inquiry')).toThrow(
        BillerConfigurationError,
      );
    });

    it('joins the base URL and configured path while removing trailing base URL slashes', () => {
      process.env[BASE_URL_ENV] = 'https://electroco.example///';
      process.env[PATH_ENV] = '/api/v2/payments';

      expect(client.getEndpoint(BASE_URL_ENV, PATH_ENV, '/inquiry')).toBe(
        'https://electroco.example/api/v2/payments',
      );
    });

    it('uses the default path when no path environment variable is configured', () => {
      process.env[BASE_URL_ENV] = 'https://electroco.example';

      expect(client.getEndpoint(BASE_URL_ENV, PATH_ENV, 'api/inquiry')).toBe(
        'https://electroco.example/api/inquiry',
      );
    });

    it('throws a configuration error when the configured URL is invalid', () => {
      process.env[BASE_URL_ENV] = 'not a valid URL';

      expect(() => client.getEndpoint(BASE_URL_ENV, PATH_ENV, '/inquiry')).toThrow(
        BillerConfigurationError,
      );
    });
  });

  describe('timeoutMs()', () => {
    it('uses 10 seconds by default', () => {
      expect(client.getTimeoutMs()).toBe(10_000);
    });

    it('uses a valid positive configured timeout', () => {
      process.env[TIMEOUT_ENV] = '2500';

      expect(client.getTimeoutMs()).toBe(2500);
    });

    it.each(['0', '-10', 'not-a-number', 'Infinity']) (
      'falls back to 10 seconds for invalid timeout value %s',
      (value) => {
        process.env[TIMEOUT_ENV] = value;
        expect(client.getTimeoutMs()).toBe(10_000);
      },
    );
  });

  describe('postJson()', () => {
    it('posts JSON with default and custom headers and parses the response', async () => {
      fetchSpy.mockResolvedValue(
        new Response(JSON.stringify({ reference: 'EC-123', accepted: true }), {
          status: 200,
        }),
      );
      const body = { accountNumber: '123456', amount: '45.00' };

      await expect(
        client.sendJson<{ reference: string; accepted: boolean }>(
          'https://electroco.example/pay',
          body,
          { 'X-Request-Id': 'request-1', Accept: 'application/custom+json' },
        ),
      ).resolves.toEqual({ reference: 'EC-123', accepted: true });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, options] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://electroco.example/pay');
      expect(options.method).toBe('POST');
      expect(options.headers).toEqual({
        Accept: 'application/custom+json',
        'Content-Type': 'application/json',
        'X-Request-Id': 'request-1',
      });
      expect(options.body).toBe(JSON.stringify(body));
      expect(options.signal).toBeInstanceOf(AbortSignal);
    });

    it('throws an HTTP error for a non-success response', async () => {
      fetchSpy.mockResolvedValue(new Response('rejected by biller', { status: 503 }));

      await expect(client.sendJson('https://electroco.example/pay', {})).rejects.toBeInstanceOf(
        BillerHttpError,
      );
    });

    it('throws a protocol error when the response body is empty', async () => {
      fetchSpy.mockResolvedValue(new Response('   ', { status: 200 }));

      await expect(client.sendJson('https://electroco.example/pay', {})).rejects.toBeInstanceOf(
        BillerProtocolError,
      );
    });

    it('throws a protocol error when the response body is not valid JSON', async () => {
      fetchSpy.mockResolvedValue(new Response('<html>not JSON</html>', { status: 200 }));

      await expect(client.sendJson('https://electroco.example/pay', {})).rejects.toBeInstanceOf(
        BillerProtocolError,
      );
    });

    it('maps a timeout error to BillerTimeoutError', async () => {
      fetchSpy.mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));

      await expect(client.sendJson('https://electroco.example/pay', {})).rejects.toBeInstanceOf(
        BillerTimeoutError,
      );
    });

    it('maps an abort error to BillerTimeoutError', async () => {
      fetchSpy.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));

      await expect(client.sendJson('https://electroco.example/pay', {})).rejects.toBeInstanceOf(
        BillerTimeoutError,
      );
    });

    it('maps ordinary fetch errors to BillerTransportError', async () => {
      fetchSpy.mockRejectedValue(new Error('connection refused'));

      await expect(client.sendJson('https://electroco.example/pay', {})).rejects.toBeInstanceOf(
        BillerTransportError,
      );
    });

    it('handles a non-Error transport rejection', async () => {
      fetchSpy.mockRejectedValue('socket unavailable');

      await expect(client.sendJson('https://electroco.example/pay', {})).rejects.toBeInstanceOf(
        BillerTransportError,
      );
    });
  });

  describe('postXml()', () => {
    it('posts XML with SOAP-oriented default headers and returns the response text', async () => {
      const responseXml = '<PaymentResponse><Status>Accepted</Status></PaymentResponse>';
      fetchSpy.mockResolvedValue(new Response(responseXml, { status: 200 }));
      const requestXml = '<PaymentRequest><Amount>45.00</Amount></PaymentRequest>';

      await expect(
        client.sendXml('https://aquaco.example/payment', requestXml, { SOAPAction: 'Pay' }),
      ).resolves.toBe(responseXml);

      const [url, options] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://aquaco.example/payment');
      expect(options.method).toBe('POST');
      expect(options.headers).toEqual({
        Accept: 'text/xml, application/soap+xml',
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: 'Pay',
      });
      expect(options.body).toBe(requestXml);
      expect(options.signal).toBeInstanceOf(AbortSignal);
    });

    it('throws an HTTP error for a non-success response', async () => {
      fetchSpy.mockResolvedValue(new Response('<Fault/>', { status: 500 }));

      await expect(
        client.sendXml('https://aquaco.example/payment', '<Payment/>'),
      ).rejects.toBeInstanceOf(BillerHttpError);
    });

    it('throws a protocol error when the XML response is empty', async () => {
      fetchSpy.mockResolvedValue(new Response('  ', { status: 200 }));

      await expect(
        client.sendXml('https://aquaco.example/payment', '<Payment/>'),
      ).rejects.toBeInstanceOf(BillerProtocolError);
    });

    it('maps a timeout error to BillerTimeoutError', async () => {
      fetchSpy.mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));

      await expect(
        client.sendXml('https://aquaco.example/payment', '<Payment/>'),
      ).rejects.toBeInstanceOf(BillerTimeoutError);
    });

    it('maps an abort error to BillerTimeoutError', async () => {
      fetchSpy.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));

      await expect(
        client.sendXml('https://aquaco.example/payment', '<Payment/>'),
      ).rejects.toBeInstanceOf(BillerTimeoutError);
    });

    it('maps ordinary fetch errors to BillerTransportError', async () => {
      fetchSpy.mockRejectedValue(new Error('connection refused'));

      await expect(
        client.sendXml('https://aquaco.example/payment', '<Payment/>'),
      ).rejects.toBeInstanceOf(BillerTransportError);
    });
  });
});
