# Payment Processing module (Member 3)

Owner: Member 3. Code: `src/payment-processing/`. Tests: `tests/payment-state.spec.ts`, `tests/fraud-chain.spec.ts`,
`tests/payments.service.spec.ts`, `tests/payments.async.spec.ts`, `tests/payment-api.spec.ts`, and the end-to-end script
`scripts/payment-e2e-smoke.cjs`.

## What it does

`POST /payments` runs the steps of the brief's section 2.2 for one payment:

1. Validate the request and the biller service; quote the fee (Fees module).
2. In one database transaction, under a per-customer lock: claim the idempotency key, create the payment in `INITIATED`,
   write the first history row, run the fraud chain. A failing rule moves the payment to `REJECTED` in the same transaction.
3. Hold the total (bill + fee) in the wallet (Wallet module). Not enough money gives `REJECTED` (`INSUFFICIENT_FUNDS`).
4. Move to `FUNDS_HELD`, then `SENT_TO_BILLER` (saved *before* the biller is called), then call the biller with a 10 s timeout.
5. Apply the result through one idempotent operation, `PaymentsService.applyBillerOutcome`:
   confirm charge and `COMPLETED`, or `FAILED`, release the hold, `REFUNDED`, or no answer and `UNKNOWN`.

| Endpoint | Purpose |
|---|---|
| `POST /payments` (header `Idempotency-Key`) | Pay a bill. 201 new, 200 replay, 409 key reused with different data |
| `POST /payments/inquiry` | Bill amount, fee and total before paying (FR-8) |
| `GET /payments/:reference` | Payment with full state history (support, FR-20) |
| `POST /callbacks/topupnet` | TopUpNet asynchronous result; duplicates ignored (FR-14) |

## Design patterns used here

| Pattern | Where | Why |
|---|---|---|
| State | `domain/payment-state.ts` | Only the transitions in section 2.5 can happen; each state object knows its own transitions |
| Chain of Responsibility | `fraud/fraud-chain.ts` | Blocked account, velocity, amount bounds and daily limit are separate rules; a new rule is one class |
| Command | `requery.service.ts` (`RequeryPaymentCommand`) | A scheduled re-query is an object that can be stored, run once and logged |
| Observer / outbox | `payment-event-bus.ts` and `src/events/event-bus.service.ts` | Local observer notifications remain available; durable, versioned `payment.updated` events feed Notifications and Reconciliation through the PostgreSQL outbox |

Short write-ups with the AI critique are in `docs/patterns/`.

## Business rules and where they are configured

All values come from environment variables (see `.env.example`), loaded by `config/payment-rules.config.ts`. Defaults follow brief section 2.6.

## Decisions taken on open questions (need team confirmation)

| Question | Decision implemented |
|---|---|
| Q-03 / Q-14 daily total | Sum of **bill amounts** of payments created since the start of the business day (Cairo time), in every state except `REJECTED`, `FAILED`, `REFUNDED`. Payments in progress count |
| Q-28 concurrent limit | The payment row is inserted before the check, under `pg_advisory_xact_lock` on the customer, so two simultaneous payments cannot both pass |
| Q-44 limit basis | Limits apply to the bill amount, not the fee |
| Q-15 idempotency scope | Unique per customer + operation (`PAY_BILL`) + key. Kept forever |
| Q-16 key reuse with other data | HTTP 409, nothing created |
| Q-19 meaning of "re-query" | A status question about the original reference. The charge is never re-sent |
| Q-20 retry timing | After 1, 5 and 15 minutes counted from the moment the payment became `UNKNOWN` |
| Q-22 callback authentication | Shared secret in header `X-Callback-Token` when `TOPUPNET_CALLBACK_SECRET` is set. Unknown references are stored and ignored |
| Q-23 contradictory callback | Stored and logged as `CONFLICT_FLAGGED`; state and money are not changed |
| Q-24 callback window | `SENT_TO_BILLER` after "accepted"; after `PAYMENT_CALLBACK_WINDOW_MINUTES` (10) without a callback it becomes `UNKNOWN` and joins the re-query schedule |
| Velocity | The 6th payment inside 60 s is rejected and the account is blocked for 10 min. Rejected attempts count as payments for the window |
| Failed payments | `FAILED` is recorded (and notified), then the hold is released and the payment becomes `REFUNDED` straight away |
| `UNKNOWN` | Never refunded automatically; the hold stays until a confirmed result |

