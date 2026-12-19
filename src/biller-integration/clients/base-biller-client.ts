import {
  BillerConfigurationError,
  BillerHttpError,
  BillerProtocolError,
  BillerTimeoutError,
  BillerTransportError,
} from './biller-client.errors';
import { BillerCode } from '../dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from '../dto/biller-payment.dto';
import {
  BillerClient,
  BillerPaymentStatus,
} from './biller-client.interface';
/**
 * Shared HTTP utilities. Concrete adapters extend this class and implement
 * the BillerClient contract using each biller's own protocol and field names.
 */
export abstract class BaseBillerClient implements BillerClient {
  protected abstract readonly billerCode: BillerCode;

  abstract inquire(request: BillerInquiryRequest): Promise<BillerInquiryResult>;
  abstract pay(request: BillerPaymentRequest): Promise<BillerPaymentResult>;

  protected endpoint(baseUrlEnv: string, pathEnv: string, defaultPath: string): string {
    const baseUrl = process.env[baseUrlEnv];
    if (!baseUrl) {
      throw new BillerConfigurationError(
        `Missing environment variable ${baseUrlEnv}`,
        this.billerCode,
      );
    }

    const path = process.env[pathEnv] || defaultPath;
    try {
      return new URL(path, `${baseUrl.replace(/\/+$/, '')}/`).toString();
    } catch {
      throw new BillerConfigurationError(`Invalid URL configured for ${this.billerCode}`, this.billerCode);
    }
  }

  protected timeoutMs(): number {
    const configured = Number(process.env.BILLER_REQUEST_TIMEOUT_MS || 10_000);
    return Number.isFinite(configured) && configured > 0 ? configured : 10_000;
  }

  protected async getJson<T>(url: string): Promise<T> {
    let response: Response;

    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs()),
      });
    } catch (error: unknown) {
      const name =
        error && typeof error === 'object' && 'name' in error
          ? String((error as { name?: unknown }).name)
          : '';

      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new BillerTimeoutError(
          `${this.billerCode} status request timed out`,
          this.billerCode,
        );
      }

      throw new BillerTransportError(
        `${this.billerCode} status transport failed`,
        this.billerCode,
      );
    }

    const body = await response.text();

    if (!response.ok) {
      throw new BillerHttpError(this.billerCode, response.status, body);
    }

    if (!body.trim()) {
      throw new BillerProtocolError('Empty status response', this.billerCode);
    }

    try {
      return JSON.parse(body) as T;
    } catch {
      throw new BillerProtocolError('Invalid status JSON', this.billerCode);
    }
  }

  protected async queryStatusSafely<T>(
  query: () => Promise<T>,
): Promise<T | undefined> {
  try {
    return await query();
  } catch (error: unknown) {
    if (
      error instanceof BillerTimeoutError ||
      error instanceof BillerTransportError ||
      (
        error instanceof BillerHttpError &&
        (
          error.statusCode === 404 ||
          error.statusCode === 408 ||
          error.statusCode === 429 ||
          error.statusCode >= 500
        )
      )
    ) {
      return undefined;
    }

    throw error;
  }
}

protected normalizePaymentStatus(status: unknown): BillerPaymentStatus {
  if (typeof status !== 'string') {
    throw new BillerProtocolError(
      'Missing payment status',
      this.billerCode,
    );
  }

  switch (status.trim().toLowerCase()) {
    case 'paid':
    case 'success':
    case 'completed':
      return 'PAID';

    case 'refused':
    case 'rejected':
    case 'failed':
    case 'declined':
      return 'REFUSED';

    case 'pending':
    case 'processing':
    case 'accepted':
      return 'PENDING';

    case 'unavailable':
      return 'UNAVAILABLE';

    default:
      throw new BillerProtocolError(
        `Unrecognized payment status: ${status}`,
        this.billerCode,
      );
  }
}

  protected async postJson<T>(
    url: string,
    body: unknown,
    headers: Record<string, string> = {},
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs()),
      });
    } catch (error: unknown) {
      const name = error && typeof error === 'object' && 'name' in error
        ? String((error as { name?: unknown }).name)
        : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new BillerTimeoutError(`${this.billerCode} request timed out`, this.billerCode);
      }
      throw new BillerTransportError(
        `${this.billerCode} transport failed: ${error instanceof Error ? error.message : 'unknown error'}`,
        this.billerCode,
      );
    }

    const responseBody = await response.text();
    if (!response.ok) {
      throw new BillerHttpError(this.billerCode, response.status, responseBody);
    }
    if (!responseBody.trim()) {
      throw new BillerProtocolError(`${this.billerCode} returned an empty JSON response`, this.billerCode);
    }

    try {
      return JSON.parse(responseBody) as T;
    } catch {
      throw new BillerProtocolError(`${this.billerCode} returned invalid JSON`, this.billerCode);
    }
  }

  protected async postXml(
    url: string,
    xml: string,
    headers: Record<string, string> = {},
  ): Promise<string> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'text/xml, application/soap+xml',
          'Content-Type': 'text/xml; charset=utf-8',
          ...headers,
        },
        body: xml,
        signal: AbortSignal.timeout(this.timeoutMs()),
      });
    } catch (error: unknown) {
      const name = error && typeof error === 'object' && 'name' in error
        ? String((error as { name?: unknown }).name)
        : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new BillerTimeoutError(`${this.billerCode} request timed out`, this.billerCode);
      }
      throw new BillerTransportError(
        `${this.billerCode} transport failed: ${error instanceof Error ? error.message : 'unknown error'}`,
        this.billerCode,
      );
    }

    const responseBody = await response.text();
    if (!response.ok) {
      throw new BillerHttpError(this.billerCode, response.status, responseBody);
    }
    if (!responseBody.trim()) {
      throw new BillerProtocolError(`${this.billerCode} returned an empty XML response`, this.billerCode);
    }
    return responseBody;
  }
  abstract queryPaymentStatus(paymentReference: string,): Promise<BillerPaymentStatus>;
}
