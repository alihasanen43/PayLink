import {
  BillerConfigurationError,
  BillerHttpError,
  BillerProtocolError,
  BillerTimeoutError,
  BillerTransportError,
} from './biller-client.errors';
import { BillerCode } from '../dto/biller-code.enum';
import { BillerClient } from './biller-client.interface';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from '../dto/biller-payment.dto';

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
}
