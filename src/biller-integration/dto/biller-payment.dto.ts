export interface BillerPaymentRequest {
  /** PayLink's unique payment reference. */
  paymentReference: string;
  /** The external_service_code from BILLER_SERVICE. */
  externalServiceCode: string;
  /** Amount in EGP as a decimal string, never a JavaScript number. */
  amountEgp: string;
  /** Values keyed by the stable field_key from SERVICE_INPUT_FIELD. */
  customerInputs: Record<string, string>;
  /** Required by asynchronous billers such as TopUpNet. */
  callbackUrl?: string;
}

export type BillerPaymentStatus = 'SUCCESS' | 'FAILED' | 'PENDING';

export interface BillerPaymentResult {
  status: BillerPaymentStatus;
  externalPaymentReference?: string;
  responseCode?: string;
  message?: string;
}

export interface TopUpNetCallbackPayload {
  paymentReference: string;
  externalPaymentReference?: string;
  eventId?: string;
  status: 'success' | 'failed';
}

export interface NormalizedBillerCallback {
  paymentReference: string;
  externalPaymentReference?: string;
  externalEventId?: string;
  status: 'SUCCESS' | 'FAILED';
}
