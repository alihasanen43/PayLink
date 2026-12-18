import { DataSource } from 'typeorm';
import { NotificationHandler } from '../src/notifications/notification.handler';
import { NotificationProvider } from '../src/notifications/notification.provider';

describe('notification retries', () => {
  const payload = {
    paymentId: 'p1', reference: 'r1', customerId: 'c1', status: 'Completed',
    phone: '01000000000', pushToken: 'device',
  };

  it('marks an unavailable SMS provider undelivered after three retries', async () => {
    const query = jest.fn(async (sql: string, args?: unknown[]) => {
      if (sql.includes('INSERT INTO notification (')) {
        return [{ notification_id: String(args?.[2]), status: 'PENDING' }];
      }
      return [];
    });
    const db = { query, transaction: async (fn: (manager: { query: typeof query }) => Promise<void>) => fn({ query }) };
    const provider = { send: jest.fn(async ({ channel }: { channel: string }) => {
      if (channel === 'SMS') throw new Error('Unavailable');
    }) };
    const handler = new NotificationHandler(db as unknown as DataSource, provider as unknown as NotificationProvider);
    await expect(handler.handle('event', payload, 1)).rejects.toThrow('Notification delivery failed');
    await expect(handler.handle('event', payload, 4)).rejects.toThrow('Notification delivery failed');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE notification SET status'),
      ['SMS', 'UNDELIVERED', 4]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE notification SET status'),
      ['PUSH', 'DELIVERED', 1]);
  });

  it('sends a failure notification for a payment that reached the final Refunded state', async () => {
    const sent: Array<{ message: string; channel: string }> = [];
    const query = jest.fn(async (sql: string, args?: unknown[]) => {
      if (sql.includes('INSERT INTO notification (')) {
        return [{ notification_id: String(args?.[2]), status: 'PENDING' }];
      }
      return [];
    });
    const db = { query, transaction: async (fn: (manager: { query: typeof query }) => Promise<void>) => fn({ query }) };
    const provider = { send: jest.fn(async (delivery: { message: string; channel: string }) => { sent.push(delivery); }) };
    const handler = new NotificationHandler(db as unknown as DataSource, provider as unknown as NotificationProvider);

    await handler.handle('refunded-event', { ...payload, status: 'Refunded' }, 1);

    expect(sent.length).toBeGreaterThan(0);
    expect(sent[0].message).toBe('Payment r1 failed.');
  });

  it('skips notifications already delivered on a replay', async () => {
    const db = { query: jest.fn(async () => [{ notification_id: 'id', status: 'DELIVERED' }]) };
    const provider = { send: jest.fn() };
    const handler = new NotificationHandler(db as unknown as DataSource, provider as unknown as NotificationProvider);
    await handler.handle('event', payload, 2);
    expect(provider.send).not.toHaveBeenCalled();
  });
});
