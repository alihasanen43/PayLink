/**
 * Payment life cycle (brief section 2.5) using the State pattern.
 *
 * Each state is an object that knows which events it accepts and which state
 * each event leads to. Anything else is an illegal transition and throws, so no
 * other code can move a payment into an arbitrary state.
 */
export enum PaymentState {
  INITIATED = 'INITIATED',
  FUNDS_HELD = 'FUNDS_HELD',
  SENT_TO_BILLER = 'SENT_TO_BILLER',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  UNKNOWN = 'UNKNOWN',
  REJECTED = 'REJECTED',
  REFUNDED = 'REFUNDED',
}

export enum PaymentEvent {
  FUNDS_HELD = 'FUNDS_HELD',
  REJECTED = 'REJECTED',
  SENT_TO_BILLER = 'SENT_TO_BILLER',
  BILLER_CONFIRMED = 'BILLER_CONFIRMED',
  BILLER_REFUSED = 'BILLER_REFUSED',
  BILLER_TIMEOUT = 'BILLER_TIMEOUT',
  HOLD_RELEASED = 'HOLD_RELEASED',
}

export class InvalidPaymentTransitionError extends Error {
  constructor(
    public readonly from: PaymentState,
    public readonly event: PaymentEvent,
  ) {
    super(`Payment in state ${from} cannot handle event ${event}`);
    this.name = 'InvalidPaymentTransitionError';
  }
}

interface PaymentStateHandler {
  readonly state: PaymentState;
  readonly isFinal: boolean;
  handle(event: PaymentEvent): PaymentState;
}

abstract class BasePaymentState implements PaymentStateHandler {
  abstract readonly state: PaymentState;
  abstract readonly isFinal: boolean;
  protected abstract readonly transitions: Partial<Record<PaymentEvent, PaymentState>>;

  handle(event: PaymentEvent): PaymentState {
    const next = this.transitions[event];
    if (!next) {
      throw new InvalidPaymentTransitionError(this.state, event);
    }
    return next;
  }
}

class InitiatedState extends BasePaymentState {
  readonly state = PaymentState.INITIATED;
  readonly isFinal = false;
  protected readonly transitions = {
    [PaymentEvent.FUNDS_HELD]: PaymentState.FUNDS_HELD,
    [PaymentEvent.REJECTED]: PaymentState.REJECTED,
  };
}

class FundsHeldState extends BasePaymentState {
  readonly state = PaymentState.FUNDS_HELD;
  readonly isFinal = false;
  protected readonly transitions = {
    [PaymentEvent.SENT_TO_BILLER]: PaymentState.SENT_TO_BILLER,
  };
}

class SentToBillerState extends BasePaymentState {
  readonly state = PaymentState.SENT_TO_BILLER;
  readonly isFinal = false;
  protected readonly transitions = {
    [PaymentEvent.BILLER_CONFIRMED]: PaymentState.COMPLETED,
    [PaymentEvent.BILLER_REFUSED]: PaymentState.FAILED,
    [PaymentEvent.BILLER_TIMEOUT]: PaymentState.UNKNOWN,
  };
}

/** Unknown is never refunded directly: it must first be resolved to Failed. */
class UnknownState extends BasePaymentState {
  readonly state = PaymentState.UNKNOWN;
  readonly isFinal = false;
  protected readonly transitions = {
    [PaymentEvent.BILLER_CONFIRMED]: PaymentState.COMPLETED,
    [PaymentEvent.BILLER_REFUSED]: PaymentState.FAILED,
  };
}

class FailedState extends BasePaymentState {
  readonly state = PaymentState.FAILED;
  readonly isFinal = false;
  protected readonly transitions = {
    [PaymentEvent.HOLD_RELEASED]: PaymentState.REFUNDED,
  };
}

class CompletedState extends BasePaymentState {
  readonly state = PaymentState.COMPLETED;
  readonly isFinal = true;
  protected readonly transitions = {};
}

class RejectedState extends BasePaymentState {
  readonly state = PaymentState.REJECTED;
  readonly isFinal = true;
  protected readonly transitions = {};
}

class RefundedState extends BasePaymentState {
  readonly state = PaymentState.REFUNDED;
  readonly isFinal = true;
  protected readonly transitions = {};
}

const HANDLERS: Record<PaymentState, PaymentStateHandler> = {
  [PaymentState.INITIATED]: new InitiatedState(),
  [PaymentState.FUNDS_HELD]: new FundsHeldState(),
  [PaymentState.SENT_TO_BILLER]: new SentToBillerState(),
  [PaymentState.COMPLETED]: new CompletedState(),
  [PaymentState.FAILED]: new FailedState(),
  [PaymentState.UNKNOWN]: new UnknownState(),
  [PaymentState.REJECTED]: new RejectedState(),
  [PaymentState.REFUNDED]: new RefundedState(),
};

export class PaymentStateMachine {
  static next(from: PaymentState, event: PaymentEvent): PaymentState {
    return HANDLERS[from].handle(event);
  }

  static isFinal(state: PaymentState): boolean {
    return HANDLERS[state].isFinal;
  }
}
