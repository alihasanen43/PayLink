# Pattern Note: Strategy Pattern (Fee Calculation)

## 1. Problem

PayLink supports different fee-calculation rules depending on the biller service:

- Fixed fee for electricity and water.
- Percentage-based fee for mobile top-ups, with a minimum fee.
- Tiered fee for internet services.
- Promotional fee waivers during configured periods.

Putting all these calculations inside one large method would make the fee calculator difficult to extend, test and maintain.

## 2. Code Before / Alternative

The alternative is a central conditional structure:

```typescript
if (calculationType === 'FIXED') {
  // Calculate fixed fee
} else if (calculationType === 'PERCENTAGE') {
  // Calculate percentage fee
} else if (calculationType === 'TIERED') {
  // Calculate tiered fee
}
```

This is an illustrative alternative, not a claim that this exact implementation existed in the repository before the refactoring.

## 3. AI Review Prompt

The original implementation prompt was not retained as a separate complete prompt in the supplied project history. The following is a retrospective review prompt, not an original implementation prompt.

> Review the PayLink fee-calculation implementation. Explain how the Strategy pattern separates fixed, percentage and tiered fee calculations. Evaluate the fee strategy interface and registry, and explain how promotional fee waivers are applied. Identify unnecessary complexity, validation risks and possible improvements. Do not invent functionality that is not present in the source code.

## 4. AI Review Result

The implementation uses a common `FeeStrategy` interface with a `calculate()` operation.

Three concrete strategies implement the interface:

- `FixedFeeStrategy`
- `PercentageFeeStrategy`
- `TieredFeeStrategy`

`FeeStrategyRegistry` selects the appropriate strategy using the configured calculation type.

`FeeCalculatorService` retrieves the active fee configuration from PostgreSQL, obtains the appropriate strategy from the registry and calculates the final fee using `decimal.js`.

Promotional discounts are applied by `PromotionFeeStrategy`, which wraps the selected fee strategy and returns zero when an active promotion matches the biller and effective date.

## 5. Critique of the AI Recommendation

The Strategy pattern is appropriate because each fee algorithm can be implemented and tested independently.

Advantages:

- Adding a new calculation algorithm does not require rewriting the main fee calculator.
- Each strategy validates its own configuration.
- Monetary calculations use `decimal.js` instead of floating-point arithmetic.
- The registry centralizes strategy selection.

Limitations:

- A new strategy must still be registered in `FeeStrategyRegistry`.
- Invalid fee configuration can cause an internal server error and must be corrected by an administrator.
- Promotion matching and effective dates require their own tests because a valid fee strategy alone does not guarantee a correct promotional result.

The promotion wrapper is separate from the three registered calculation strategies and should not be confused with an additional fee calculation type.

## 6. Final Implementation

| File | Responsibility |
|---|---|
| `src/fees/strategies/fee-strategy.interface.ts` | Common strategy interface and fee parameters |
| `src/fees/strategies/fixed-fee.strategy.ts` | Fixed fee algorithm |
| `src/fees/strategies/percentage-fee.strategy.ts` | Percentage fee algorithm |
| `src/fees/strategies/tiered-fee.strategy.ts` | Tiered fee algorithm |
| `src/fees/strategies/promotion-fee.strategy.ts` | Applies promotional fee waivers |
| `src/fees/fee-strategy.registry.ts` | Strategy selection |
| `src/fees/fee-calculator.service.ts` | Loads configuration and coordinates calculations |

## 7. Testing Evidence

The implementation is tested in:

`tests/fee-calculator.service.spec.ts`

The tests cover:

- Fixed, percentage and tiered calculations.
- Half-up monetary rounding.
- Minimum percentage fees.
- Promotion eligibility and date windows.
- Invalid fee amounts.
- Missing active fee rules.

The supplied coverage run reported 92.75% line coverage for the Fees module.

