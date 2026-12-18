import Decimal from 'decimal.js';
import { PaymentStatus } from '../events/event-bus.service';

export interface PaymentSnapshot {
  payment_id: string;
  reference: string;
  amount: string;
  status: PaymentStatus;
}
export interface SettlementRecord {
  reference: string;
  amount: string;
  outcome: 'RECEIVED' | 'NOT_RECEIVED';
}
export interface Difference {
  reference: string;
  kind: string;
  paymentId?: string;
}
export interface Resolution {
  paymentId: string;
  reference: string;
  outcome: 'RECEIVED' | 'NOT_RECEIVED';
}

export function compareSettlement(
  payments: PaymentSnapshot[], records: SettlementRecord[], complete: boolean,
): { differences: Difference[]; resolutions: Resolution[] } {
  const differences: Difference[] = [];
  const resolutions: Resolution[] = [];
  const paymentMap = new Map(payments.map(p => [p.reference, p]));
  const recordMap = new Map<string, SettlementRecord>();
  const duplicates = new Set<string>();
  for (const record of records) {
    if (recordMap.has(record.reference)) {
      duplicates.add(record.reference);
      differences.push({ reference: record.reference, kind: 'DUPLICATE_LINE' });
    } else recordMap.set(record.reference, record);
  }
  for (const [reference, record] of recordMap) {
    const payment = paymentMap.get(reference);
    if (!payment) {
      differences.push({ reference, kind: 'UNKNOWN_REFERENCE' });
      continue;
    }
    if (duplicates.has(reference)) continue;
    if (!new Decimal(payment.amount).eq(record.amount)) {
      differences.push({ reference, paymentId: payment.payment_id, kind: 'AMOUNT_MISMATCH' });
      continue;
    }
    if (payment.status === 'Unknown') {
      resolutions.push({ paymentId: payment.payment_id, reference, outcome: record.outcome });
    } else if ((payment.status === 'Completed' && record.outcome !== 'RECEIVED') ||
      (payment.status !== 'Completed' && record.outcome === 'RECEIVED')) {
      differences.push({ reference, paymentId: payment.payment_id, kind: 'STATUS_MISMATCH' });
    }
  }
  if (complete) {
    for (const payment of payments) {
      if (recordMap.has(payment.reference)) continue;
      if (payment.status === 'Unknown') {
        resolutions.push({ paymentId: payment.payment_id, reference: payment.reference, outcome: 'NOT_RECEIVED' });
      } else if (payment.status === 'Completed') {
        differences.push({ reference: payment.reference, paymentId: payment.payment_id, kind: 'MISSING_FROM_FILE' });
      }
    }
  }
  return { differences, resolutions };
}
