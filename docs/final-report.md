# PayLink — Phase 2 Final Report

## 1. Project Overview

PayLink is a bill-payment and digital-wallet backend developed as a university year-work project. It allows customers to pay electricity, water and mobile bills using their digital wallets.

The system integrates with multiple billers, applies service fees, manages agent commissions, performs fraud checks, and handles payment failures, duplicate requests, asynchronous callbacks and reconciliation.

The main objectives are financial correctness, reliable payment processing, modularity and extensibility.

### Technology Stack

| Component | Technology |
|---|---|
| Language | TypeScript |
| Backend framework | NestJS 10 |
| Database | PostgreSQL 16 |
| ORM | TypeORM |
| Monetary calculations | decimal.js |
| Validation | class-validator and class-transformer |
| API documentation | Swagger / OpenAPI |
| Testing | Jest |
| Containerization | Docker and Docker Compose |
| CI/CD | GitHub Actions |

## 2. System Architecture

PayLink uses a **Layered Modular Monolith** as its primary architecture. Business functionality is separated into modules with defined responsibilities and interfaces, while the core application runs as one backend application.

Notifications and Reconciliation have been evolved into an event-driven architecture using a PostgreSQL-backed transactional outbox, an event bus and a separate background worker.

This hybrid approach keeps the financial workflow synchronous where immediate consistency is required, while allowing notification delivery and reconciliation processing to happen asynchronously.

### Main Modules

| Module | Responsibility |
|---|---|
| Accounts and Wallet | Customer and agent accounts, verification levels, wallets, ledger entries, top-ups and refunds |
| Biller Catalog | Biller and service management, required input fields, amount limits and activation status |
| Payment Processing | Payment lifecycle, idempotency, payment orchestration and fraud integration |
| Biller Integration | Provider adapters, inquiry, payment requests, status queries and callback normalization |
| Fees and Commissions | Fee strategies, promotional rules and agent commissions |
| Fraud Checks | Blocked-account, velocity, amount-bound and daily-limit checks |
| Notifications | Payment notifications, delivery attempts and retry handling |
| Reconciliation | Settlement comparison, discrepancy reporting and proposed payment outcomes |
| Events | Transactional event outbox, subscriber jobs and background event processing |
| Audit | Financial and administrative audit records |

### Module Communication

Synchronous calls are used for core operations such as payment processing, wallet holds and biller communication.

Payment events are recorded in the database outbox in the same transaction as the associated payment changes. A separate worker claims subscriber jobs, invokes the relevant handlers and records successful or failed processing.

Failed jobs are retried according to the configured retry policy. Reconciliation results are returned to Payment Processing, which remains responsible for applying payment lifecycle changes and corresponding wallet operations.

The architecture decisions are documented in:

- `docs/adr/ADR-001-modular-monolith.md`
- `docs/adr/ADR-002-module-communication.md`
- `docs/adr/ADR-003-data-ownership.md`

The application uses one shared PostgreSQL database with logical ownership of module data. The ADRs explain the alternatives and the reasons for this decision.

## 3. Payment Processing and Financial Correctness

Payment Processing coordinates bill inquiry, fee calculation, fraud validation, wallet holds, biller requests and final payment outcomes.

### Payment Lifecycle

The implementation uses the State pattern to enforce the permitted payment transitions:

`INITIATED → FUNDS_HELD → SENT_TO_BILLER`

The biller outcome determines the next state:

- `COMPLETED`: the biller confirms the payment.
- `FAILED`: the biller definitively refuses the payment.
- `UNKNOWN`: the biller does not provide a definitive response before the timeout.
- `REJECTED`: the payment is rejected before being sent to the biller.
- `REFUNDED`: a failed payment's held funds are released.

Completed, Rejected and Refunded are final states.

Unknown payments are never refunded automatically. Their funds remain held until the system receives a definitive result through a callback, status query or reconciliation outcome.

### Idempotency and Concurrency

Payment requests use idempotency keys and request fingerprints to prevent duplicate charges. Repeated requests with the same key and same parameters return the original payment result. Reusing a key with different parameters is rejected.

Database locking and transactional wallet operations protect against simultaneous payments that would otherwise result in a negative balance.

### Fraud Checks

The Chain of Responsibility pattern separates the fraud rules:

- Blocked-account checks.
- Transaction velocity checks.
- Single-payment amount bounds.
- Daily payment limits.

The configured business rules include:

| Rule | Requirement |
|---|---|
| Basic daily limit | EGP 5,000 |
| Verified daily limit | EGP 30,000 |
| Minimum payment | EGP 5 |
| Maximum payment | EGP 10,000 |
| Velocity threshold | More than 5 payments within 60 seconds |
| Velocity block duration | 10 minutes |
| Biller timeout | 10 seconds |
| Unknown payment retries | Up to 3 attempts after 1, 5 and 15 minutes |

