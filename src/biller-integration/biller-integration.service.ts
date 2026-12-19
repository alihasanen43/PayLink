import { Injectable } from '@nestjs/common';
import { BillerAdapterFactory } from './biller-adapter.factory';
import { BillerCode } from './dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from './dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from './dto/biller-payment.dto';
import { BillerPaymentStatus } from './clients/biller-client.interface';

/** Common entry point for Payment Processing and other internal callers. */
@Injectable()
export class BillerIntegrationService {
  constructor(private readonly adapterFactory: BillerAdapterFactory) {}

  inquire(billerCode: BillerCode, request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    return this.adapterFactory.getService(billerCode).inquire(request);
  }

  pay(billerCode: BillerCode, request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    return this.adapterFactory.getService(billerCode).pay(request);
  }
  queryStatus(
  billerCode: BillerCode,
  paymentReference: string,
): Promise<BillerPaymentStatus> {
  return this.adapterFactory
    .getService(billerCode)
    .queryPaymentStatus(paymentReference);
}
}
