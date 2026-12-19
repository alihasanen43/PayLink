import { createHash } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { EventBus, PaymentStatus as OutboxPaymentStatus } from '../events/event-bus.service';
import {
  BillerConfigurationError,
  BillerOperationNotSupportedError,
  BillerTimeoutError,
} from '../biller-integration/clients/biller-client.errors';
import { BillerCode } from '../biller-integration/dto/biller-code.enum';
import { BillerPaymentResult } from '../biller-integration/dto/biller-payment.dto';
import { FeeCalculatorService } from '../fees/fee-calculator.service';
import { InsufficientFundsException } from '../wallet/exceptions/insufficient-funds.exception';
import { WalletService } from '../wallet/wallet.service';
import { resolveBillerCode } from './biller-code.resolver';
import { PaymentRules } from './config/payment-rules.config';
import { PaymentEvent, PaymentState } from './domain/payment-state';
import { buildFraudChain } from './fraud/fraud-chain';
import { PaymentEventBus, PaymentNotificationType } from './payment-event-bus';
import { HistoryRecord, PaymentRecord, PaymentRepository } from './payment.repository';
import { BILLER_GATEWAY, BillerGateway, PAYMENT_RULES } from './ports';

export interface PayCommand {
  idempotencyKey: string;
  customerUserId: string;
  agentUserId?: string | null;
  billerServiceId: string;
  amount: string;
  customerInputs: Record<string, string>;
}

export interface PaymentView {
  paymentId: string;
  paymentReference: string;
  state: PaymentState;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
  rejectionReason: string | null;
  message: string;
  idempotentReplay: boolean;
}

export interface PaymentDetail extends PaymentView {
  history: HistoryRecord[];
}

export interface InquiryCommand {
  billerServiceId: string;
  customerInputs: Record<string, string>;
}

export interface InquiryView {
  billerServiceId: string;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
  externalReference: string | null;
}

export type BillerOutcome = 'SUCCESS' | 'FAILED';

const PAY_SCOPE = 'PAY_BILL';
const SYSTEM = 'payment-processing';

