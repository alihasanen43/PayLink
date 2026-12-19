# ADR 003: Data Ownership and Financial-operation Hooks

- **Status:** Proposed; pending team review
- **Decision owner:** Member 1
- **Date:** 2026-12-18

## Context

PayLink is implemented as a NestJS modular monolith backed by one PostgreSQL
`DataSource` (`src/database/database.module.ts`,
`src/database/data-source.ts`). The schema has relationships across domains:
fee rules reference biller services, promotions reference billers, and wallet
operations read payment and refund-request data. Wallet postings and their audit
records are written inside a database transaction.

The project is split among members by domain. A shared database must preserve
those boundaries: each domain owner changes its own schema and writes its own
tables; other domains coordinate schema changes and use published service hooks
for business operations. Foreign keys and cross-domain reads remain useful for
referential integrity and quote/settlement calculations, but do not grant
permission to create or update another member's data.

## Options considered

### Option 1: Shared PostgreSQL database with table/domain ownership

Each member owns the migrations and writes for their assigned tables. Other
modules use service contracts for business operations and may read shared
records when required by a documented use case.

- **Advantages:** Matches the existing single-`DataSource` application;
  supports PostgreSQL foreign keys and atomic wallet/ledger/audit transactions;
  avoids operating multiple databases.
- **Trade-offs:** Schema changes require coordination; direct cross-domain SQL
  can couple modules; one database outage affects every domain.

### Option 2: Separate database or schema for each member's domain

Each member owns an isolated database/schema and exposes all cross-domain access
through APIs or messaging.

- **Advantages:** Stronger physical isolation and independently managed
  migrations.
- **Trade-offs:** Cross-domain operations require distributed calls or
  synchronization; foreign keys and a single transaction spanning wallet,
  ledger, audit, and commission data are no longer available across databases;
  operational and integration-test complexity increases.

### Option 3: Shared database with unrestricted cross-domain writes

Any module may modify any table when convenient.

- **Advantages:** Few short-term coordination steps.
- **Trade-offs:** Ownership becomes unclear, invariants can be bypassed, and
  migrations or behavior changes can silently break another member's feature.
  This does not provide a reliable audit trail of responsibility.

## Decision

Use **Option 1: one shared PostgreSQL database with domain/table ownership**.
The ownership below reflects the project assignment and is a coordination
contract, not a claim that every listed domain is already complete.

| Owner | Tables and responsibilities |
|---|---|
| Member 1 | Accounts and verification; wallets, holds, ledger, top-ups and audit; `fee_rule`, `promotion`, `commission_rule` and commission settlement |
| Member 2 | Biller catalog, including `biller`, `service`, `biller_service` and service input fields |
| Member 3 | Payment lifecycle/orchestration and fraud/limit configuration |
| Member 4 | Notifications and reconciliation/settlement |

An owning member authors and changes the migrations and writes for its tables.
Other members must not seed or mutate an owner's operational data without an
agreed handoff. For example, Member 1's fee configuration may reference
Member 2's `biller_service` and `biller` rows, but Member 1 does not create
those rows. Cross-domain operations use the hooks below rather than duplicating
wallet logic.

### Financial-operation contract

The payment owner is responsible for payment state transitions. **Call
`WalletService.confirmCharge` only after the payment state is `COMPLETED`.**
Never call it while the payment is `PENDING`, `UNKNOWN`, or failed. The current
method validates and finalizes an active hold but does not itself verify the
payment state; this is therefore a caller/orchestration invariant that must be
preserved and tested by the payment owner.

The Member 1 hooks available to orchestration are:

```ts
// src/wallet/wallet.service.ts
async requestRefund(
  paymentId: string,
  customerUserId: string,
  requestedAmount: Decimal | string,
  reason: string,
): Promise<RefundRequestSummary>

async hold(
  paymentId: string,
  amount: Decimal | string,
  operationKey: string,
): Promise<WalletHold>

async release(
  holdId: string,
  operationKey: string,
): Promise<WalletTransaction>

async confirmCharge(
  holdId: string,
  feeAmount: Decimal | string,
  operationKey: string,
): Promise<WalletTransaction>

async refund(
  refundRequestId: string,
  operationKey: string,
): Promise<WalletTransaction>

async getDailyPaidTotal(walletId: string, date: Date): Promise<Decimal>

// src/fees/commission.service.ts
async calculateForPayment(
  paymentId: string,
  serviceFeeAmount: Decimal,
  effectiveAt: Date,
  manager: EntityManager,
): Promise<CommissionCalculation | null>

async record(
  manager: EntityManager,
  paymentId: string,
  calculation: CommissionCalculation,
  creditedAt: Date,
): Promise<Commission>
```

`confirmCharge` invokes commission calculation and recording within its
transaction when the payment is eligible for an agent commission. The
orchestrator should call the wallet hook; it should not separately credit a
commission. `refund` accepts an approved refund-request ID, not a payment ID.
`hold` reserves funds, and a terminal failed/rejected payment should release its
hold; an `UNKNOWN` outcome must remain held pending resolution.

`requestRefund` does not independently validate the payment lifecycle or
completion state. The payment owner must enforce refund eligibility before
calling or exposing that hook. `getDailyPaidTotal` is reporting data only; it
does not enforce single-payment or daily fraud limits, which remain Member 3's
responsibility.

## Consequences

- A member can evolve its domain without another member directly writing its
  tables, while shared PostgreSQL constraints preserve referential integrity.
- Cross-domain migrations and any change to a shared contract require
  coordination and review by the owning member.
- Member 1 cannot provide production fee rules until Member 2's biller/service
  identifiers exist. Test fixtures may create their own isolated catalog rows.
- Wallet, ledger, audit, and commission postings can share a database
  transaction. Payment-state orchestration remains a separate responsibility;
  callers must enforce the `COMPLETED` precondition before `confirmCharge`.
- The current `confirmCharge` implementation does not check payment state. The
  payment owner must enforce the precondition in orchestration and cover it with
  an integration test; a future shared transaction/state-aware contract should
  be considered if atomic state-plus-settlement behavior is required.

