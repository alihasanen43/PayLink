import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from '../dto/biller-payment.dto';

export type BillerPaymentStatus =
  | 'PAID'
  | 'REFUSED'
  | 'PENDING'
  | 'UNAVAILABLE';

/**
 * Common application-facing contract implemented by every biller client.
 * TypeScript interfaces are implemented, not extended by concrete classes.
 */
export interface BillerClient {
  inquire(request: BillerInquiryRequest): Promise<BillerInquiryResult>;
  pay(request: BillerPaymentRequest): Promise<BillerPaymentResult>;

  queryPaymentStatus(paymentReference: string,): Promise<BillerPaymentStatus>;
}
