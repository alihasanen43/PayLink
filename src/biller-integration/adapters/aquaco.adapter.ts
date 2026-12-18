import { Injectable } from '@nestjs/common';
import { BaseBillerClient } from '../clients/base-biller-client';
import { BillerCode } from '../dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from '../dto/biller-payment.dto';
import { BillerProtocolError } from '../clients/biller-client.errors';
import { BillerPaymentStatus } from '../clients/biller-client.interface';

@Injectable()
export class AquaCoAdapter extends BaseBillerClient {
  protected readonly billerCode = BillerCode.AQUA_CO;

  async inquire(request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    const xml = this.createSoapEnvelope('InquiryRequest', request.requestReference, request.externalServiceCode, request.customerInputs);
    const responseXml = await this.postXml(
      this.endpoint('AQUACO_BASE_URL', 'AQUACO_INQUIRY_PATH', '/soap/inquiry'),
      xml,
      { SOAPAction: process.env.AQUACO_INQUIRY_SOAP_ACTION || 'Inquiry' },
    );

    const status = this.readTag(responseXml, 'Status');
    const amount = this.readTag(responseXml, 'BillAmount');
    return {
      status: this.normalizeStatus(status),
      billAmountEgp: amount,
      externalReference: this.readTag(responseXml, 'ExternalReference'),
      responseCode: this.readTag(responseXml, 'ErrorCode') || this.readTag(responseXml, 'ResponseCode'),
      message: this.readTag(responseXml, 'Message'),
    };
  }

  async pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    const fields = {
      ...request.customerInputs,
      PaymentReference: request.paymentReference,
      PaymentAmount: request.amountEgp,
    };
    const xml = this.createSoapEnvelope('PaymentRequest', request.paymentReference, request.externalServiceCode, fields);
    const responseXml = await this.postXml(
      this.endpoint('AQUACO_BASE_URL', 'AQUACO_PAYMENT_PATH', '/soap/payment'),
      xml,
      { SOAPAction: process.env.AQUACO_PAYMENT_SOAP_ACTION || 'Payment' },
    );

    return {
      status: this.normalizeStatus(this.readTag(responseXml, 'Status')),
      externalPaymentReference: this.readTag(responseXml, 'ExternalReference'),
      responseCode: this.readTag(responseXml, 'ErrorCode') || this.readTag(responseXml, 'ResponseCode'),
      message: this.readTag(responseXml, 'Message'),
    };
  }

  async queryPaymentStatus(
  paymentReference: string,
): Promise<BillerPaymentStatus> {
  if (!paymentReference.trim()) {
    throw new BillerProtocolError(
      'AquaCo status query requires a payment reference',
      this.billerCode,
    );
  }

  const xml = this.createSoapEnvelope(
    'PaymentStatusRequest',
    paymentReference,
    'PAYMENT_STATUS',
    { PaymentReference: paymentReference },
  );

  const responseXml = await this.queryStatusSafely(
    () => this.postXml(
      this.endpoint(
        'AQUACO_BASE_URL',
        'AQUACO_STATUS_PATH',
        '/soap/payment-status',
      ),
      xml,
      {
        SOAPAction:
          process.env.AQUACO_STATUS_SOAP_ACTION || 'PaymentStatus',
      },
    ),
  );

  return responseXml
    ? this.normalizePaymentStatus(this.readTag(responseXml, 'Status'))
    : 'UNAVAILABLE';
}
  private createSoapEnvelope(
    operation: string,
    reference: string,
    serviceCode: string,
    fields: Record<string, string>,
  ): string {
    const serializedFields = Object.entries(fields)
      .map(([key, value]) => `<Field><Name>${this.escapeXml(key)}</Name><Value>${this.escapeXml(value)}</Value></Field>`)
      .join('');
    return [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">',
      '<soap:Body>',
      `<${operation}>`,
      `<Reference>${this.escapeXml(reference)}</Reference>`,
      `<ServiceCode>${this.escapeXml(serviceCode)}</ServiceCode>`,
      `<Fields>${serializedFields}</Fields>`,
      `</${operation}>`,
      '</soap:Body>',
      '</soap:Envelope>',
    ].join('');
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  private readTag(xml: string, tag: string): string | undefined {
    const escapedTag = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = new RegExp(`<(?:(?:[\\w.-]+):)?${escapedTag}[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${escapedTag}>`, 'i').exec(xml);
    return match?.[1]?.replace(/<[^>]+>/g, '').trim()
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }

  private normalizeStatus(status?: string): 'SUCCESS' | 'FAILED' {
    const normalized = status?.toLowerCase();
    if (normalized === 'success' || normalized === 'paid' || normalized === 'approved') return 'SUCCESS';
    if (normalized === 'failed' || normalized === 'rejected' || normalized === 'error') return 'FAILED';
    throw new BillerProtocolError(`Unrecognized AquaCo status: ${status ?? 'missing'}`, this.billerCode);
  }
}
