import { AquaCoAdapter } from '../src/biller-integration/adapters/aquaco.adapter';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from '../src/biller-integration/dto/biller-inquiry.dto';
import { BillerPaymentRequest, BillerPaymentResult } from '../src/biller-integration/dto/biller-payment.dto';
import { AquaCoService } from '../src/biller-integration/services/aquaco.service';

describe('AquaCoService', () => {
  let adapter: jest.Mocked<Pick<AquaCoAdapter, 'inquire' | 'pay'>>;
  let service: AquaCoService;

  beforeEach(() => {
    adapter = {
      inquire: jest.fn(),
      pay: jest.fn(),
    };
    service = new AquaCoService(adapter as unknown as AquaCoAdapter);
  });

  it('identifies itself as the AquaCo provider', () => {
    expect(service.billerCode).toBe(BillerCode.AQUA_CO);
  });

  it('delegates inquiry to the AquaCo adapter and returns its result', async () => {
    const request = {} as BillerInquiryRequest;
    const result = {} as BillerInquiryResult;
    adapter.inquire.mockResolvedValue(result);

    await expect(service.inquire(request)).resolves.toBe(result);
    expect(adapter.inquire).toHaveBeenCalledWith(request);
    expect(adapter.inquire).toHaveBeenCalledTimes(1);
  });

  it('delegates payment to the AquaCo adapter and returns its result', async () => {
    const request = {} as BillerPaymentRequest;
    const result = {} as BillerPaymentResult;
    adapter.pay.mockResolvedValue(result);

    await expect(service.pay(request)).resolves.toBe(result);
    expect(adapter.pay).toHaveBeenCalledWith(request);
    expect(adapter.pay).toHaveBeenCalledTimes(1);
  });

  it('propagates adapter inquiry errors without replacing them', async () => {
    const error = new Error('AquaCo inquiry failed');
    adapter.inquire.mockRejectedValue(error);

    await expect(service.inquire({} as BillerInquiryRequest)).rejects.toBe(error);
  });

  it('propagates adapter payment errors without replacing them', async () => {
    const error = new Error('AquaCo payment rejected');
    adapter.pay.mockRejectedValue(error);

    await expect(service.pay({} as BillerPaymentRequest)).rejects.toBe(error);
  });
});
