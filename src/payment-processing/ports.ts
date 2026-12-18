import { BillerCode } from '../biller-integration/dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from '../biller-integration/dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from '../biller-integration/dto/biller-payment.dto';
import type {
  BillerPaymentStatus,
} from '../biller-integration/clients/biller-client.interface';
export const BILLER_GATEWAY = 'PAYMENT_BILLER_GATEWAY';
export const BILLER_STATUS_PORT = 'PAYMENT_BILLER_STATUS_PORT';
export const PAYMENT_RULES = 'PAYMENT_RULES';

/** What Payment Processing needs from Biller Integration to send a payment. */
export interface BillerGateway {
  pay(code: BillerCode, request: BillerPaymentRequest): Promise<BillerPaymentResult>;
  inquire(code: BillerCode, request: BillerInquiryRequest): Promise<BillerInquiryResult>;
}

export type BillerStatus = BillerPaymentStatus;

/**
 * Status query for a payment already sent (Q-19: a re-query asks the biller
 * what happened to the original payment reference; it never re-sends the charge).
 * The current biller adapters have no status endpoint yet, so the default
 * implementation reports UNAVAILABLE and the payment waits for reconciliation.
 */
export interface BillerStatusPort {
  queryStatus(code: BillerCode, paymentReference: string): Promise<BillerStatus>;
}
