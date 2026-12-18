import { Injectable } from '@nestjs/common';
import { ElectroCoAdapter } from '../adapters/electroco.adapter';
import { BillerInquiryRequest, BillerInquiryResult } from '../dto/biller-inquiry.dto';
import { BillerCode } from '../dto/biller-code.enum';
import { BillerPaymentRequest, BillerPaymentResult } from '../dto/biller-payment.dto';
import { BillerProviderService } from './biller-provider.service.interface';
import { BillerPaymentStatus } from '../clients/biller-client.interface';
@Injectable()
export class ElectroCoService implements BillerProviderService {
  readonly billerCode = BillerCode.ELECTRO_CO;

  constructor(private readonly adapter: ElectroCoAdapter) {}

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
}
