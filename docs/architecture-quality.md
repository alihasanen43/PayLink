# Architecture Quality Analysis

## 1. Architecture overview

PayLink uses a layered modular monolith for its main API, with a separate worker process for asynchronous Notifications and Reconciliation tasks.

The application is divided into modules with clear responsibilities:

- **Accounts:** customer and agent account operations.
- **Wallet:** balances, holds and ledger transactions.
- **Biller Catalog:** biller and service information, including required input fields.
- **Biller Integration:** provider-specific adapters for ElectroCo, AquaCo and TopUpNet.
- **Payment Processing:** payment lifecycle, fraud checks, idempotency and biller outcomes.
- **Notifications:** customer notification records and delivery attempts.
- **Reconciliation:** settlement-file comparison and discrepancy resolution.

PostgreSQL is the shared persistence layer. A transactional outbox stores events and subscriber jobs so that payment changes can be delivered to the worker without relying on an in-memory message alone.

The architecture, communication and data ownership decisions are documented in ADR-001, ADR-002 and ADR-003.

## 2. Performance

Payment processing performs validation, fraud checks, wallet operations and the biller request before returning a definitive synchronous result or an `UNKNOWN` state. The biller request has a configured timeout, so a slow provider can increase the response time of the payment endpoint.

Notification delivery and settlement comparison are moved out of the synchronous payment request. Payment changes are written to the outbox in the same database transaction as the payment update. The separate worker claims available jobs using PostgreSQL row locks and processes them asynchronously.

This reduces the work required in the payment response path, but it does not eliminate the cost of the biller request or database operations.

**Limitations:** reconciliation currently loads the relevant payment snapshots and settlement records into memory. Large settlement files may require batching or pagination. Queue latency depends on the polling interval and backlog. No load test or benchmark has established a throughput target such as 100 payments per second; that figure should not be claimed as measured performance.

## 3. Availability and fault tolerance

The API and worker run in separate Docker containers. If the worker stops, pending jobs remain stored in PostgreSQL and can be processed when the worker becomes available again.

Worker leases allow interrupted jobs to be reclaimed after their processing lease expires. Failed jobs are retried with increasing delays, up to four attempts in total.

The system uses at-least-once event delivery, not exactly-once delivery. Duplicate processing is controlled using event keys, notification idempotency records, payment-state guards and wallet operation keys.

PostgreSQL remains a shared dependency for the API and worker. If the database is unavailable, neither component can reliably process persisted work. Production availability therefore requires database monitoring, backups, recovery procedures and appropriate deployment redundancy.

The Docker Compose health checks verify service health, including the worker heartbeat. They do not establish production high availability or prove database disaster recovery.

## 4. Reliability and data consistency

The transactional outbox is the main consistency mechanism between payment processing and the asynchronous modules.

When a payment state changes, the payment update and its event record are committed in the same database transaction. This avoids committing a payment update while silently losing the event needed by another module.

The design also protects financial operations:

- Payment-state transitions are validated by the State pattern.
- Idempotency keys prevent duplicate payment requests.
- Wallet holds, confirmations and releases are guarded against duplicate application.
- Biller callbacks, direct status re-queries and reconciliation results use the same payment-outcome application operation.
- Reconciliation results are acknowledged only after Payment Processing successfully applies them.

Reconciliation does not directly change payment states or wallet balances. It publishes a proposed result, leaving Payment Processing as the owner of payment outcomes and financial postings.

These measures improve consistency across retries and concurrent operations, but they do not replace database backups, operational monitoring or recovery testing.

## 5. Modifiability

The modular structure isolates business responsibilities and reduces unnecessary coupling.

Biller-specific communication is separated behind a common adapter interface and Factory pattern. Adding or changing a provider can therefore be handled primarily within its adapter and configuration rather than by rewriting payment-processing logic.

The event bus separates payment publication from notification and reconciliation consumers. New consumers can be added without requiring Payment Processing to call each consumer directly.

The State pattern centralizes allowed payment transitions. The Chain of Responsibility pattern keeps fraud rules separate. Strategy implementations allow individual notification or provider behaviors to be changed behind their interfaces.

Changes to shared event fields or payment contracts still require coordination between the publishing module and its consumers. The architecture reduces coupling but does not remove integration responsibilities.

## 6. Testability

The application has automated tests for payment-state transitions, fraud rules, wallet operations, idempotency, biller adapters, callback handling, outbox processing, worker retries, notification delivery behavior and settlement comparison.

The latest team-reported verification on 19 December 2026 was:

| Check | Reported result |
|---|---|
| Full Jest test suite | 43 suites passed |
| Automated tests | 337 passed |
| Domain line coverage | 91.73% |
| Payment Processing line coverage | 98.43% |
| Build | Passed |
| Lint | Passed |

The reported domain line coverage exceeds the 70% minimum required by the brief.

These are automated test and build results, not evidence of production performance. Unit tests and test doubles verify individual behaviors, while full integration demonstrations are still needed to establish that every external-provider and cross-module scenario works together.

## 7. Verification and remaining limitations

The API, database and worker are configured to run through Docker Compose. The worker container was reported healthy after the worker-job handling fix, and the full test, build and lint commands were reported successful.

The main limitations requiring further verification are:

- No measured load test has established the system's maximum throughput or queue-processing capacity.
- The local notification provider simulates delivery; external SMS, email and push integrations are not established.
- Push-token propagation is not fully integrated.
- Provider status-query adapter tests and a successful end-to-end status-recovery demonstration remain to be added.
- The reconciliation worker and payment-result consumer have automated tests, but a full demonstration should show a settlement file producing a result that is successfully applied to a real persisted payment.
- Database backup restoration, production failover and rollback procedures have not been demonstrated.

## 8. Overall assessment

The selected architecture provides a practical balance between modularity and implementation complexity for the Phase 2 system. The modular monolith keeps the main business logic in one deployable API, while the outbox and separate worker provide asynchronous processing for Notifications and Reconciliation.

The strongest quality characteristics are modularity, testability and protection against duplicate financial operations. The main areas for improvement are performance measurement, external-provider integration, operational recovery and larger-scale reconciliation processing.

The architecture should therefore be considered functionally implemented and tested at the reported unit/integration level, but not yet performance-benchmarked or production-hardened.