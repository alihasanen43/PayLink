# ADR-002: How PayLink Modules Communicate

- **Status:** Proposed — pending team review
- **Date:** 2026-12-18
- **Decision owners:** PayLink development team
- **Related decision:** ADR-001

## Context

The project brief requires at least Notifications and Reconciliation to evolve toward an **event-driven or service-based style**. It specifically allows a message broker, an event bus, or an equivalent service split, and says the components must run in Docker Compose (Project Brief, Phase 2 deliverable 4).

Some PayLink actions need an answer immediately. For example, Payment Processing needs to know whether Wallet placed a hold or whether a biller returned a result. Other work, like sending an SMS or processing a settlement file, can happen separately and should not delay the payment.

## Options we considered

| Option | How it works | Main trade-off |
|---|---|---|
| **Synchronous calls only** | One module calls another and waits for the result. | Simple for immediate answers, but creates direct runtime dependency and is not enough for the required event-driven evolution. |
| **Asynchronous events / publish-subscribe only** | A module publishes an event and other modules handle it later. | Reduces direct dependency, but adds delays, retries and duplicate-message handling. It is not suitable for every step of a payment. |
| **Hybrid approach** | Use synchronous calls for immediate results and events for work that can happen later. | Fits both needs, but team must support both communication styles. |

## Decision

We choose the **hybrid approach**.

### Synchronous calls

We use a module's public service when the caller needs an answer before continuing. here are some examples:

- 'Payment Processing' asks 'Wallet' to place or release a hold.
- 'Payment Processing' requests a fee calculation.
- 'Payment Processing' asks 'Biller Integration' to contact a 'biller' and return the result.
- A module requests an audit record through the 'Audit service'.

Modules use public services, not access or change another module's repositories directly.

### Events and publish-subscribe

We use events for work that can happen after the main operation, for example:

- A completed or failed payment can trigger a notification.
- A settlement file arriving can trigger reconciliation.
- A reconciliation discrepancy can trigger support follow-up.

Notifications and Reconciliation are the main parts that will use this style (as instructed in the brief) as they evolve into separate services. A notification provider being down must not undo or block a successful payment.

Messages can be delivered more than once, so consumers must handle duplicates safely, we also need a reliable way to save and publish events and to retry messages that fail.

## Implementation

PostgreSQL stores an outbox and a job per subscriber. The app publishes events
and a separate Compose worker processes notification and reconciliation jobs.
The publisher can use the owning transaction's manager. Jobs use leases and
retry up to four attempts including the initial attempt. Exhausted jobs remain
failed for investigation. Consumers use stable event keys and payment versions.

Payment Processing publishes versioned `payment.updated` snapshots through
`EventBus.publishPayment` using the payment transaction's manager. Reconciliation
maintains its own projection and emits `reconciliation.result` candidates into
the outbox. `ReconciliationResultConsumer` reads unacknowledged candidates,
applies them through `PaymentsService.applyBillerOutcome` (which coordinates the
payment state and Wallet ledger in one transaction), and acknowledges each
result only after that operation succeeds. An unacknowledged result is retried
on a later poll. The real biller status-query adapter remains a separate
Member 2 dependency; it is not specified by the supplied biller mock contract.

The notification provider is a local simulator. External delivery adapters
and provider-side idempotency remain future integration work. The worker is
at-least-once and providers must honor the supplied idempotency key to prevent
a repeat send after a crash.