## Deviations from the Phase 1 ERD

- `payment.customer_inputs` (jsonb) replaces `PAYMENT_INPUT_VALUE`.
- `IDEMPOTENCY_RECORD` has no `stored_result`: a repeat returns the payment's current state, which is always fresher than a stored copy.
- `PAYMENT_LIMIT_CONFIG` and `PAYMENT_RULE_CONFIG` tables are not created; values are environment configuration ("configuration, not code").
- `ACCOUNT_BLOCK` is created by the Payment Processing migration because the velocity rule writes it. ADR-003 gives the table to Accounts: Member 1 should own the block/unblock endpoints (FR-21) and may move the table definition.
- `payment.idempotency_record_id` is nullable (the ERD says not null) so the migration can run on a database that already holds payments.

## Hard cases covered by automated tests

| Case | Test |
|---|---|
| 1 Duplicate request | `payments.service.spec.ts` HC1 (sequential and simultaneous) |
| 2 ElectroCo 12 s | `payments.service.spec.ts` HC2; end to end with the real mock (`SLOW-12S`) |
| 3 AquaCo refusal | `payments.service.spec.ts` HC3; end to end |
| 4 Concurrent wallet payments | `payments.service.spec.ts` HC4 |
| 6 Duplicate TopUpNet callback | `payments.async.spec.ts` HC6 (sequential and simultaneous); end to end with `TOPUPNET_DUPLICATE_CALLBACKS=true` |
| Support block integration | `payments.service.spec.ts`: a `SUPPORT` row blocks a payment, and setting `lifted_at` permits a new payment (this verifies the fraud reader, not a Member 1 HTTP endpoint) |
| Callback/timeout race | `payments.async.spec.ts`: callback settlement is paused while callback-window expiry tries to lock the same payment; final state and ledger must be completed/charged exactly once |

Cases 5, 7 and 8 belong to Members 4 and 2. Case 5 is handled by the durable outbox: notification delivery is performed by the separate worker and cannot roll back a committed payment. The notification-provider retry test is in `tests/notification.handler.spec.ts`.

## Hand-offs to teammates

- **Member 4 (Notifications):** integrated through `EventBus.publishPayment`. Payment state snapshots are written to the outbox in the same transaction as the payment state change; the worker delivers completed and refunded/failed notifications and updates reconciliation projections. The local `PaymentEventBus` is retained for in-process observers and tests, not as the durable cross-module channel.
- **Member 4 (Reconciliation):** integrated through the `ReconciliationResultConsumer`. It polls unacknowledged `reconciliation.result` events, applies `RECEIVED` / `NOT_RECEIVED` through `PaymentsService.applyBillerOutcome`, and acknowledges only after the payment operation succeeds. Replays are safe because state changes and wallet operations are guarded. Settlement mismatches for non-Unknown payments remain discrepancies, not payment-state updates.
- **Member 2 (Biller Integration):** status-query support is not present in the adapters or mocks in this snapshot. `PaymentProcessingModule` binds `BILLER_STATUS_PORT` to `UnavailableBillerStatus`, so real re-querying cannot resolve payment status yet. Agree the biller-specific status API contract first, then add adapter/mock implementations and bind a concrete `BillerStatusPort`.
- **Member 1 (Accounts):** the current Accounts module provides registration, guarded agent creation and verification, but does not expose support block/unblock routes for `account_block`. The fraud reader checks active rows directly in PostgreSQL. The support workflow remains a cross-member dependency; do not treat the direct SQL integration test as proof that the Accounts HTTP endpoints exist.