const REJECTION_TEXT: Record<string, string> = {
  INSUFFICIENT_FUNDS: 'Your wallet balance is not enough for this payment',
  ACCOUNT_BLOCKED: 'This account is currently blocked from making payments',
  VELOCITY_EXCEEDED: 'Too many payments in a short time; the account is blocked temporarily',
  DAILY_LIMIT_EXCEEDED: 'This payment would exceed your daily limit',
  AMOUNT_BELOW_MINIMUM: 'The amount is below the minimum payment',
  AMOUNT_ABOVE_MAXIMUM: 'The amount is above the maximum single payment',
};

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    private readonly fees: FeeCalculatorService,
    private readonly wallet: WalletService,
    @Inject(BILLER_GATEWAY) private readonly billers: BillerGateway,
    private readonly events: PaymentEventBus,
    @Inject(PAYMENT_RULES) private readonly rules: PaymentRules,
    private readonly repo: PaymentRepository,
    @Optional() private readonly outbox?: EventBus,
  ) {}

  /** Pays a bill following brief section 2.2: fee, idempotency, fraud, hold, biller, result. */
  async pay(command: PayCommand): Promise<PaymentView> {
    const cmd = this.validate(command);
    const billerService = await this.repo.getBillerService(cmd.billerServiceId);
    if (!billerService || billerService.serviceStatus !== 'ACTIVE' || billerService.billerStatus !== 'ACTIVE') {
      throw new NotFoundException('The selected biller service is not available');
    }
    const billerCode = resolveBillerCode(billerService.billerName);
    if (!billerCode) {
      throw new BadRequestException(`No integration is registered for biller ${billerService.billerName}`);
    }

    const quote = await this.fees.quote(cmd.billerServiceId, cmd.amount);
    const feeRuleId = await this.repo.getActiveFeeRuleId(cmd.billerServiceId, new Date());
    const fingerprint = this.fingerprint(cmd);

    const claim = await this.dataSource.transaction(async (manager) => {
      await this.repo.lockCustomer(manager, cmd.customerUserId);

      const existing = await this.repo.findIdempotency(manager, cmd.customerUserId, PAY_SCOPE, cmd.idempotencyKey);
      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          throw new ConflictException('This idempotency key was already used with different request data');
        }
        const original = await this.repo.getPaymentByIdempotencyRecord(existing.id, manager);
        return { kind: 'replay' as const, payment: original! };
      }

      const customer = await this.repo.getAccount(cmd.customerUserId, manager);
      if (!customer || !customer.walletId) throw new NotFoundException('Customer account or wallet not found');
      if (cmd.agentUserId) {
        const agent = await this.repo.getAccount(cmd.agentUserId, manager);
        if (!agent || agent.role !== 'AGENT') throw new BadRequestException('agentUserId must belong to an agent');
      }

      const now = new Date();
      const recordId = await this.repo.createIdempotency(manager, cmd.customerUserId, PAY_SCOPE, cmd.idempotencyKey, fingerprint, now);
      const payment = await this.repo.insertPayment(manager, {
        idempotencyRecordId: recordId,
        customerUserId: cmd.customerUserId,
        agentUserId: cmd.agentUserId ?? null,
        fundingWalletId: customer.walletId,
        billerServiceId: cmd.billerServiceId,
        feeRuleId,
        billAmount: quote.amount,
        serviceFee: quote.fee,
        totalAmount: quote.total,
        customerInputs: cmd.customerInputs,
        now,
      });
      await this.repo.addHistory(manager, payment.paymentId, null, PaymentState.INITIATED, 'PAYMENT_CREATED', 'api', now);

      const verdict = await buildFraudChain(this.rules, this.repo.fraudData(manager, payment.paymentId)).check({
        userId: cmd.customerUserId,
        billAmount: new Decimal(quote.amount),
        verificationLevel: customer.verificationLevel,
        now,
      });
      if (!verdict.passed) {
        await this.repo.transition(manager, payment.paymentId, PaymentState.INITIATED, PaymentEvent.REJECTED, 'fraud-chain', {
          rejectionReason: verdict.reason,
          now,
        });
        const rejected = await this.repo.getPayment(payment.paymentId, manager);
        if (rejected) await this.publishOutbox(rejected, manager);
        return { kind: 'rejected' as const, paymentId: payment.paymentId };
      }
      return { kind: 'new' as const, paymentId: payment.paymentId };
    });

    if (claim.kind === 'replay') {
      return this.view(claim.payment, true);
    }
    if (claim.kind === 'rejected') {
      const rejected = (await this.repo.getPayment(claim.paymentId))!;
      this.publish('PAYMENT_REJECTED', rejected, rejected.rejectionReason ?? undefined);
      return this.view(rejected, false);
    }

    return this.process(claim.paymentId, billerCode, billerService.externalServiceCode);
  }

  /** Step 2-3 of section 2.2: ask the biller what is due, then add PayLink's fee (FR-8). */
  async inquire(command: InquiryCommand): Promise<InquiryView> {
    const billerService = await this.repo.getBillerService(command.billerServiceId);
    if (!billerService || billerService.serviceStatus !== 'ACTIVE' || billerService.billerStatus !== 'ACTIVE') {
      throw new NotFoundException('The selected biller service is not available');
    }
    const code = resolveBillerCode(billerService.billerName);
    if (!code) throw new BadRequestException(`No integration is registered for biller ${billerService.billerName}`);
    if (code === BillerCode.TOP_UP_NET) {
      throw new BadRequestException('This biller has no live inquiry; supply the amount when paying');
    }
    const result = await this.billers.inquire(code, {
      requestReference: `INQ-${Date.now().toString(36).toUpperCase()}`,
      externalServiceCode: billerService.externalServiceCode,
      customerInputs: command.customerInputs ?? {},
    });
    if (result.status !== 'SUCCESS' || !result.billAmountEgp) {
      throw new BadRequestException(result.message ?? 'The biller could not return a bill for these details');
    }
    const quote = await this.fees.quote(command.billerServiceId, new Decimal(result.billAmountEgp).toFixed(2));
    return {
      billerServiceId: command.billerServiceId,
      billAmount: quote.amount,
      serviceFee: quote.fee,
      totalAmount: quote.total,
      externalReference: result.externalReference ?? null,
    };
  }

  async getByReference(reference: string): Promise<PaymentDetail> {
    const payment = await this.repo.getPaymentByReference(reference);
    if (!payment) throw new NotFoundException(`Payment ${reference} was not found`);
    return { ...this.view(payment, false), history: await this.repo.getHistory(payment.paymentId) };
  }

  /**
   * The single place where a definitive biller result is applied. A direct reply, a
   * callback, a status re-query and reconciliation all end here, so no path can post
   * money twice: wallet operations use fixed operation keys and the state change is
   * guarded by the previous state.
   */
  async applyBillerOutcome(
    paymentId: string,
    outcome: BillerOutcome,
    source: string,
    details: { reason?: string; externalReference?: string } = {},
  ): Promise<PaymentView> {
    type TransactionResult = {
      view: PaymentView;
      completedEvent: PaymentRecord | null;
      failedEvent: PaymentRecord | null;
    };

    // Lock the payment row and apply the wallet ledger operation and lifecycle change
    // in the same PostgreSQL transaction. markUnknown uses the same lock, so a timeout
    // cannot move SENT_TO_BILLER to UNKNOWN between the biller result and wallet posting.
    // Return event records from the transaction instead of mutating outer variables;
    // TypeScript cannot track assignments made inside an async transaction callback.
    const transactionResult = await this.dataSource.transaction(async (manager): Promise<TransactionResult> => {
      let payment = await this.repo.getPaymentForUpdate(paymentId, manager);
      if (!payment) throw new NotFoundException(`Payment ${paymentId} was not found`);

      const inFlight = payment.state === PaymentState.SENT_TO_BILLER || payment.state === PaymentState.UNKNOWN;

      if (outcome === 'SUCCESS') {
        if (!inFlight) {
          return { view: this.view(payment, false), completedEvent: null, failedEvent: null };
        }

        const holdId = await this.repo.getHoldId(paymentId, manager);
        await this.wallet.confirmCharge(
          holdId,
          payment.serviceFee,
          `pay-confirm-${paymentId}`,
          manager,
        );
        const won = await this.repo.transition(
          manager,
          paymentId,
          payment.state,
          PaymentEvent.BILLER_CONFIRMED,
          source,
          { externalReference: details.externalReference },
        );
        if (!won) {
          throw new ConflictException('Payment state changed while applying the biller success result');
        }

        payment = (await this.repo.getPayment(paymentId, manager))!;
        await this.publishOutbox(payment, manager);
        return {
          view: this.view(payment, false),
          completedEvent: payment,
          failedEvent: null,
        };
      }

      let failedEvent: PaymentRecord | null = null;
      if (inFlight) {
        const won = await this.repo.transition(
          manager,
          paymentId,
          payment.state,
          PaymentEvent.BILLER_REFUSED,
          source,
          {
            rejectionReason: details.reason ?? 'The biller refused the payment',
            externalReference: details.externalReference,
          },
        );
        if (won) {
          failedEvent = (await this.repo.getPayment(paymentId, manager))!;
        }
        payment = (await this.repo.getPayment(paymentId, manager))!;
      }

      if (payment.state === PaymentState.FAILED) {
        const holdId = await this.repo.getHoldId(paymentId, manager);
        await this.wallet.release(holdId, `pay-release-${paymentId}`, manager);
        const released = await this.repo.transition(
          manager,
          paymentId,
          PaymentState.FAILED,
          PaymentEvent.HOLD_RELEASED,
          source,
        );
        if (!released) {
          throw new ConflictException('Payment state changed while releasing the failed payment hold');
        }
        payment = (await this.repo.getPayment(paymentId, manager))!;
        await this.publishOutbox(payment, manager);
      }

      return { view: this.view(payment, false), completedEvent: null, failedEvent };
    });

    // Publish only after the database transaction commits.
    if (transactionResult.completedEvent) {
      this.publish('PAYMENT_COMPLETED', transactionResult.completedEvent);
    }
    if (transactionResult.failedEvent) {
      this.publish(
        'PAYMENT_FAILED',
        transactionResult.failedEvent,
        transactionResult.failedEvent.rejectionReason ?? undefined,
      );
    }
    return transactionResult.view;
  }

  private async process(paymentId: string, code: BillerCode, externalServiceCode: string): Promise<PaymentView> {
    const payment = await this.mustGet(paymentId);

    try {
      await this.wallet.hold(paymentId, payment.totalAmount, `pay-hold-${paymentId}`);
    } catch (error) {
      const reason = error instanceof InsufficientFundsException ? 'INSUFFICIENT_FUNDS' : 'HOLD_FAILED';
      const rejected = await this.dataSource.transaction(async (manager) => {
        const current = await this.repo.getPaymentForUpdate(paymentId, manager);
        if (!current) throw new NotFoundException(`Payment ${paymentId} was not found`);
        if (current.state === PaymentState.INITIATED) {
          await this.repo.transition(manager, paymentId, PaymentState.INITIATED, PaymentEvent.REJECTED, SYSTEM, {
            rejectionReason: reason,
          });
        }
        const updated = (await this.repo.getPayment(paymentId, manager))!;
        if (updated.state === PaymentState.REJECTED) await this.publishOutbox(updated, manager);
        return updated;
      });
      this.publish('PAYMENT_REJECTED', rejected, reason);
      if (reason === 'HOLD_FAILED') throw error;
      return this.view(rejected, false);
    }

    await this.repo.transition(this.dataSource, paymentId, PaymentState.INITIATED, PaymentEvent.FUNDS_HELD, SYSTEM);
    await this.repo.transition(this.dataSource, paymentId, PaymentState.FUNDS_HELD, PaymentEvent.SENT_TO_BILLER, SYSTEM);

    let result: BillerPaymentResult;
    try {
      result = await this.callBiller(code, payment, externalServiceCode);
    } catch (error) {
      if (error instanceof BillerConfigurationError || error instanceof BillerOperationNotSupportedError) {
        // Nothing reached the biller, so the money can be returned safely.
        return this.applyBillerOutcome(paymentId, 'FAILED', 'biller-response', { reason: error.message });
      }
      // Timeout, transport or protocol trouble: we cannot know what the biller did (hard case 2).
      return this.markUnknown(paymentId, error);
    }

    if (result.status === 'SUCCESS') {
      return this.applyBillerOutcome(paymentId, 'SUCCESS', 'biller-response', { externalReference: result.externalPaymentReference });
    }
    if (result.status === 'FAILED') {
      const reason = [result.responseCode, result.message].filter(Boolean).join(': ') || 'The biller refused the payment';
      return this.applyBillerOutcome(paymentId, 'FAILED', 'biller-response', { reason, externalReference: result.externalPaymentReference });
    }
    // PENDING: TopUpNet accepted; the final answer comes by callback (FR-14).
    if (result.externalPaymentReference) {
      await this.repo.setExternalReference(paymentId, result.externalPaymentReference);
    }
    return this.view(await this.mustGet(paymentId), false);
  }

  private async callBiller(code: BillerCode, payment: PaymentRecord, externalServiceCode: string): Promise<BillerPaymentResult> {
    const request = {
      paymentReference: payment.paymentReference,
      externalServiceCode,
      amountEgp: payment.billAmount,
      customerInputs: payment.customerInputs,
      callbackUrl:
        code === BillerCode.TOP_UP_NET
          ? `${(process.env.PAYLINK_PUBLIC_URL ?? 'http://app:3000').replace(/\/+$/, '')}/callbacks/topupnet`
          : undefined,
    };
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new BillerTimeoutError(`No answer within ${this.rules.billerTimeoutMs} ms`, code)),
        this.rules.billerTimeoutMs,
      );
    });
    try {
      return await Promise.race([this.billers.pay(code, request), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  async markUnknown(paymentId: string, cause?: unknown): Promise<PaymentView> {
    const now = new Date();
    let changed = false;
    const payment = await this.dataSource.transaction(async (manager) => {
      const current = await this.repo.getPaymentForUpdate(paymentId, manager);
      if (!current) throw new NotFoundException(`Payment ${paymentId} was not found`);
      if (current.state !== PaymentState.SENT_TO_BILLER) return current;

      changed = await this.repo.transition(
        manager,
        paymentId,
        PaymentState.SENT_TO_BILLER,
        PaymentEvent.BILLER_TIMEOUT,
        SYSTEM,
        { now },
      );
      if (!changed) return (await this.repo.getPayment(paymentId, manager))!;

      // Persist the retry schedule in the same transaction as the Unknown transition.
      await this.repo.scheduleRequeries(paymentId, now, this.rules.requeryDelaysMinutes, manager);
      const unknown = (await this.repo.getPayment(paymentId, manager))!;
      await this.publishOutbox(unknown, manager);
      return unknown;
    });

    if (changed) {
      this.publish('PAYMENT_UNKNOWN', payment);
      this.logger.warn(
        `Payment ${payment.paymentReference} is Unknown: ${cause instanceof Error ? cause.message : 'no definitive answer'}`,
      );
    }
    return this.view(payment, false);
  }

  private validate(command: PayCommand): PayCommand & { amount: string } {
    const key = command.idempotencyKey?.trim();
    if (!key || key.length > 255) throw new BadRequestException('An idempotency key of 1-255 characters is required');
    if (!command.customerUserId) throw new BadRequestException('customerUserId is required');
    if (!command.billerServiceId) throw new BadRequestException('billerServiceId is required');
    let amount: Decimal;
    try {
      amount = new Decimal(command.amount);
    } catch {
      throw new BadRequestException('amount must be a decimal number');
    }
    if (!amount.isFinite() || amount.lte(0) || amount.decimalPlaces() > 2) {
      throw new BadRequestException('amount must be positive with at most 2 decimal places');
    }
    const inputs = command.customerInputs ?? {};
    if (typeof inputs !== 'object' || Array.isArray(inputs) || Object.values(inputs).some((v) => typeof v !== 'string')) {
      throw new BadRequestException('customerInputs must be an object of text values');
    }
    return { ...command, idempotencyKey: key, amount: amount.toFixed(2), customerInputs: inputs };
  }

  private fingerprint(cmd: PayCommand): string {
    const inputs = Object.entries(cmd.customerInputs).sort(([a], [b]) => a.localeCompare(b));
    return createHash('sha256')
      .update(JSON.stringify([cmd.customerUserId, cmd.agentUserId ?? null, cmd.billerServiceId, cmd.amount, inputs]))
      .digest('hex');
  }

  private async mustGet(paymentId: string): Promise<PaymentRecord> {
    const payment = await this.repo.getPayment(paymentId);
    if (!payment) throw new NotFoundException(`Payment ${paymentId} was not found`);
    return payment;
  }

  private async publishOutbox(payment: PaymentRecord, manager: EntityManager): Promise<void> {
    if (!this.outbox) return;

    const statusByState: Partial<Record<PaymentState, OutboxPaymentStatus>> = {
      [PaymentState.COMPLETED]: 'Completed',
      [PaymentState.FAILED]: 'Failed',
      [PaymentState.UNKNOWN]: 'Unknown',
      [PaymentState.REJECTED]: 'Rejected',
      [PaymentState.REFUNDED]: 'Refunded',
    };
    const status = statusByState[payment.state];
    if (!status) return;

    const metadata = await this.repo.getPaymentEventMetadata(payment.paymentId, manager);
    if (!metadata) throw new NotFoundException(`Payment event metadata is missing for ${payment.paymentId}`);
    const biller = resolveBillerCode(metadata.billerName);
    if (!biller) throw new BadRequestException(`No event biller code is registered for ${metadata.billerName}`);
    const billerCode: Record<BillerCode, string> = {
      [BillerCode.ELECTRO_CO]: 'ELECTROCO',
      [BillerCode.AQUA_CO]: 'AQUACO',
      [BillerCode.TOP_UP_NET]: 'TOPUPNET',
    };
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: this.rules.businessDayTimeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(payment.createdAt));
    const part = (type: string) => dateParts.find((item) => item.type === type)?.value ?? '';
    const settlementDate = `${part('year')}-${part('month')}-${part('day')}`;

    await this.outbox.publishPayment({
      paymentId: payment.paymentId,
      reference: payment.paymentReference,
      billerCode: billerCode[biller],
      amount: payment.billAmount,
      settlementDate,
      status,
      customerId: payment.customerUserId,
      phone: metadata.phone ?? undefined,
      email: metadata.email ?? undefined,
      version: metadata.version,
    }, manager);
  }

  private publish(type: PaymentNotificationType, payment: PaymentRecord, reason?: string): void {
    this.events.publish({
      type,
      paymentId: payment.paymentId,
      paymentReference: payment.paymentReference,
      customerUserId: payment.customerUserId,
      billAmount: payment.billAmount,
      totalAmount: payment.totalAmount,
      reason,
    });
  }

  private view(payment: PaymentRecord, replay: boolean): PaymentView {
    return {
      paymentId: payment.paymentId,
      paymentReference: payment.paymentReference,
      state: payment.state,
      billAmount: payment.billAmount,
      serviceFee: payment.serviceFee,
      totalAmount: payment.totalAmount,
      rejectionReason: payment.rejectionReason,
      message: this.messageFor(payment),
      idempotentReplay: replay,
    };
  }

  private messageFor(payment: PaymentRecord): string {
    switch (payment.state) {
      case PaymentState.COMPLETED:
        return 'Payment completed';
      case PaymentState.REJECTED:
        return REJECTION_TEXT[payment.rejectionReason ?? ''] ?? 'The payment was rejected';
      case PaymentState.FAILED:
      case PaymentState.REFUNDED:
        return `The payment failed and your money was returned: ${payment.rejectionReason ?? 'the biller refused it'}`;
      case PaymentState.UNKNOWN:
      case PaymentState.SENT_TO_BILLER:
      case PaymentState.FUNDS_HELD:
      case PaymentState.INITIATED:
        return 'Your payment is being processed';
    }
  }
}
