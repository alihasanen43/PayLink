# Strategy Pattern: Fee Calculation

## Problem

Fee rules are configured per biller service and may use different calculations:
fixed fees, percentages with a minimum, or a tiered amount. Promotions can make
the fee zero for one biller during an effective window. Embedding every formula
and promotion condition in one growing conditional would couple the quote flow
to every fee policy and make additional calculation types harder to test.

## Before: conditional sketch

No pre-refactor fee-calculator source file exists in the history before commit
`71ac386` (`feat(fees): add database-driven fee strategies and commission
settlement`). The following is an illustrative sketch of the conditional
approach, not a verbatim historical implementation:

```ts
function calculateFee(amount: Decimal, rule: FeeRuleParameters): Decimal {
  if (rule.calculationType === 'FIXED' && rule.fixedFee) {
    return rule.fixedFee;
  } else if (
    rule.calculationType === 'PERCENTAGE' &&
    rule.percentageRate
  ) {
    const fee = amount.mul(rule.percentageRate).div(100);
    return rule.minimumFee ? Decimal.max(fee, rule.minimumFee) : fee;
  } else if (
    rule.calculationType === 'TIERED' &&
    rule.tierThreshold &&
    rule.feeAtOrBelowThreshold &&
    rule.feeAboveThreshold
  ) {
    return amount.lte(rule.tierThreshold)
      ? rule.feeAtOrBelowThreshold
      : rule.feeAboveThreshold;
  }

  throw new Error('Unsupported or invalid fee rule');
}
```

This sketch mixes strategy selection, parameter validation, formula execution,
and rounding in one function. A promotion condition added there would further
increase branching.

## AI refactor prompt and response

The prompt log records the following prompt summary for this work; it is a
summary rather than a verbatim chat transcript:

> Add DB-configured fixed, percentage, and tiered fee strategies, a type
> registry, Decimal half-up quote calculation, biller-scoped promotion
> handling, and a validated Swagger quote endpoint.

**Response, summarized from the implemented change:** Define a common
`FeeStrategy.calculate(amount, rule)` contract; implement fixed, percentage,
and tiered classes; resolve `FEE_RULE.calculation_type` through a registry;
load the effective fee rule and promotion window from the database; and wrap
the selected strategy in `PromotionFeeStrategy`. Keep calculations in
`Decimal` and round to two places using `Decimal.ROUND_HALF_UP`.

## Critique

- The interface and registry keep formula selection out of the quote
  calculator, and each concrete formula can be tested independently.
- A promotion is a wrapper around a selected fee formula, not a fourth
  `calculation_type`; this keeps promotion eligibility biller- and
  date-specific without duplicating each formula.
- The registry currently lists the supported calculation types in code.
  Adding a new biller that uses an existing type can be configuration-only;
  adding a genuinely new calculation type still requires a strategy and
  registry/module registration.
- The implementation applies inclusive promotion boundaries
  (`startsAt <= effectiveAt <= endsAt`). The project still needs an agreed
  timezone/eligibility policy; this note does not treat the current comparison
  as approval of one.
- Rule validation and half-up rounding are retained in the concrete strategies.
  The illustrative “before” sketch intentionally omits those checks and is not
  production-ready.

## Final code

The common contract is defined in
[`fee-strategy.interface.ts`](../../src/fees/strategies/fee-strategy.interface.ts):

```ts
export interface FeeStrategy {
  calculate(amount: Decimal, rule: FeeRuleParameters): Decimal;
}
```

The quote flow selects a configured strategy, applies the promotion wrapper,
and rounds the result:

```ts
const strategy = this.registry.get(rule.calculationType);
const discountedStrategy = new PromotionFeeStrategy(
  strategy,
  promotion,
  effectiveAt,
);
const fee = discountedStrategy
  .calculate(amount, rule)
  .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
```

Concrete behavior:

- `FixedFeeStrategy`: returns `fixedFee`, rounded half-up to two places.
- `PercentageFeeStrategy`: calculates `amount * percentageRate / 100`, applies
  `minimumFee` when configured, then rounds half-up.
- `TieredFeeStrategy`: uses `feeAtOrBelowThreshold` when
  `amount <= tierThreshold`; otherwise uses `feeAboveThreshold`.
- `PromotionFeeStrategy`: returns zero only for an active promotion matching
  the rule's biller and inclusive effective window; otherwise delegates to the
  selected strategy.

The database-backed lookup and selection live in
[`fee-calculator.service.ts`](../../src/fees/fee-calculator.service.ts), and
the strategy registry is
[`fee-strategy.registry.ts`](../../src/fees/fee-strategy.registry.ts).

## Folder mapping: `src/fees/strategies/`

| File | Responsibility |
|---|---|
| `fee-strategy.interface.ts` | Shared `FeeStrategy`, `FeeRuleParameters`, `PromotionWindow`, and calculation-type definitions |
| `fixed-fee.strategy.ts` | Validates and calculates a configured fixed fee |
| `percentage-fee.strategy.ts` | Calculates a percentage fee and applies an optional minimum |
| `tiered-fee.strategy.ts` | Selects the configured fee on either side of the tier threshold |
| `promotion-fee.strategy.ts` | Wraps a strategy and returns zero for a matching active promotion |

`fee-strategy.registry.ts` is adjacent to this folder because it registers and
resolves the concrete strategies; `FeeCalculatorService` coordinates database
lookup, registry selection, promotion wrapping, and quote output.

