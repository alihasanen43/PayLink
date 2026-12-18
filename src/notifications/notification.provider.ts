import { Injectable } from '@nestjs/common';

export type Channel = 'SMS' | 'EMAIL' | 'PUSH';
export interface Delivery {
  channel: Channel;
  destination: string;
  message: string;
  idempotencyKey: string;
}

// Local provider for the project demonstration. Replace with provider adapters
// when an external delivery service is available.
@Injectable()
export class NotificationProvider {
  async send(delivery: Delivery): Promise<void> {
    if (!delivery.destination.trim()) throw new Error('Missing destination');
    if (process.env.NOTIFICATION_SIMULATE_FAILURE === delivery.channel) {
      throw new Error('Simulated provider unavailable');
    }
  }
}
