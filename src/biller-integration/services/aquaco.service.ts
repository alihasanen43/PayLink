import { Injectable } from '@nestjs/common';
import { AquaCoAdapter } from '../adapters/aquaco.adapter';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerCode } from '../dto/biller-code.enum';
import { BillerPaymentRequest, BillerPaymentResult } from '../dto/biller-payment.dto';
import { BillerProviderService } from './biller-provider.service.interface';
import { BillerPaymentStatus } from '../clients/biller-client.interface';

@Injectable()
export class AquaCoService implements BillerProviderService {
  readonly billerCode = BillerCode.AQUA_CO;

  constructor(private readonly adapter: AquaCoAdapter) {}

  inquire(request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    return this.adapter.inquire(request);
  }

  pay(request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    // AquaCo's SOAP error codes and rejection are normalized by its adapter.
    return this.adapter.pay(request);
  }
  queryPaymentStatus(
  paymentReference: string,
): Promise<BillerPaymentStatus> {
  return this.adapter.queryPaymentStatus(paymentReference);
}
}
