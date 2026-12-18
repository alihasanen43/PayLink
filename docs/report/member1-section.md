# Member 1: Accounts, Wallet, and Finance

## Design and implementation

Member 1's work provides account registration, guarded block/unblock, wallet
initialization, ledger-derived available/held balances, top-ups, audited wallet
operations, fee quoting, agent commission calculation, refund approval hooks,
and guarded daily-paid-total reporting. Wallet money movements use Decimal
values and ledger postings rather than a mutable balance column. Fee
calculations use fixed, percentage, and tiered strategies selected from
effective database rules; an active matching promotion wraps the selected
strategy and waives its result. The reporting helper does not enforce fraud
limits, and payment lifecycle/`COMPLETED` gating remains with the payment owner.

The shared ownership decision, exact service hooks, and the requirement to call
`confirmCharge` only after a payment is `COMPLETED` are documented in
[`docs/adr/003-data-ownership.md`](../adr/003-data-ownership.md). The strategy
implementation and its critique are in
[`docs/patterns/strategy.md`](../patterns/strategy.md).

## Test and coverage results

On 2026-12-18, `npm run test:cov -- --runInBand` passed **185 tests across 27
suites**; the seven PostgreSQL integration cases were skipped in that
database-independent run. Jest reported **91.63% statements, 91.02% lines,
73.99% branches**, and 90.90% functions for the configured source set.
`npm run test:cov:domain -- --runInBand` passed with **86.59% line coverage**
for accounts, wallet, fees, and audit. Its configured 71% line threshold
therefore passed; falling below the threshold fails Jest and the CI job.

The separate real PostgreSQL 16 run passed **7/7 integration tests** with
`npm run test:postgres`. The preceding live migration cycle also succeeded:
`npm run migration:run`, `npm run migration:revert`, then
`npm run migration:run`. These are local results; GitHub Actions results are
reported separately by the PR checks.

## Hard cases 3 and 4

| Case | Result and evidence |
|---|---|
| **#3: definitive failed payment releases its hold** | Passed against real PostgreSQL 16 in `tests/postgres-hard-cases.integration.spec.ts`, test `releases a rejected-payment hold and balances its wallet ledger entries`. It asserts `RELEASED`, available balance restored to 500.00 EGP, held balance zero, and zero net wallet ledger postings per balance bucket. This is a wallet-ledger rejection simulation with a `FAILED` payment row; it does **not** call the live AquaCo adapter. |
| **#4: concurrent wallet holds** | Passed against real PostgreSQL 16 in `tests/postgres-hard-cases.integration.spec.ts`, test `allows exactly one of two concurrent 352.50 holds against 500.00 on PostgreSQL`. With `Promise.allSettled`, exactly one hold fulfilled and one failed with `InsufficientFundsException`; final available/held amounts were 147.50/352.50 EGP and neither was negative. |

For case #3, a failed payment releases its active hold; it is not a
completed-payment `refund()` operation. The integration evidence should not be
presented as an end-to-end AquaCo test.

## AI assistance: hits and misses

The prompt log records useful outcomes: database-configured fee rules instead
of hard-coded policy, Decimal arithmetic instead of JavaScript `number`,
promotion wrapping instead of a separate fee calculation type, and explicit
rejection reasons for unsafe account and migration suggestions. AI-assisted
test-first work also surfaced missing behavior before implementation.

Corrections were necessary. The first ledger assertion omitted the release
transaction because it was linked by `hold_id`; the assertion was corrected to
include both payment- and hold-linked transactions. An early quote fixture was
ambiguous because it created multiple active rules for one service; it was
changed to use one rule. The current report also distinguishes the simulated
failed-payment ledger test from a real AquaCo integration.

## Remaining risks and handoffs

- Production fee and promotion seeds remain blocked until Member 2 supplies
  valid biller/service identifiers and the selected promotion window. The
  local test fixtures do not replace those production mappings.
- `WalletService.confirmCharge` does not itself inspect payment state. Member 3
  must enforce and test the `COMPLETED` precondition before calling it.
- The PostgreSQL workflow and self-hosted deployment job still require green
  GitHub checks and deployment-host secrets/configuration; local results do
  not establish that the hosted jobs have run. The documents and claims remain
  subject to teammate review.