## Known limits

- `customerInputs` are passed to the biller as given; required-field validation from the catalog (FR-7) is not repeated here.
- Timestamps are stored without time zone using the Node process clock; run all instances with the same TZ (the containers use UTC).
- Deleting a callback row after a processing error means a redelivery is processed again; this is intentional.

## Completion review and cross-member integration status (2026-12-18)

This section records what is present in the supplied repository snapshot and separates Member 3 code from dependencies owned by other members.

### Unknown-state re-query: framework present, biller adapter not yet connected

`RequeryService` persists the configured attempts (1, 5 and 15 minutes), claims each attempt once, queries the original payment reference, and resolves a definitive `PAID` or `REFUSED` answer through `PaymentsService.applyBillerOutcome`. Its PostgreSQL integration tests use a `BillerStatusPort` test double to exercise those outcomes.

The running Nest module still binds `BILLER_STATUS_PORT` to `UnavailableBillerStatus`. Consequently, a real deployment cannot retrieve a definitive status through this port yet. The supplied brief does not specify a TopUpNet status-query route, HTTP method, authentication scheme, or response schema, and the current TopUpNet mock only implements `POST /payments` plus asynchronous callbacks. Those details must be agreed with Member 2 before implementing a real adapter. Required hand-off: define the status-query contract for each biller that can produce `UNKNOWN`; query the original payment/external reference without creating another charge; normalize paid/refused/pending/unavailable results; add mock-server and adapter contract tests; then bind the concrete provider instead of `UnavailableBillerStatus`.

### Support account block/unblock: fraud reader present, Accounts workflow absent in this snapshot

The Payment Processing migration creates `account_block` with `block_source` values `VELOCITY_RULE` and `SUPPORT`, plus `created_by_user_id`, `lifted_by_user_id`, `blocked_until`, and `lifted_at`. The fraud-chain reader treats a row as active when `lifted_at IS NULL` and `blocked_until` is null or in the future. Velocity checks create `VELOCITY_RULE` rows.

The current repository has an Accounts module, controller, service, and guarded agent/verification endpoints, but no support block/unblock route that writes or lifts `SUPPORT` rows in `account_block`. Therefore manual support blocking is not integrated in this snapshot. Member 1's hand-off is to create a `SUPPORT` row with the actor, reason, and optional expiry when blocking, and set `lifted_at` and `lifted_by_user_id` when lifting; integration tests should prove a support block prevents payment and a lifted/expired block no longer does.

### Callback-versus-timeout race correction

Biller outcome application and callback-window expiry now lock the payment row with `SELECT ... FOR UPDATE`. Wallet `confirmCharge` and `release` accept the current transaction manager, so ledger posting and the payment state change commit or roll back together. Unknown-state retry records and durable payment outbox records are inserted in the same transaction as the state transition. The in-process observer notification is emitted after commit. A PostgreSQL integration regression test was added for a success callback racing with callback-window expiry.

The new regression test and the rest of CI still require execution in the repository's PostgreSQL-backed CI environment; they have not been run in this review environment.


### Integration with the current application

The consolidated app keeps Member 1's Accounts module, Member 2's Biller Catalog/Integration modules, and Member 4's Events, Notifications and Reconciliation modules. `PaymentProcessingModule` is registered alongside them. Payment snapshots use the current PostgreSQL `EventBus` outbox, and reconciliation results are consumed by `ReconciliationResultConsumer`. The Payment Processing migration has a distinct timestamp (`1797521300000`) because Member 4 already uses `1797521200000`; both migrations are registered, with the events migration preceding Payment Processing.

`BILLER_STATUS_PORT` still resolves to `UnavailableBillerStatus`. No real status-query API has been invented: the brief and supplied mock do not define its endpoint or response contract. Member 2 must supply that contract before the adapter can be completed. Manual support block/unblock endpoints are also still absent from the current Accounts module; the fraud reader and `account_block` table are present, but the UI/API workflow remains a Member 1 dependency.
