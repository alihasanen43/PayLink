import { BaseBillerClient } from '../src/biller-integration/clients/base-biller-client';
import {
  BillerConfigurationError,
  BillerHttpError,
  BillerProtocolError,
  BillerTimeoutError,
  BillerTransportError,
} from '../src/biller-integration/clients/biller-client.errors';
import { BillerPaymentStatus } from '../src/biller-integration/clients/biller-client.interface';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';

/** Exposes the protected HTTP/config helpers so each failure path can be tested directly. */
class TestClient extends BaseBillerClient {
  protected readonly billerCode = BillerCode.TOP_UP_NET;

  inquire(): Promise<never> {
    throw new Error('not used in these tests');
  }
  pay(): Promise<never> {
    throw new Error('not used in these tests');
  }
  queryPaymentStatus(): Promise<BillerPaymentStatus> {
    throw new Error('not used in these tests');
  }

  endpointFor(baseEnv: string, pathEnv: string, defaultPath: string): string {
    return this.endpoint(baseEnv, pathEnv, defaultPath);
  }
  timeout(): number {
    return this.timeoutMs();
  }
  get<T>(url: string): Promise<T> {
    return this.getJson<T>(url);
  }
  postJ<T>(url: string, body: unknown, headers?: Record<string, string>): Promise<T> {
    return this.postJson<T>(url, body, headers);
  }
  postX(url: string, xml: string, headers?: Record<string, string>): Promise<string> {
    return this.postXml(url, xml, headers);
  }
  safely<T>(query: () => Promise<T>): Promise<T | undefined> {
    return this.queryStatusSafely(query);
  }
  normalize(status: unknown): BillerPaymentStatus {
    return this.normalizePaymentStatus(status);
  }
}

const URL_ENV = 'TEST_BILLER_BASE_URL';
const PATH_ENV = 'TEST_BILLER_PATH';
const TIMEOUT_ENV = 'BILLER_REQUEST_TIMEOUT_MS';
const ENV_KEYS = [URL_ENV, PATH_ENV, TIMEOUT_ENV];

function errorNamed(name: string): Error {
  return Object.assign(new Error(`${name} raised`), { name });
}

function mockFetchResponse(body: string, status = 200) {
  return jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => new Response(body, { status }));
}

