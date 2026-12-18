import { compareSettlement, PaymentSnapshot } from '../src/reconciliation/compare-settlement';

const payment = (status: PaymentSnapshot['status']): PaymentSnapshot => ({
  payment_id: 'p1', reference: 'r1', amount: '125.50', status,
});

describe('settlement comparison', () => {
  it('resolves an unknown payment only when the amount matches', () => {
    const result = compareSettlement([payment('Unknown')], [
      { reference: 'r1', amount: '125.50', outcome: 'RECEIVED' },
    ], true);
    expect(result.resolutions).toEqual([{ paymentId: 'p1', reference: 'r1', outcome: 'RECEIVED' }]);
    expect(result.differences).toEqual([]);
  });

  it('does not resolve a mismatched or duplicate settlement line', () => {
    const mismatch = compareSettlement([payment('Unknown')], [
      { reference: 'r1', amount: '125.51', outcome: 'RECEIVED' },
    ], true);
    expect(mismatch.differences[0].kind).toBe('AMOUNT_MISMATCH');
    expect(mismatch.resolutions).toEqual([]);
    const duplicate = compareSettlement([payment('Unknown')], [
      { reference: 'r1', amount: '125.50', outcome: 'RECEIVED' },
      { reference: 'r1', amount: '125.50', outcome: 'RECEIVED' },
    ], true);
    expect(duplicate.differences[0].kind).toBe('DUPLICATE_LINE');
    expect(duplicate.resolutions).toEqual([]);
  });

  it('reports missing completed payments and resolves unknowns only for a complete file', () => {
    expect(compareSettlement([payment('Unknown')], [], false).resolutions).toEqual([]);
    expect(compareSettlement([payment('Unknown')], [], true).resolutions[0].outcome).toBe('NOT_RECEIVED');
    expect(compareSettlement([payment('Completed')], [], true).differences[0].kind).toBe('MISSING_FROM_FILE');
  });

  it('reports unknown references and status disagreements', () => {
    const result = compareSettlement([payment('Refunded')], [
      { reference: 'r1', amount: '125.50', outcome: 'RECEIVED' },
      { reference: 'other', amount: '10.00', outcome: 'RECEIVED' },
    ], false);
    expect(result.differences.map(d => d.kind)).toEqual(['STATUS_MISMATCH', 'UNKNOWN_REFERENCE']);
  });
});
