import { Injectable, Logger } from '@nestjs/common';

export type PaymentNotificationType =
  | 'PAYMENT_COMPLETED'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_REJECTED'
  | 'PAYMENT_UNKNOWN';

export interface PaymentNotification {
  type: PaymentNotificationType;
  paymentId: string;
  paymentReference: string;
  customerUserId: string;
  billAmount: string;
  totalAmount: string;
  reason?: string;
}

export type PaymentSubscriber = (event: PaymentNotification) => void | Promise<void>;

/**
 * Observer: Payment Processing publishes what happened; subscribers (for example
 * Notifications) react. A failing subscriber is logged and never changes the
 * payment result (hard case 5).
 */
@Injectable()
export class PaymentEventBus {
  private readonly logger = new Logger(PaymentEventBus.name);
  private readonly subscribers: PaymentSubscriber[] = [];

  subscribe(subscriber: PaymentSubscriber): () => void {
    this.subscribers.push(subscriber);
    return () => {
      const index = this.subscribers.indexOf(subscriber);
      if (index >= 0) this.subscribers.splice(index, 1);
    };
  }

  publish(event: PaymentNotification): void {
    for (const subscriber of [...this.subscribers]) {
      try {
        const result = subscriber(event);
        if (result && typeof result.catch === 'function') {
          result.catch((error: unknown) => this.logFailure(event, error));
        }
      } catch (error) {
        this.logFailure(event, error);
      }
    }
  }

  private logFailure(event: PaymentNotification, error: unknown): void {
    this.logger.error(
      `Subscriber failed for ${event.type} ${event.paymentReference}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
