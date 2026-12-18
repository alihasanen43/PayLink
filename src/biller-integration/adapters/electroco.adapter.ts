import { Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import Decimal from 'decimal.js';
import { BaseBillerClient } from '../clients/base-biller-client';
import { BillerCode } from '../dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from '../dto/biller-payment.dto';
import { BillerConfigurationError, BillerProtocolError } from '../clients/biller-client.errors';
import { BillerPaymentStatus } from '../clients/biller-client.interface';

interface ElectroCoV2Response {
  status?: string;
  bill_amount_piasters?: string | number;
  external_reference?: string;
  response_code?: string;
  message?: string;
}

/** ElectroCo API v2 adapter. All v2-specific mapping and signing stays here. */
@Injectable()
export class ElectroCoAdapter extends BaseBillerClient {
  protected readonly billerCode = BillerCode.ELECTRO_CO;

  async inquire(request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    const payload = {
      api_version: 2,
      request_ref: request.requestReference,
      service_code: request.externalServiceCode,
      customer_fields: request.customerInputs,
    };
    const response = await this.postJson<ElectroCoV2Response>(
      this.endpoint('ELECTROCO_BASE_URL', 'ELECTROCO_INQUIRY_PATH', '/inquiry'),
      payload,
      this.signatureHeader(payload),
    );

    const status = this.normalizeStatus(response.status);
    return {
      status,
      billAmountEgp: response.bill_amount_piasters === undefined
        ? undefined
        : new Decimal(response.bill_amount_piasters).div(100).toFixed(2),
      externalReference: response.external_reference,
      responseCode: response.response_code,
      message: response.message,
    };
  }

  async pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    const payload = {
      api_version: 2,
      payment_ref: request.paymentReference,
      service_code: request.externalServiceCode,
      amount_piasters: this.toPiasters(request.amountEgp),
      customer_fields: request.customerInputs,
    };
    const response = await this.postJson<ElectroCoV2Response>(
      this.endpoint('ELECTROCO_BASE_URL', 'ELECTROCO_PAYMENT_PATH', '/payments'),
      payload,
      this.signatureHeader(payload),
    );

    return {
      status: this.normalizeStatus(response.status),
      externalPaymentReference: response.external_reference,
      responseCode: response.response_code,
      message: response.message,
    };
  }

  async queryPaymentStatus(
  paymentReference: string,
): Promise<BillerPaymentStatus> {
  if (!paymentReference.trim()) {
    throw new BillerProtocolError(
      'ElectroCo status query requires a payment reference',
      this.billerCode,
    );
  }

  const payload = {
    api_version: 2,
    payment_ref: paymentReference,
  };

  const response = await this.queryStatusSafely(
    () => this.postJson<ElectroCoV2Response>(
      this.endpoint(
        'ELECTROCO_BASE_URL',
        'ELECTROCO_STATUS_PATH',
        '/api/v2/payments/status',
      ),
      payload,
      this.signatureHeader(payload),
    ),
  );

  return response
    ? this.normalizePaymentStatus(response.status)
    : 'UNAVAILABLE';
}
  private toPiasters(amountEgp: string): string {
    let amount: Decimal;
    try {
      amount = new Decimal(amountEgp);
    } catch {
      throw new BillerProtocolError('Invalid EGP amount supplied to ElectroCo', this.billerCode);
    }
    if (!amount.isFinite() || amount.isNegative()) {
      throw new BillerProtocolError('ElectroCo amount must be a non-negative decimal', this.billerCode);
    }
    const piasters = amount.mul(100);
    if (!piasters.isInteger()) {
      throw new BillerProtocolError('EGP amount has more than two decimal places', this.billerCode);
    }
    return piasters.toFixed(0);
  }

  private signatureHeader(payload: unknown): Record<string, string> {
    const secret = process.env.ELECTROCO_API_SECRET;
    if (!secret) {
      throw new BillerConfigurationError('Missing ELECTROCO_API_SECRET', this.billerCode);
    }
    const signature = createHmac('sha256', secret)
      .update(JSON.stringify(payload))
      .digest('hex');
    return { 'X-Signature': signature };
  }

  private normalizeStatus(status?: string): 'SUCCESS' | 'FAILED' {
    const normalized = status?.toLowerCase();
    if (normalized === 'success' || normalized === 'paid' || normalized === 'completed') {
      return 'SUCCESS';
    }
    if (normalized === 'failed' || normalized === 'rejected' || normalized === 'error') {
      return 'FAILED';
    }
    throw new BillerProtocolError(`Unrecognized ElectroCo status: ${status ?? 'missing'}`, this.billerCode);
  }
}
