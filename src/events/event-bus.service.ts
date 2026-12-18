import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

export type PaymentStatus = 'Completed' | 'Failed' | 'Unknown' | 'Rejected' | 'Refunded';
export interface PaymentEvent {
  paymentId: string;
  reference: string;
  billerCode: string;
  amount: string;
  settlementDate: string;
  status: PaymentStatus;
  customerId: string;
  phone?: string;
  email?: string;
  pushToken?: string;
  version: number;
}

export type EventTopic = 'payment.updated' | 'settlement.received' | 'reconciliation.result';
const subscribers: Record<EventTopic, string[]> = {
  'payment.updated': ['reconciliation.payment', 'notifications.payment'],
  'settlement.received': ['reconciliation.run'],
  'reconciliation.result': [],
};

@Injectable()
export class EventBus {
  constructor(private readonly db: DataSource) {}

  async publishPayment(event: PaymentEvent, manager?: EntityManager): Promise<void> {
    await this.publish('payment.updated', `payment:${event.paymentId}:${event.version}`, event, manager);
  }

  async reconciliationResults(manager?: EntityManager): Promise<{ event_key: string; payload: object }[]> {
    return (manager ?? this.db.manager).query(
      `SELECT o.event_key, o.payload FROM event_outbox o
       WHERE o.topic = 'reconciliation.result' AND NOT EXISTS (
         SELECT 1 FROM event_receipt r WHERE r.topic = o.topic
           AND r.event_key = o.event_key AND r.consumer = 'payment-processing'
       ) ORDER BY o.created_at, o.event_key`,
    );
  }

  async acknowledgeReconciliationResult(key: string, manager: EntityManager): Promise<void> {
    await manager.query(
      `INSERT INTO event_receipt (topic, event_key, consumer)
       VALUES ('reconciliation.result', $1, 'payment-processing') ON CONFLICT DO NOTHING`, [key],
    );
  }

  // Pass the owning transaction's manager to commit the event with its data.
  async publish(topic: EventTopic, key: string, payload: object, manager?: EntityManager): Promise<void> {
    const write = async (executor: EntityManager): Promise<void> => {
      await executor.query(
        `INSERT INTO event_outbox (topic, event_key, payload)
         VALUES ($1, $2, $3::jsonb) ON CONFLICT DO NOTHING`,
        [topic, key, JSON.stringify(payload)],
      );
      for (const handler of subscribers[topic]) {
        await executor.query(
          `INSERT INTO event_job (event_key, handler, payload)
           SELECT event_key, $3, payload FROM event_outbox WHERE topic = $1 AND event_key = $2
           ON CONFLICT (event_key, handler) DO NOTHING`,
          [topic, key, handler],
        );
      }
    };
    if (manager) await write(manager);
    else await this.db.transaction(write);
  }
}
