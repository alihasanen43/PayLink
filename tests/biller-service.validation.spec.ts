import { isValidBillerServiceAmountRange } from '../src/biller-catalog/domain/biller-service.validation';

describe('Biller Service Amount Validation', () => {
  it('accepts a valid amount range', () => {
    expect(isValidBillerServiceAmountRange(10, 5000)).toBe(true);
  });

  it('accepts zero as the minimum amount', () => {
    expect(isValidBillerServiceAmountRange(0, 5000)).toBe(true);
  });

  it('rejects a negative minimum amount', () => {
    expect(isValidBillerServiceAmountRange(-1, 5000)).toBe(false);
  });

  it('rejects a zero maximum amount', () => {
    expect(isValidBillerServiceAmountRange(0, 0)).toBe(false);
  });

  it('rejects a maximum lower than the minimum', () => {
    expect(isValidBillerServiceAmountRange(5000, 1000)).toBe(false);
  });

  it('rejects non-finite amounts', () => {
    expect(isValidBillerServiceAmountRange(NaN, 5000)).toBe(false);
    expect(isValidBillerServiceAmountRange(10, Infinity)).toBe(false);
  });
});