Money is handled using decimal arithmetic and database numeric columns rather than floating-point calculations.

## 4. Biller Integration

PayLink supports three mock biller providers with different protocols.

| Biller | Protocol | Main behavior |
|---|---|---|
| ElectroCo | REST / JSON | Signed API v2 requests, piaster conversion and payment status queries |
| AquaCo | SOAP-style XML over HTTP | XML communication, provider-specific response handling and overpayment rejection |
| TopUpNet | REST / JSON | Initial asynchronous acceptance, callbacks and payment status queries |

The Adapter and Factory patterns isolate provider-specific behavior from the rest of the application.

Provider responses are normalized into common payment results. Status queries use the original payment reference and do not submit a second payment request.

ElectroCo API v2 introduces changed field names, integer piaster amounts and request signing. These changes are isolated within the ElectroCo integration and its mock contract.

The mock biller contracts are project-owned testing interfaces; their exact endpoints and signing details are not claims about real external provider APIs.

### Asynchronous TopUpNet Processing

TopUpNet initially returns an accepted response. This is normalized as a pending result rather than immediate payment completion.

The PayLink callback endpoint receives the later success or failure result. Callback persistence and duplicate detection prevent the same callback from completing a payment or moving money twice.

Payment status queries provide an additional way to retrieve an existing payment outcome when a definitive callback or biller response is not available.

The mock servers retain payment statuses in memory, so their status history is lost when the corresponding mock server restarts. This is a limitation of the local demonstration environment.

## 5. Design Patterns

Five principal design patterns are applied to concrete problems in the system.

| Pattern | Problem addressed | Implementation |
|---|---|---|
| State | Preventing invalid payment lifecycle transitions | `src/payment-processing/domain/` |
| Chain of Responsibility | Running independent fraud checks | `src/payment-processing/fraud/` |
| Strategy | Supporting different fee calculation algorithms | `src/fees/strategies/` |
| Adapter | Hiding provider-specific communication protocols | `src/biller-integration/adapters/` |
| Factory | Selecting the correct biller service | `src/biller-integration/biller-adapter.factory.ts` |

The event architecture additionally uses the Observer and transactional Outbox approaches to decouple payment events from notification and reconciliation processing.

Implementation discussions, alternative approaches and critiques are maintained in `docs/patterns/`.

## 6. Notifications and Reconciliation

### Notifications

Notification processing is separated from the core payment transaction.

The event worker dispatches payment events to the Notifications handler. Failed notification deliveries are retried, and exhausted attempts are marked undelivered.

The local implementation uses simulated notification delivery rather than real external SMS, email or push providers.

### Reconciliation

Reconciliation compares payment records with settlement information supplied by a biller.

The comparison identifies missing payments, unexpected references, amount differences and status disagreements.

Reconciliation can propose outcomes for payments in Unknown. Payment Processing is responsible for applying those outcomes and coordinating any necessary wallet changes.

The consumer acknowledges a reconciliation result only after its application succeeds, allowing failed processing to be retried safely.

## 7. Testing and Verification

The project includes unit tests, service tests, API tests and PostgreSQL-backed integration tests.

### Latest Recorded Results

The following figures were obtained from the team's local verification run on 19 December 2026.

| Metric | Result |
|---|---:|
| Test suites passed | 43 / 43 |
| Tests passed | 337 |
| Failed tests | 0 |
| Skipped suites | 0 |
| Overall domain statement coverage | 91.61% |
| Overall domain branch coverage | 79.69% |
| Overall domain function coverage | 92.91% |
| Overall domain line coverage | 91.73% |
| Payment Processing line coverage | 98.43% |

Test-Driven Development Evidence

The Git history demonstrates test-first development for three features. Each sequence follows the Red–Green–Refactor workflow:

Feature

Red: tests first

Green: implementation

Refactor: cleanup

Biller creation 76603f3 a32106c fc2a133 Biller service management af1d7ca 991c599 d79b673

Fee-rule ambiguity validation 9e0a434 a5f9655 a56b1b

Evidence from the commit history:

Biller creation: Commit 76603f3 added 74 lines of tests before the implementation in a32106c. The subsequent refactor in fc2a133 decoupled the creation input from the database entity.

Biller service management: Commit af1d7ca added 203 lines of tests before implementation in 991c599. The refactoring commit d79b673 extracted amount-range validation into a separate domain validator and added focused validation tests.

Fee-rule ambiguity validation: Commit 9e0a434 added tests for ambiguous active fee rules before the implementation in a5f9655. The subsequent refactor in ba56b1b isolated the effective-date comparison.

These three sequences provide traceable evidence of test-first development, implementation and subsequent cleanup in the team's Git history. The work was contributed by multiple team members.
The required domain line-coverage threshold is 70%. The recorded overall domain coverage and Payment Processing coverage both exceed this requirement.

