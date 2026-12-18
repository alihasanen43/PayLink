export function isValidBillerServiceAmountRange(
  minimumAmount: number,
  maximumAmount: number,
): boolean {
  return (
    Number.isFinite(minimumAmount) &&
    Number.isFinite(maximumAmount) &&
    minimumAmount >= 0 &&
    maximumAmount > 0 &&
    maximumAmount >= minimumAmount
  );
}