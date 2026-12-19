import { createHash } from 'crypto';
import { BadRequestException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { BillerProtocolError } from '../biller-integration/clients/biller-client.errors';
import { TopUpNetCallbackPayload } from '../biller-integration/dto/biller-payment.dto';
import { TopUpNetService } from '../biller-integration/services/topupnet.service';
import { PaymentState } from './domain/payment-state';
import { PaymentRepository } from './payment.repository';
import { PaymentsService } from './payments.service';

export type CallbackResult =
  | 'APPLIED'
  | 'DUPLICATE_IGNORED'
  | 'UNKNOWN_REFERENCE'
  | 'CONFLICT_FLAGGED'
  | 'IGNORED_INVALID_STATE';

export const CALLBACK_ENV = 'PAYMENT_CALLBACK_ENV';

/**
 * Receives TopUpNet's asynchronous result (FR-14). Every callback is recorded with a
 * fingerprint under a unique index, so a repeated delivery is detected even when two
 * copies arrive at the same moment (hard case 6).
 */
@Injectable()
export class BillerCallbackService {
  private readonly logger = new Logger(BillerCallbackService.name);

  constructor(
    private readonly repo: PaymentRepository,
    private readonly payments: PaymentsService,
    private readonly topUpNet: TopUpNetService,
    @Inject(CALLBACK_ENV) private readonly env: Record<string, string | undefined> = process.env,
  ) {}

  async handleTopUpNet(payload: TopUpNetCallbackPayload, token?: string): Promise<{ result: CallbackResult }> {
    // Q-22: shared-secret authentication, enabled whenever TOPUPNET_CALLBACK_SECRET is configured.
    const secret = this.env.TOPUPNET_CALLBACK_SECRET;
    if (secret && token !== secret) {
      throw new UnauthorizedException('Invalid callback token');
    }

    let callback;
    try {
      callback = this.topUpNet.normalizeCallback(payload);
    } catch (error) {
      if (error instanceof BillerProtocolError) throw new BadRequestException(error.message);
      throw error;
    }

    const now = new Date();
    const payment = await this.repo.getPaymentByReference(callback.paymentReference);
    const fingerprint = createHash('sha256')
      .update(`TOP_UP_NET|${callback.paymentReference}|${callback.externalEventId ?? callback.status}`)
      .digest('hex');
    const callbackId = await this.repo.insertCallback({
      billerId: payment ? await this.repo.getBillerIdForPayment(payment.paymentId) : null,
      paymentId: payment?.paymentId ?? null,
      externalReference: callback.externalPaymentReference ?? null,
      externalEventId: callback.externalEventId ?? null,
      fingerprint,
      eventType: callback.status,
      payloadHash: createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
      payload: JSON.stringify(payload),
      now,
    });

    if (!callbackId) {
      this.logger.warn(`Duplicate TopUpNet callback ignored for ${callback.paymentReference} (${callback.externalEventId ?? callback.status})`);
      return { result: 'DUPLICATE_IGNORED' };
    }
    if (!payment) {
      this.logger.warn(`TopUpNet callback for unknown reference ${callback.paymentReference}; no money moved`);
      await this.repo.finishCallback(callbackId, 'UNKNOWN_REFERENCE', now);
      return { result: 'UNKNOWN_REFERENCE' };
    }

    let result: CallbackResult;
    if (payment.state === PaymentState.SENT_TO_BILLER || payment.state === PaymentState.UNKNOWN) {
      try {
        await this.payments.applyBillerOutcome(payment.paymentId, callback.status, 'topupnet-callback', {
          reason: 'TopUpNet reported the top-up failed',
          externalReference: callback.externalPaymentReference,
        });
      } catch (error) {
        // Forget the callback so the biller's redelivery is processed instead of ignored.
        await this.repo.deleteCallback(callbackId);
        throw error;
      }
      result = 'APPLIED';
    } else if (this.sameOutcome(payment.state, callback.status)) {
      this.logger.warn(`Duplicate result for ${payment.paymentReference} already applied through another path`);
      result = 'DUPLICATE_IGNORED';
    } else if (payment.state === PaymentState.COMPLETED || payment.state === PaymentState.FAILED || payment.state === PaymentState.REFUNDED) {
      this.logger.error(
        `Contradictory TopUpNet callback (${callback.status}) for ${payment.paymentReference} in state ${payment.state}; flagged for support`,
      );
      result = 'CONFLICT_FLAGGED';
    } else {
      this.logger.warn(`TopUpNet callback for ${payment.paymentReference} ignored in state ${payment.state}`);
      result = 'IGNORED_INVALID_STATE';
    }
    await this.repo.finishCallback(callbackId, result, new Date());
    return { result };
  }

  private sameOutcome(state: PaymentState, status: 'SUCCESS' | 'FAILED'): boolean {
    return (
      (status === 'SUCCESS' && state === PaymentState.COMPLETED) ||
      (status === 'FAILED' && (state === PaymentState.FAILED || state === PaymentState.REFUNDED))
    );
  }
}