### Hard-Case Test Evidence

| Hard case | Test evidence |
|---|---|
| Duplicate payment request | `tests/payments.service.spec.ts` |
| ElectroCo timeout and Unknown payment | `tests/payments.service.spec.ts` |
| Bill payment refusal and hold release | `tests/payments.service.spec.ts` |
| Concurrent payments from one wallet | `tests/payments.service.spec.ts` |
| Notification provider failure and retries | `tests/notification.handler.spec.ts` |
| Duplicate TopUpNet callbacks | `tests/payments.async.spec.ts` |
| Settlement discrepancies | `tests/reconciliation.compare.spec.ts` and `tests/reconciliation-result.consumer.spec.ts` |
| Provider selection and extension | `tests/biller-adapter.factory.spec.ts` |

The automated tests also cover callback-versus-timeout concurrency, idempotency-key reuse, Unknown-state re-query behavior and wallet transaction safety.

### Local Mock Verification

The recorded mock smoke test produced successful checks for:

- ElectroCo API v2 request signing and piaster conversion.
- AquaCo SOAP-style inquiry.
- AquaCo overpayment rejection.
- TopUpNet asynchronous acceptance.
- ElectroCo's response exceeding the configured timeout.

The smoke-test output does not establish a complete Docker end-to-end TopUpNet callback delivery or ElectroCo status-recovery sequence. Those should not be claimed as demonstrated solely on the basis of the smoke-test results.
Test-Driven Development Evidence

The Git history demonstrates test-first development for three features. Each sequence follows the Red–Green–Refactor cycle:

Feature

Red: failing tests

Green: implementation

Refactor

Biller creation

76603f3

a32106c

fc2a133

Biller service management

af1d7ca

991c599

d79b673

Fee-rule ambiguity validation

9e0a434

a5f9655

ba56b1b

Evidence of the workflow:

Biller creation began with 74 lines of tests before the service and entity implementation. The subsequent refactor decoupled creation input from the persistence entity.

Biller service management began with 203 lines of tests. The implementation followed, then amount-range validation was extracted into a separate domain validator.

Fee-rule ambiguity validation began with tests covering ambiguous active fee rules. The implementation followed, and the effective-date comparison was subsequently isolated during refactoring.

These commits provide traceable evidence of test-first development, implementation and cleanup in the repository history.

### ElectroCo API v2 Change Request

The Phase 2 change request required PayLink to absorb ElectroCo's new API version, which introduced changed field names, amounts represented in piasters rather than pounds, and signed requests.

The implementation encapsulates these provider-specific changes within the Biller Integration boundary. `ElectroCoAdapter` translates PayLink's normalized requests into the ElectroCo v2 contract, converts EGP amounts to piasters, signs requests using HMAC-SHA256, and normalizes provider responses back into PayLink's common result format.

#### ElectroCo-specific files

The following six files were added after the Phase 1 baseline (`phase-1`, commit `1d84455`):

| File | Change |
|---|---|
| `src/biller-integration/adapters/electroco.adapter.ts` | ElectroCo v2 protocol, signing, field mapping and currency conversion |
| `src/biller-integration/services/electroco.service.ts` | ElectroCo provider service |
| `mock-billers/electroco/server.js` | Mock implementation of the ElectroCo v2 contract |
| `mock-billers/electroco/Dockerfile` | Docker configuration for the ElectroCo mock |
| `tests/electroco.adapter.spec.ts` | ElectroCo adapter tests |
| `tests/electroco.service.spec.ts` | ElectroCo service tests |

The comparison with the Phase 1 tag confirms that these six ElectroCo-specific files did not exist in the baseline. The common Biller Integration infrastructure (adapter interface, Factory, shared HTTP client, DTOs and other provider adapters) was introduced as part of the broader Phase 2 integration implementation and is shared across providers.

#### Isolation from other modules

Payment Processing and the other business modules use PayLink's normalized biller interfaces rather than constructing ElectroCo-specific HTTP requests. Consequently, ElectroCo's field names, piaster conversion and request-signing requirements are handled inside its adapter instead of being spread across payment, wallet, fee or account logic.

This demonstrates the intended adapter-based isolation: provider protocol changes are handled at the integration boundary while the rest of the application continues using the common PayLink contracts.

#### Verification

The ElectroCo mock contract smoke test verified:

- Signed inquiry requests and correct amount normalization.
- Signed payment requests and EGP-to-piaster conversion.
- Successful payment status normalized to `PAID`.
- Declined payment status normalized to `REFUSED`.
- Unknown references normalized to `UNAVAILABLE`.
- A delayed 12-second provider response correctly triggering the configured timeout.

All these checks passed against the local ElectroCo mock.

## 8. CI/CD and Local Deployment

