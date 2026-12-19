import { Injectable } from '@nestjs/common';
import { TopUpNetAdapter } from '../adapters/topupnet.adapter';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerCode } from '../dto/biller-code.enum';
import {
  BillerPaymentRequest,
  BillerPaymentResult,
  NormalizedBillerCallback,
  TopUpNetCallbackPayload,
} from '../dto/biller-payment.dto';
import { BillerProviderService } from './biller-provider.service.interface';
import { BillerPaymentStatus } from '../clients/biller-client.interface';

@Injectable()
export class TopUpNetService implements BillerProviderService {
  readonly billerCode = BillerCode.TOP_UP_NET;

  constructor(private readonly adapter: TopUpNetAdapter) {}

  inquire(request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    return this.adapter.inquire(request);
  }

  pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    return this.adapter.pay(request);
  }
  queryPaymentStatus(
  paymentReference: string,
): Promise<BillerPaymentStatus> {
  return this.adapter.queryPaymentStatus(paymentReference);
}

  normalizeCallback(payload: TopUpNetCallbackPayload): NormalizedBillerCallback {
    return this.adapter.normalizeCallback(payload);
  }
}
