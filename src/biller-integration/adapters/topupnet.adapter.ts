import { Injectable } from '@nestjs/common';
import { BaseBillerClient } from '../clients/base-biller-client';
import { BillerOperationNotSupportedError, BillerProtocolError } from '../clients/biller-client.errors';
import { BillerCode } from '../dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerPaymentStatus } from '../clients/biller-client.interface';
import {
  BillerPaymentRequest,
  BillerPaymentResult,
  NormalizedBillerCallback,
  TopUpNetCallbackPayload,
} from '../dto/biller-payment.dto';

interface TopUpNetPaymentResponse {
  status?: string;
  reference?: string;
  code?: string;
  message?: string;
}

interface TopUpNetStatusResponse {
  status?: string;
  reference?: string;
  message?: string;
}

@Injectable()
export class TopUpNetAdapter extends BaseBillerClient {
  protected readonly billerCode = BillerCode.TOP_UP_NET;

  async inquire(_request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    void _request;
    throw new BillerOperationNotSupportedError(
      'TopUpNet does not provide a live inquiry in the project brief',
      this.billerCode,
    );
  }

  async pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    if (!request.callbackUrl) {
      throw new BillerProtocolError('TopUpNet payment requires callbackUrl', this.billerCode);
    }
    const payload = {
      reference: request.paymentReference,
      service_code: request.externalServiceCode,
      amount: request.amountEgp,
      customer_fields: request.customerInputs,
      callback_url: request.callbackUrl,
    };
    const response = await this.postJson<TopUpNetPaymentResponse>(
      this.endpoint('TOPUPNET_BASE_URL', 'TOPUPNET_PAYMENT_PATH', '/payments'),
      payload,
    );

    const status = response.status?.toLowerCase();
    if (status === 'accepted' || status === 'pending') {
      return {
        status: 'PENDING',
        externalPaymentReference: response.reference,
        responseCode: response.code,
        message: response.message,
      };
    }
    if (status === 'success' || status === 'completed') {
      return {
        status: 'SUCCESS',
        externalPaymentReference: response.reference,
        responseCode: response.code,
        message: response.message,
      };
    }
    if (status === 'failed' || status === 'rejected') {
      return {
        status: 'FAILED',
        externalPaymentReference: response.reference,
        responseCode: response.code,
        message: response.message,
      };
    }
    throw new BillerProtocolError(`Unrecognized TopUpNet status: ${response.status ?? 'missing'}`, this.billerCode);
  }

  async queryPaymentStatus(
  paymentReference: string,
): Promise<BillerPaymentStatus> {
  if (!paymentReference.trim()) {
    throw new BillerProtocolError(
      'TopUpNet status query requires a payment reference',
      this.billerCode,
    );
  }

  const baseUrl = this.endpoint(
    'TOPUPNET_BASE_URL',
    'TOPUPNET_STATUS_PATH',
    '/payments',
  ).replace(/\/+$/, '');

  const response = await this.queryStatusSafely(
    () => this.getJson<TopUpNetStatusResponse>(
      `${baseUrl}/${encodeURIComponent(paymentReference)}/status`,
    ),
  );

  return response
    ? this.normalizePaymentStatus(response.status)
    : 'UNAVAILABLE';
}
  normalizeCallback(payload: TopUpNetCallbackPayload): NormalizedBillerCallback {
    // Callback bodies come from an external HTTP request, so validate them at runtime.
    // TypeScript interfaces alone cannot guarantee that an incoming JSON body is valid.
    if (!payload || typeof payload !== 'object') {
      throw new BillerProtocolError('TopUpNet callback payload must be an object', this.billerCode);
    }

    const paymentReference = typeof payload.paymentReference === 'string'
      ? payload.paymentReference.trim()
      : '';
    const status = typeof payload.status === 'string'
      ? payload.status.toLowerCase()
      : '';

    if (!paymentReference || (status !== 'success' && status !== 'failed')) {
      throw new BillerProtocolError(
        'TopUpNet callback must contain a paymentReference and a status of success or failed',
        this.billerCode,
      );
    }

    return {
      paymentReference,
      externalPaymentReference: payload.externalPaymentReference,
      externalEventId: payload.eventId,
      status: status === 'success' ? 'SUCCESS' : 'FAILED',
    };
  }
}
