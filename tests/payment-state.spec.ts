import {
  InvalidPaymentTransitionError,
  PaymentEvent,
  PaymentState,
  PaymentStateMachine,
} from '../src/payment-processing/domain/payment-state';

const allowed: Array<[PaymentState, PaymentEvent, PaymentState]> = [
  [PaymentState.INITIATED, PaymentEvent.FUNDS_HELD, PaymentState.FUNDS_HELD],
  [PaymentState.INITIATED, PaymentEvent.REJECTED, PaymentState.REJECTED],
  [PaymentState.FUNDS_HELD, PaymentEvent.SENT_TO_BILLER, PaymentState.SENT_TO_BILLER],
  [PaymentState.SENT_TO_BILLER, PaymentEvent.BILLER_CONFIRMED, PaymentState.COMPLETED],
  [PaymentState.SENT_TO_BILLER, PaymentEvent.BILLER_REFUSED, PaymentState.FAILED],
  [PaymentState.SENT_TO_BILLER, PaymentEvent.BILLER_TIMEOUT, PaymentState.UNKNOWN],
  [PaymentState.UNKNOWN, PaymentEvent.BILLER_CONFIRMED, PaymentState.COMPLETED],
  [PaymentState.UNKNOWN, PaymentEvent.BILLER_REFUSED, PaymentState.FAILED],
  [PaymentState.FAILED, PaymentEvent.HOLD_RELEASED, PaymentState.REFUNDED],
];

describe('PaymentStateMachine (brief section 2.5)', () => {
  it.each(allowed)('%s --%s--> %s', (from, event, to) => {
    expect(PaymentStateMachine.next(from, event)).toBe(to);
  });

  it('rejects every transition that is not in the life-cycle table', () => {
    const permitted = new Set(allowed.map(([s, e]) => `${s}|${e}`));
    for (const state of Object.values(PaymentState)) {
      for (const event of Object.values(PaymentEvent)) {
        if (permitted.has(`${state}|${event}`)) continue;
        expect(() => PaymentStateMachine.next(state, event)).toThrow(
          InvalidPaymentTransitionError,
        );
      }
    }
  });

  it('marks Completed, Rejected and Refunded as final, and Failed/Unknown as not final', () => {
    expect(PaymentStateMachine.isFinal(PaymentState.COMPLETED)).toBe(true);
    expect(PaymentStateMachine.isFinal(PaymentState.REJECTED)).toBe(true);
    expect(PaymentStateMachine.isFinal(PaymentState.REFUNDED)).toBe(true);
    expect(PaymentStateMachine.isFinal(PaymentState.FAILED)).toBe(false);
    expect(PaymentStateMachine.isFinal(PaymentState.UNKNOWN)).toBe(false);
  });

  it('never refunds an Unknown payment directly (money returns only after Failed)', () => {
    expect(() =>
      PaymentStateMachine.next(PaymentState.UNKNOWN, PaymentEvent.HOLD_RELEASED),
    ).toThrow(InvalidPaymentTransitionError);
  });

  it('carries the offending state and event in the error', () => {
    try {
      PaymentStateMachine.next(PaymentState.COMPLETED, PaymentEvent.BILLER_REFUSED);
      fail('expected an error');
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidPaymentTransitionError);
      expect((error as InvalidPaymentTransitionError).message).toContain('COMPLETED');
      expect((error as InvalidPaymentTransitionError).message).toContain('BILLER_REFUSED');
    }
  });
});
