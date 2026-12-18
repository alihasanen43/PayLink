import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventBus } from '../events/event-bus.service';
import { PaymentsService } from './payments.service';

type ReconciliationOutcome = 'RECEIVED' | 'NOT_RECEIVED';

interface ReconciliationResultPayload {
  paymentId: string;
  reference: string;
  outcome: ReconciliationOutcome;
  runKey?: string;
}

/**
 * Applies settlement-confirmed outcomes to Unknown payments through PaymentsService.
 * A result is acknowledged only after the payment operation commits. Replaying a result
 * after a crash is safe because PaymentsService serializes and guards final transitions.
 */
@Injectable()
export class ReconciliationResultConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReconciliationResultConsumer.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly events: EventBus,
    private readonly payments: PaymentsService,
  ) {}

  onModuleInit(): void {
    const rawInterval = Number(process.env.PAYMENT_RECONCILIATION_POLL_MS ?? 30_000);
    if (Number.isInteger(rawInterval) && rawInterval > 0) {
      this.timer = setInterval(() => void this.tick(), rawInterval);
      this.timer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<number> {
    if (this.busy) return 0;
    this.busy = true;
    let applied = 0;
    try {
      const results = await this.events.reconciliationResults();
      for (const result of results) {
        const payload = result.payload as Partial<ReconciliationResultPayload>;
        if (!payload.paymentId || (payload.outcome !== 'RECEIVED' && payload.outcome !== 'NOT_RECEIVED')) {
          this.logger.error(`Ignoring malformed reconciliation result ${result.event_key}`);
          continue;
        }

        try {
          await this.payments.applyBillerOutcome(
            payload.paymentId,
            payload.outcome === 'RECEIVED' ? 'SUCCESS' : 'FAILED',
            'reconciliation',
            payload.outcome === 'NOT_RECEIVED'
              ? { reason: 'Settlement confirms that the biller did not receive the payment' }
              : {},
          );
          await this.dataSource.transaction((manager) =>
            this.events.acknowledgeReconciliationResult(result.event_key, manager),
          );
          applied += 1;
        } catch (error) {
          this.logger.error(
            `Could not apply reconciliation result ${result.event_key}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      return applied;
    } catch (error) {
      this.logger.error(
        `Reconciliation result polling failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return applied;
    } finally {
      this.busy = false;
    }
  }
}