The project includes GitHub Actions workflows for repository checks, dependency installation, linting, compilation, automated tests, domain coverage and Docker-based health verification.

The application is containerized using Docker and Docker Compose. The local full stack includes:

- PayLink API.
- PostgreSQL 16.
- Background event worker.
- ElectroCo mock.
- AquaCo mock.
- TopUpNet mock.

The team successfully rebuilt and started these services using the main Compose file and the biller overlay. The API and worker reported healthy container status.

The deployment rollback script is provided in `scripts/rollback-app.ps1`. It supports application-image rollback but does not reverse database migrations or restore database contents. The rollback procedure still requires an actual execution test before it can be described as verified.

## 9. Deployment Options Comparison

| Consideration | Local Docker Compose | Virtual Machine | Managed Container Service |
|---|---|---|---|
| Cost | Low additional infrastructure cost when using an existing machine | VM and storage costs | Usually higher managed-service cost |
| Scaling | Mainly manual and machine-limited | Manual scaling or additional instances | Supports managed scaling options |
| Operations | Team manages Docker and database | Team manages OS, networking and containers | Provider manages more infrastructure |
| Availability | Depends on the local machine | Depends on VM configuration and backups | Can provide managed availability options |
| Control | High local control | High infrastructure control | Less infrastructure control |
| Suitability | Development, testing and demonstration | Small controlled deployments | Larger production deployments |

Local Docker Compose was selected for development and demonstration because it provides a reproducible environment without requiring cloud infrastructure.

A VM would provide a straightforward next deployment step with greater control but more operational responsibility. A managed container service would be more suitable for a larger deployment requiring managed scaling and availability, at the cost of additional configuration and service charges.

These are qualitative deployment comparisons; no measured cloud cost estimate or production load benchmark is claimed.

## 10. Team Contributions

| Member | Assigned area | Main implementation evidence |
|---|---|---|
| Member 1 | Accounts, Wallet, Fees and Commissions | `src/accounts/`, `src/wallet/`, `src/fees/` |
| Member 2 | Biller Catalog and Biller Integration | `src/biller-catalog/`, `src/biller-integration/`, ElectroCo API v2 and mock billers |
| Member 3 | Payment Processing and Fraud | `src/payment-processing/`, payment lifecycle, idempotency, fraud rules and payment tests |
| Member 4 | Notifications and Reconciliation | `src/notifications/`, `src/reconciliation/`, `src/events/` and the event worker |

The contribution allocation reflects the team's assigned responsibilities. Individual commit history and pull requests provide the implementation record.

## 11. AI Use and Engineering Lessons

AI tools were used throughout requirements analysis, architecture design, implementation, test development, debugging, refactoring and documentation.

The project maintained an AI prompt log in `docs/prompt-log.md` and implementation reviews in `docs/patterns/`.

The team did not accept every AI-generated suggestion automatically. Suggestions were corrected or rejected when they conflicted with the project brief, introduced unsafe financial behavior, assumed provider contracts that were not specified, or failed tests.

Examples include correcting invalid diagram syntax, rejecting hard-coded business rules, avoiding floating-point money calculations, and preserving held funds when payment outcomes were uncertain.

Some original prompt metadata and complete implementation prompts were not retained. Any reconstructed review prompts are identified as such rather than presented as verbatim historical interactions.

The main engineering lesson was that AI-generated code still requires human review, integration testing, database verification and a clear understanding of financial correctness.

## 12. Known Limitations and Future Improvements

The current implementation is intended for academic demonstration and local testing. The following limitations remain relevant:

1. Mock biller status maps use in-memory storage and do not survive mock-server restarts.
2. The notification provider is simulated and requires integration with real delivery services for production use.
3. Full end-to-end callback delivery and status recovery should be verified using the running Compose stack.
4. AquaCo XML parsing should use a dedicated XML parser for more complex production contracts.
5. Performance should be benchmarked against the target of 100 payments per second for one minute.
6. Support block/unblock API integration and dynamic administrative limit updates require further verification.
7. A production deployment would need durable provider records, operational monitoring, database backup and recovery procedures, and security review.

These limitations do not change the recorded automated test results, but they define the boundary between the academic mock environment and a production financial platform.

## 13. Conclusion

PayLink implements a modular backend for wallet-funded bill payments, with support for multiple biller protocols, fee calculation, fraud checks, payment lifecycle management, asynchronous callbacks, notifications and reconciliation.

The implementation applies five principal design patterns and evolves Notifications and Reconciliation through an event-driven architecture using a PostgreSQL-backed outbox and worker.

The latest recorded verification achieved 337 passing tests, 91.73% overall domain line coverage and 98.43% Payment Processing line coverage.

The project demonstrates the importance of idempotency, transactional wallet operations, explicit payment states, reliable asynchronous processing and critical evaluation of AI-generated engineering solutions.