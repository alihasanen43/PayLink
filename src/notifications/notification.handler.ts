import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PaymentEvent } from '../events/event-bus.service';
import { Channel, NotificationProvider } from './notification.provider';

@Injectable()
export class NotificationHandler {
  constructor(private readonly db: DataSource, private readonly provider: NotificationProvider) {}

  async handle(key: string, payload: Record<string, unknown>, attempt: number): Promise<void> {
    const event = payload as unknown as PaymentEvent;
    if (event.status !== 'Completed' && event.status !== 'Failed' && event.status !== 'Refunded') return;
    const message = event.status === 'Completed'
      ? `Payment ${event.reference} completed.`
      : `Payment ${event.reference} failed.`;
    const channels: [Channel, string][] = [
      ['SMS', event.phone ?? ''],
      ['PUSH', event.pushToken ?? ''],
      ...(event.email ? [['EMAIL', event.email] as [Channel, string]] : []),
    ];
    let failed = false;
    for (const [channel, destination] of channels) {
      const rows: { notification_id: string; status: string }[] = await this.db.query(
        `INSERT INTO notification (event_key, customer_id, channel, message)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (event_key, channel) DO UPDATE SET event_key = EXCLUDED.event_key
         RETURNING notification_id, status`,
        [key, event.customerId, channel, message],
      );
      const row = rows[0];
      if (row.status === 'DELIVERED' || row.status === 'UNDELIVERED') continue;
      try {
        await this.provider.send({ channel, destination, message, idempotencyKey: `${key}:${channel}` });
        await this.record(row.notification_id, attempt, true);
      } catch {
        await this.record(row.notification_id, attempt, false);
        failed = true;
      }
    }
    if (failed) throw new Error('Notification delivery failed');
  }

  private async record(id: string, attempt: number, delivered: boolean): Promise<void> {
    await this.db.transaction(async manager => {
      await manager.query(
        `INSERT INTO notification_attempt (notification_id, attempt_number, delivered)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [id, attempt, delivered],
      );
      await manager.query(
        `UPDATE notification SET status = $2, attempts = GREATEST(attempts, $3)
         WHERE notification_id = $1 AND status = 'PENDING'`,
        [id, delivered ? 'DELIVERED' : attempt >= 4 ? 'UNDELIVERED' : 'PENDING', attempt],
      );
    });
  }
}