describe('BaseBillerClient protocol handling', () => {
  const client = new TestClient();
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    jest.restoreAllMocks();
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  describe('endpoint()', () => {
    it('rejects a missing base URL variable', () => {
      expect(() => client.endpointFor(URL_ENV, PATH_ENV, 'pay')).toThrow(
        BillerConfigurationError,
      );
      expect(() => client.endpointFor(URL_ENV, PATH_ENV, 'pay')).toThrow(
        `Missing environment variable ${URL_ENV}`,
      );
    });

    it('joins the base URL and default path, ignoring trailing slashes', () => {
      process.env[URL_ENV] = 'https://biller.test/api///';
      expect(client.endpointFor(URL_ENV, PATH_ENV, 'status')).toBe(
        'https://biller.test/api/status',
      );
    });

    it('prefers a configured path over the default', () => {
      process.env[URL_ENV] = 'https://biller.test';
      process.env[PATH_ENV] = 'v2/payments';
      expect(client.endpointFor(URL_ENV, PATH_ENV, 'pay')).toBe(
        'https://biller.test/v2/payments',
      );
    });

    it('rejects a malformed base URL', () => {
      process.env[URL_ENV] = 'not a url';
      expect(() => client.endpointFor(URL_ENV, PATH_ENV, 'pay')).toThrow(
        BillerConfigurationError,
      );
      expect(() => client.endpointFor(URL_ENV, PATH_ENV, 'pay')).toThrow(
        'Invalid URL configured for TOP_UP_NET',
      );
    });
  });

  describe('timeoutMs()', () => {
    it('defaults to 10 seconds', () => {
      expect(client.timeout()).toBe(10_000);
    });

    it('uses a valid configured value', () => {
      process.env[TIMEOUT_ENV] = '2500';
      expect(client.timeout()).toBe(2500);
    });

    for (const invalid of ['abc', '-5', '0']) {
      it(`falls back to the default for the invalid value "${invalid}"`, () => {
        process.env[TIMEOUT_ENV] = invalid;
        expect(client.timeout()).toBe(10_000);
      });
    }
  });

  describe('getJson()', () => {
    it('sends a GET with an Accept header and parses the body', async () => {
      const fetchSpy = mockFetchResponse('{"status":"paid"}');

      await expect(client.get('https://biller.test/status')).resolves.toEqual({
        status: 'paid',
      });

      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe('https://biller.test/status');
      expect(init?.method).toBe('GET');
      expect(init?.headers).toEqual({ Accept: 'application/json' });
    });

    for (const name of ['TimeoutError', 'AbortError']) {
      it(`maps a ${name} to BillerTimeoutError`, async () => {
        jest.spyOn(globalThis, 'fetch').mockRejectedValue(errorNamed(name));
        await expect(client.get('https://biller.test/status')).rejects.toBeInstanceOf(
          BillerTimeoutError,
        );
      });
    }

    it('maps any other network failure to BillerTransportError', async () => {
      jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
      await expect(client.get('https://biller.test/status')).rejects.toBeInstanceOf(
        BillerTransportError,
      );
    });

    it('turns a non-2xx response into BillerHttpError with status and body', async () => {
      mockFetchResponse('upstream down', 503);
      await expect(client.get('https://biller.test/status')).rejects.toMatchObject({
        name: 'BillerHttpError',
        statusCode: 503,
        responseBody: 'upstream down',
      });
    });

    it('rejects an empty body as a protocol error', async () => {
      mockFetchResponse('   ');
      await expect(client.get('https://biller.test/status')).rejects.toThrow(
        'Empty status response',
      );
    });

    it('rejects invalid JSON as a protocol error', async () => {
      mockFetchResponse('<html>oops</html>');
      const result = client.get('https://biller.test/status');
      await expect(result).rejects.toBeInstanceOf(BillerProtocolError);
      await expect(result).rejects.toThrow('Invalid status JSON');
    });
  });

  describe('postJson()', () => {
    it('sends a JSON body with default headers merged with custom ones', async () => {
      const fetchSpy = mockFetchResponse('{"ok":true}');

      await expect(
        client.postJ('https://biller.test/pay', { amount: '10.00' }, { 'X-Api-Key': 'k' }),
      ).resolves.toEqual({ ok: true });

      const [, init] = fetchSpy.mock.calls[0];
      expect(init?.method).toBe('POST');
      expect(init?.body).toBe('{"amount":"10.00"}');
      expect(init?.headers).toEqual({
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Api-Key': 'k',
      });
    });

    for (const name of ['TimeoutError', 'AbortError']) {
      it(`maps a ${name} to BillerTimeoutError`, async () => {
        jest.spyOn(globalThis, 'fetch').mockRejectedValue(errorNamed(name));
        await expect(client.postJ('https://biller.test/pay', {})).rejects.toBeInstanceOf(
          BillerTimeoutError,
        );
      });
    }

    it('maps a network failure to BillerTransportError and keeps its message', async () => {
      jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNRESET'));
      const result = client.postJ('https://biller.test/pay', {});
      await expect(result).rejects.toBeInstanceOf(BillerTransportError);
      await expect(result).rejects.toThrow('TOP_UP_NET transport failed: ECONNRESET');
    });

    it('reports a non-Error rejection as an unknown transport error', async () => {
      jest.spyOn(globalThis, 'fetch').mockRejectedValue('boom');
      await expect(client.postJ('https://biller.test/pay', {})).rejects.toThrow(
        'TOP_UP_NET transport failed: unknown error',
      );
    });

    it('turns a non-2xx response into BillerHttpError', async () => {
      mockFetchResponse('bad request', 400);
      await expect(client.postJ('https://biller.test/pay', {})).rejects.toMatchObject({
        name: 'BillerHttpError',
        statusCode: 400,
        responseBody: 'bad request',
      });
    });

    it('rejects an empty response as a protocol error', async () => {
      mockFetchResponse('');
      await expect(client.postJ('https://biller.test/pay', {})).rejects.toThrow(
        'TOP_UP_NET returned an empty JSON response',
      );
    });

    it('rejects invalid JSON as a protocol error', async () => {
      mockFetchResponse('not json');
      const result = client.postJ('https://biller.test/pay', {});
      await expect(result).rejects.toBeInstanceOf(BillerProtocolError);
      await expect(result).rejects.toThrow('TOP_UP_NET returned invalid JSON');
    });
  });

  describe('postXml()', () => {
    it('sends the XML with SOAP-friendly headers and returns the raw response text', async () => {
      const fetchSpy = mockFetchResponse('<ok/>');

      await expect(
        client.postX('https://biller.test/soap', '<req/>', { SOAPAction: 'pay' }),
      ).resolves.toBe('<ok/>');

      const [, init] = fetchSpy.mock.calls[0];
      expect(init?.method).toBe('POST');
      expect(init?.body).toBe('<req/>');
      expect(init?.headers).toEqual({
        Accept: 'text/xml, application/soap+xml',
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: 'pay',
      });
    });

    for (const name of ['TimeoutError', 'AbortError']) {
      it(`maps a ${name} to BillerTimeoutError`, async () => {
        jest.spyOn(globalThis, 'fetch').mockRejectedValue(errorNamed(name));
        await expect(client.postX('https://biller.test/soap', '<r/>')).rejects.toBeInstanceOf(
          BillerTimeoutError,
        );
      });
    }

    it('maps a network failure to BillerTransportError', async () => {
      jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('socket hang up'));
      await expect(client.postX('https://biller.test/soap', '<r/>')).rejects.toThrow(
        'TOP_UP_NET transport failed: socket hang up',
      );
    });

    it('reports a non-Error rejection as an unknown transport error', async () => {
      jest.spyOn(globalThis, 'fetch').mockRejectedValue(42);
      await expect(client.postX('https://biller.test/soap', '<r/>')).rejects.toThrow(
        'TOP_UP_NET transport failed: unknown error',
      );
    });

    it('turns a non-2xx response into BillerHttpError', async () => {
      mockFetchResponse('<fault/>', 500);
      await expect(client.postX('https://biller.test/soap', '<r/>')).rejects.toMatchObject({
        name: 'BillerHttpError',
        statusCode: 500,
        responseBody: '<fault/>',
      });
    });

    it('rejects an empty response as a protocol error', async () => {
      mockFetchResponse(' ');
      await expect(client.postX('https://biller.test/soap', '<r/>')).rejects.toThrow(
        'TOP_UP_NET returned an empty XML response',
      );
    });
  });

  describe('queryStatusSafely()', () => {
    it('returns the query result when it succeeds', async () => {
      await expect(client.safely(async () => 'PAID')).resolves.toBe('PAID');
    });

    const swallowed: [string, () => Error][] = [
      ['a timeout', () => new BillerTimeoutError('slow', 'TOP_UP_NET')],
      ['a transport failure', () => new BillerTransportError('down', 'TOP_UP_NET')],
      ['HTTP 404', () => new BillerHttpError('TOP_UP_NET', 404, '')],
      ['HTTP 408', () => new BillerHttpError('TOP_UP_NET', 408, '')],
      ['HTTP 429', () => new BillerHttpError('TOP_UP_NET', 429, '')],
      ['HTTP 500', () => new BillerHttpError('TOP_UP_NET', 500, '')],
      ['HTTP 503', () => new BillerHttpError('TOP_UP_NET', 503, '')],
    ];
    for (const [label, makeError] of swallowed) {
      it(`returns undefined (status unknown) for ${label}`, async () => {
        await expect(
          client.safely(async () => {
            throw makeError();
          }),
        ).resolves.toBeUndefined();
      });
    }

    const rethrown: [string, () => Error][] = [
      ['HTTP 400', () => new BillerHttpError('TOP_UP_NET', 400, '')],
      ['HTTP 401', () => new BillerHttpError('TOP_UP_NET', 401, '')],
      ['a protocol error', () => new BillerProtocolError('bad body', 'TOP_UP_NET')],
      ['an unexpected error', () => new Error('bug')],
    ];
    for (const [label, makeError] of rethrown) {
      it(`rethrows ${label}`, async () => {
        const error = makeError();
        await expect(
          client.safely(async () => {
            throw error;
          }),
        ).rejects.toBe(error);
      });
    }
  });

  describe('normalizePaymentStatus()', () => {
    const mapping: [string, BillerPaymentStatus][] = [
      ['paid', 'PAID'],
      ['success', 'PAID'],
      ['completed', 'PAID'],
      ['refused', 'REFUSED'],
      ['rejected', 'REFUSED'],
      ['failed', 'REFUSED'],
      ['declined', 'REFUSED'],
      ['pending', 'PENDING'],
      ['processing', 'PENDING'],
      ['accepted', 'PENDING'],
      ['unavailable', 'UNAVAILABLE'],
    ];
    for (const [input, expected] of mapping) {
      it(`maps "${input}" to ${expected}`, () => {
        expect(client.normalize(input)).toBe(expected);
      });
    }

    it('ignores case and surrounding whitespace', () => {
      expect(client.normalize('  PAID ')).toBe('PAID');
      expect(client.normalize('Declined')).toBe('REFUSED');
    });

    it('rejects a non-string status', () => {
      expect(() => client.normalize(undefined)).toThrow('Missing payment status');
      expect(() => client.normalize(7)).toThrow(BillerProtocolError);
    });

    it('rejects an unrecognised status', () => {
      expect(() => client.normalize('bogus')).toThrow(
        'Unrecognized payment status: bogus',
      );
    });
  });
});
