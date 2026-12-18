import { TopUpNetAdapter } from '../src/biller-integration/adapters/topupnet.adapter';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';
import { BillerInquiryRequest, BillerInquiryResult } from '../src/biller-integration/dto/biller-inquiry.dto';
import {
  BillerPaymentRequest,
  BillerPaymentResult,
  NormalizedBillerCallback,
  TopUpNetCallbackPayload,
} from '../src/biller-integration/dto/biller-payment.dto';
import { TopUpNetService } from '../src/biller-integration/services/topupnet.service';

describe('TopUpNetService', () => {
  let adapter: jest.Mocked<Pick<TopUpNetAdapter, 'inquire' | 'pay' | 'normalizeCallback'>>;
  let service: TopUpNetService;

  beforeEach(() => {
    adapter = {
      inquire: jest.fn(),
      pay: jest.fn(),
      normalizeCallback: jest.fn(),
    };
    service = new TopUpNetService(adapter as unknown as TopUpNetAdapter);
  });

  it('identifies itself as the TopUpNet provider', () => {
    expect(service.billerCode).toBe(BillerCode.TOP_UP_NET);
  });

  it('delegates inquiry to the TopUpNet adapter and returns its result', async () => {
    const request = {} as BillerInquiryRequest;
    const result = {} as BillerInquiryResult;
    adapter.inquire.mockResolvedValue(result);

    await expect(service.inquire(request)).resolves.toBe(result);
    expect(adapter.inquire).toHaveBeenCalledWith(request);
    expect(adapter.inquire).toHaveBeenCalledTimes(1);
  });

  it('delegates payment to the TopUpNet adapter and returns its result', async () => {
    const request = {} as BillerPaymentRequest;
    const result = {} as BillerPaymentResult;
    adapter.pay.mockResolvedValue(result);

    await expect(service.pay(request)).resolves.toBe(result);
    expect(adapter.pay).toHaveBeenCalledWith(request);
    expect(adapter.pay).toHaveBeenCalledTimes(1);
  });

  it('delegates callback normalization and returns the normalized callback', () => {
    const payload = {} as TopUpNetCallbackPayload;
    const normalized = {} as NormalizedBillerCallback;
    adapter.normalizeCallback.mockReturnValue(normalized);

    expect(service.normalizeCallback(payload)).toBe(normalized);
    expect(adapter.normalizeCallback).toHaveBeenCalledWith(payload);
    expect(adapter.normalizeCallback).toHaveBeenCalledTimes(1);
  });

  it('propagates adapter inquiry errors without replacing them', async () => {
    const error = new Error('TopUpNet inquiry failed');
    adapter.inquire.mockRejectedValue(error);

    await expect(service.inquire({} as BillerInquiryRequest)).rejects.toBe(error);
  });

  it('propagates adapter payment errors without replacing them', async () => {
    const error = new Error('TopUpNet payment failed');
    adapter.pay.mockRejectedValue(error);

    await expect(service.pay({} as BillerPaymentRequest)).rejects.toBe(error);
  });
});
