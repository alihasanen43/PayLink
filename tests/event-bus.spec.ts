import { DataSource } from 'typeorm';
import { EventBus, PaymentEvent } from '../src/events/event-bus.service';

describe('event bus', () => {
  const payment: PaymentEvent = {
    paymentId: 'p1', reference: 'r1', billerCode: 'ELECTROCO', amount: '125.50',
    settlementDate: '2026-12-18', status: 'Completed', customerId: 'c1', version: 1,
  };
  it('writes an outbox event and independent subscriber jobs in one transaction', async () => {
    const query = jest.fn(async () => []);
    const transaction = jest.fn(async (fn: (m: { query: typeof query }) => Promise<void>) => fn({ query }));
    const bus = new EventBus({ transaction } as unknown as DataSource);
    await bus.publishPayment(payment);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledTimes(3);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO event_job'),
      ['payment.updated', 'payment:p1:1', 'notifications.payment']);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO event_job'),
      ['payment.updated', 'payment:p1:1', 'reconciliation.payment']);
  });
});
