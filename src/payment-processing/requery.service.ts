import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { resolveBillerCode } from './biller-code.resolver';
import { PaymentRules } from './config/payment-rules.config';
import { PaymentRepository } from './payment.repository';
import { PaymentsService } from './payments.service';
import { BILLER_STATUS_PORT, BillerStatusPort, PAYMENT_RULES } from './ports';

export type CommandOutcome = 'RESOLVED' | 'STILL_UNKNOWN';

/** Command pattern: one scheduled re-query is an object that can be stored, run and logged. */
export interface PaymentCommand {
  execute(): Promise<CommandOutcome>;
}

interface DueAttempt {
  requeryAttemptId: string;
  paymentId: string;
  attemptNumber: number;
  billerName: string;
  paymentReference: string;
}

export class RequeryPaymentCommand implements PaymentCommand {
  constructor(
    private readonly attempt: DueAttempt,
    private readonly status: BillerStatusPort,
    private readonly payments: PaymentsService,
    private readonly repo: PaymentRepository,
    private readonly totalAttempts: number,
    private readonly logger: Logger,
  ) {}

  async execute(): Promise<CommandOutcome> {
    const code = resolveBillerCode(this.attempt.billerName);

    // Ask what happened to the ORIGINAL reference; never send the charge again (Q-19).
    const answer = code
      ? await this.status.queryStatus(code, this.attempt.paymentReference)
      : 'UNAVAILABLE';

    await this.repo.recordRequeryResult(this.attempt.requeryAttemptId, answer);

    if (answer === 'PAID') {
      await this.payments.applyBillerOutcome(this.attempt.paymentId, 'SUCCESS', 'requery');
      return 'RESOLVED';
    }

    if (answer === 'REFUSED') {
      await this.payments.applyBillerOutcome(
        this.attempt.paymentId,
        'FAILED',
        'requery',
        {
          reason: 'The biller reports it did not receive the payment',
        },
      );
      return 'RESOLVED';
    }

    if (this.attempt.attemptNumber >= this.totalAttempts) {
      this.logger.warn(
        `Payment ${this.attempt.paymentReference} is still Unknown after ${this.totalAttempts} re-queries; waiting for reconciliation`,
      );
    }

    return 'STILL_UNKNOWN';
  }
}

/**
 * Fallback implementation that always reports UNAVAILABLE.
 *
 * Retained for isolated tests or explicit fallback wiring. It is not the
 * active application binding: PaymentProcessingModule binds
 * BILLER_STATUS_PORT to BillerIntegrationService.
 */
@Injectable()
export class UnavailableBillerStatus implements BillerStatusPort {
  async queryStatus(): Promise<'UNAVAILABLE'> {
    return 'UNAVAILABLE';
  }
}

@Injectable()
export class RequeryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RequeryService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly repo: PaymentRepository,
    private readonly payments: PaymentsService,
    @Inject(BILLER_STATUS_PORT) private readonly status: BillerStatusPort,
    @Inject(PAYMENT_RULES) private readonly rules: PaymentRules,
  ) {}

  onModuleInit(): void {
    const interval = Number(process.env.PAYMENT_REQUERY_POLL_MS ?? 30_000);

    if (interval > 0) {
      this.timer = setInterval(() => {
        void this.tick();
      }, interval);

      this.timer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now = new Date()): Promise<void> {
    try {
      await this.expireStalePending(now);
      await this.runDue(now);
    } catch (error) {
      this.logger.error(
        `Re-query cycle failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Runs every re-query that is due (after 1, 5 and 15 minutes in Unknown). */
  async runDue(now = new Date()): Promise<{ checked: number; resolved: number }> {
    const due = await this.repo.findDueRequeries(now);
    let checked = 0;
    let resolved = 0;

    for (const attempt of due) {
      if (!(await this.repo.claimRequery(attempt.requeryAttemptId, now))) continue;

      checked += 1;

      const command = new RequeryPaymentCommand(
        attempt,
        this.status,
        this.payments,
        this.repo,
        this.rules.requeryDelaysMinutes.length,
        this.logger,
      );

      try {
        if ((await command.execute()) === 'RESOLVED') resolved += 1;
      } catch (error) {
        this.logger.error(
          `Re-query ${attempt.attemptNumber} for ${attempt.paymentReference} failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    return { checked, resolved };
  }

  /** Q-24: a TopUpNet payment whose callback never came becomes Unknown and enters the re-query schedule. */
  async expireStalePending(now = new Date()): Promise<number> {
    const before = new Date(now.getTime() - this.rules.callbackWindowMinutes * 60_000);
    const stale = await this.repo.findStalePending(before);

    for (const { paymentId } of stale) {
      await this.payments.markUnknown(paymentId, new Error('callback window expired'));
    }

    return stale.length;
  }
}