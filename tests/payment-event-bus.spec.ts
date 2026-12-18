import { Logger } from '@nestjs/common';
import { PaymentEventBus, PaymentNotification } from '../src/payment-processing/payment-event-bus';

const event: PaymentNotification = {
  type: 'PAYMENT_COMPLETED',
  paymentId: 'payment-1',
  paymentReference: 'PL-1',
  customerUserId: 'customer-1',
  billAmount: '100.00',
  totalAmount: '102.50',
};

describe('PaymentEventBus', () => {
  afterEach(() => jest.restoreAllMocks());

  it('delivers an event to every current subscriber', () => {
    const bus = new PaymentEventBus();
    const first = jest.fn();
    const second = jest.fn();
    bus.subscribe(first);
    bus.subscribe(second);

    bus.publish(event);

    expect(first).toHaveBeenCalledWith(event);
    expect(second).toHaveBeenCalledWith(event);
  });

  it('stops delivering to a subscriber after its unsubscribe function is called', () => {
    const bus = new PaymentEventBus();
    const subscriber = jest.fn();
    const unsubscribe = bus.subscribe(subscriber);

    unsubscribe();
    unsubscribe();
    bus.publish(event);

    expect(subscriber).not.toHaveBeenCalled();
  });

  it('isolates a synchronous subscriber exception from other subscribers', () => {
    const bus = new PaymentEventBus();
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const healthy = jest.fn();
    bus.subscribe(() => { throw new Error('subscriber crashed'); });
    bus.subscribe(healthy);

    expect(() => bus.publish(event)).not.toThrow();
    expect(healthy).toHaveBeenCalledWith(event);
    expect(logger).toHaveBeenCalledWith(expect.stringContaining('subscriber crashed'));
  });

  it('logs asynchronous subscriber rejections without throwing to the publisher', async () => {
    const bus = new PaymentEventBus();
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    bus.subscribe(async () => { throw new Error('async subscriber crashed'); });

    expect(() => bus.publish(event)).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
    expect(logger).toHaveBeenCalledWith(expect.stringContaining('async subscriber crashed'));
  });
});
