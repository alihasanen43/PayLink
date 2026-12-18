import { DataSource } from 'typeorm';
import { EventWorker } from '../src/events/event-worker.service';
import { NotificationHandler } from '../src/notifications/notification.handler';
import { ReconciliationHandler } from '../src/reconciliation/reconciliation.handler';

describe('event worker', () => {
  it('reschedules a failed notification job', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{ job_id: 'j1', event_key: 'e1', handler: 'notifications.payment',
        payload: {}, attempts: 1 }])
      .mockResolvedValueOnce([]);
    const notifications = { handle: jest.fn().mockRejectedValue(new Error('Unavailable')) };
    const worker = new EventWorker(
      { query } as unknown as DataSource,
      notifications as unknown as NotificationHandler,
      {} as ReconciliationHandler,
    );
    expect(await worker.tick()).toBe(true);
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('attempts >= 4'), ['j1', 1, 'Unavailable']);
  });
});
