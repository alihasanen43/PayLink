import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventWorker } from '../src/events/event-worker.service';
import { NotificationHandler } from '../src/notifications/notification.handler';
import { ReconciliationHandler } from '../src/reconciliation/reconciliation.handler';

describe('EventWorker', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const makeWorker = (query: jest.Mock, notificationHandle = jest.fn(), reconciliationHandle = jest.fn()) => {
    const notifications = { handle: notificationHandle };
    const reconciliation = { handle: reconciliationHandle };
    const worker = new EventWorker(
      { query } as unknown as DataSource,
      notifications as unknown as NotificationHandler,
      reconciliation as unknown as ReconciliationHandler,
    );
    return { worker, notificationHandle, reconciliationHandle };
  };

  it('returns false when PostgreSQL has no ready job', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const { worker, notificationHandle, reconciliationHandle } = makeWorker(query);

    await expect(worker.tick()).resolves.toBe(false);
    expect(notificationHandle).not.toHaveBeenCalled();
    expect(reconciliationHandle).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('processes the normal flat PostgreSQL RETURNING rows', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{
        job_id: 'j1', event_key: 'e1', handler: 'notifications.payment',
        payload: {}, attempts: 1,
      }])
      .mockResolvedValueOnce([]);
    const { worker, notificationHandle } = makeWorker(query);

    await expect(worker.tick()).resolves.toBe(true);
    expect(notificationHandle).toHaveBeenCalledWith('e1', {}, 1);
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining("SET status = 'done'"),
      ['j1', 1],
    );
  });

  it('returns false for an empty nested rows result', async () => {
    const query = jest.fn().mockResolvedValueOnce([[], { rowCount: 0 }]);
    const { worker, notificationHandle, reconciliationHandle } = makeWorker(query);

    await expect(worker.tick()).resolves.toBe(false);
    expect(notificationHandle).not.toHaveBeenCalled();
    expect(reconciliationHandle).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('accepts a nested rows result without treating the outer array as a job', async () => {
    const row = {
      job_id: 'j2', event_key: 'e2', handler: 'reconciliation.payment',
      payload: {}, attempts: 2,
    };
    const query = jest.fn()
      .mockResolvedValueOnce([[row], { rowCount: 1 }])
      .mockResolvedValueOnce([]);
    const { worker, reconciliationHandle } = makeWorker(query);

    await expect(worker.tick()).resolves.toBe(true);
    expect(reconciliationHandle).toHaveBeenCalledWith('reconciliation.payment', 'e2', {});
  });

  it('reschedules a failed handler and records its actual error', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{
        job_id: 'j3', event_key: 'e3', handler: 'notifications.payment',
        payload: {}, attempts: 1,
      }])
      .mockResolvedValueOnce([]);
    const notificationHandle = jest.fn().mockRejectedValue(new Error('Unavailable'));
    const { worker } = makeWorker(query, notificationHandle);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(worker.tick()).resolves.toBe(true);
    expect(warn).toHaveBeenCalledWith('Job j3 failed on attempt 1: Unavailable');
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('attempts >= 4'),
      ['j3', 1, 'Unavailable'],
    );
  });

  it('does not send unknown handlers to reconciliation', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{
        job_id: 'j4', event_key: 'e4', handler: 'unknown.handler',
        payload: {}, attempts: 1,
      }])
      .mockResolvedValueOnce([]);
    const { worker, reconciliationHandle } = makeWorker(query);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(worker.tick()).resolves.toBe(true);
    expect(warn).toHaveBeenCalledWith('Job j4 failed on attempt 1: Unknown event handler: unknown.handler');
    expect(reconciliationHandle).not.toHaveBeenCalled();
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('attempts >= 4'),
      ['j4', 1, 'Unknown event handler: unknown.handler'],
    );
  });
});
