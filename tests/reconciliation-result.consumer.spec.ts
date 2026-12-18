import { DataSource, EntityManager } from 'typeorm';
import { EventBus } from '../src/events/event-bus.service';
import { PaymentsService } from '../src/payment-processing/payments.service';
import { ReconciliationResultConsumer } from '../src/payment-processing/reconciliation-result.consumer';

describe('ReconciliationResultConsumer', () => {
  it('applies a received settlement and acknowledges it after the payment operation', async () => {
    const callOrder: string[] = [];
    const manager = {} as EntityManager;
    const events = {
      reconciliationResults: jest.fn().mockResolvedValue([
        { event_key: 'reconciliation:run-1:payment-1', payload: { paymentId: 'payment-1', outcome: 'RECEIVED' } },
      ]),
      acknowledgeReconciliationResult: jest.fn(async () => { callOrder.push('ack'); }),
    };
    const payments = {
      applyBillerOutcome: jest.fn(async () => { callOrder.push('apply'); return {} as never; }),
    };
    const dataSource = {
      transaction: jest.fn(async (work: (transactionManager: EntityManager) => Promise<void>) => work(manager)),
    };

    const consumer = new ReconciliationResultConsumer(
      dataSource as unknown as DataSource,
      events as unknown as EventBus,
      payments as unknown as PaymentsService,
    );

    await expect(consumer.tick()).resolves.toBe(1);
    expect(payments.applyBillerOutcome).toHaveBeenCalledWith('payment-1', 'SUCCESS', 'reconciliation', {});
    expect(events.acknowledgeReconciliationResult).toHaveBeenCalledWith('reconciliation:run-1:payment-1', manager);
    expect(callOrder).toEqual(['apply', 'ack']);
  });

  it('does not acknowledge a result when applying it fails', async () => {
    const events = {
      reconciliationResults: jest.fn().mockResolvedValue([
        { event_key: 'reconciliation:run-1:payment-2', payload: { paymentId: 'payment-2', outcome: 'NOT_RECEIVED' } },
      ]),
      acknowledgeReconciliationResult: jest.fn(),
    };
    const payments = { applyBillerOutcome: jest.fn().mockRejectedValue(new Error('wallet unavailable')) };
    const dataSource = { transaction: jest.fn() };
    const consumer = new ReconciliationResultConsumer(
      dataSource as unknown as DataSource,
      events as unknown as EventBus,
      payments as unknown as PaymentsService,
    );

    await expect(consumer.tick()).resolves.toBe(0);
    expect(payments.applyBillerOutcome).toHaveBeenCalledWith(
      'payment-2',
      'FAILED',
      'reconciliation',
      { reason: 'Settlement confirms that the biller did not receive the payment' },
    );
    expect(events.acknowledgeReconciliationResult).not.toHaveBeenCalled();
  });
});
