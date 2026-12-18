# PayLink Phase 2 final report draft

## System and architecture

PayLink is a NestJS and PostgreSQL backend for wallet-funded bill payments.
The API is divided into feature modules. Notifications and Reconciliation
run through a separate event worker. ADR-001, ADR-002 and ADR-003 explain
the architecture, communication and data ownership decisions.
The quality analysis is in docs/architecture-quality.md.

## Member contributions

| Member | Area | Final evidence |
|---|---|---|
| 1 | Accounts, Wallet, Fees and Commissions | Member 1 to supply summary and test evidence |
| 2 | Biller Catalog and Integration | See docs/biller-integration.md; add deployment comparison |
| 3 | Payment Processing and Fraud | Member 3 to supply implementation and TDD evidence |
| 4 | Notifications, Reconciliation and Architecture | See docs/notifications-reconciliation.md and ADR-002 |

## Patterns

| Pattern | Location |
|---|---|
| Strategy | src/fees/strategies |
| Adapter and Factory | src/biller-integration |
| State | `src/payment-processing/domain/payment-state.ts` and its exhaustive transition tests |
| Chain of Responsibility | `src/payment-processing/fraud/fraud-chain.ts` and its independent rule tests |
| Observer / transactional outbox | `src/events/event-bus.service.ts`, notification/reconciliation handlers, and `ReconciliationResultConsumer` |

Add each team's actual refactoring prompt, answer, critique and final code
references before submission. Review the pattern count with the team.

## Verification

The recorded 18 December 2026 baseline run passed the local build and lint,
with 28 Jest suites and 169 tests passing and 91.81% line coverage for the
then-configured domain scope. That run was recorded before Payment Processing
was merged into this checkout, so it is historical evidence only. Rerun lint,
build, the full Jest suite, domain coverage, and the PostgreSQL-backed Compose
workflow against the consolidated project before submission. The notification
provider is simulated.

Add genuine TDD commit references, the eight hard-case test references,
the ElectroCo change list, and final Compose and rollback results here.

## Deployment and demonstration

The local deployment and image rollback procedure are in docs/member-4-plan.md.
Compose and rollback still need execution on a machine with Docker.
Collect the team demo segments covering the API, payment flow, notification
retry, settlement differences and deployment health. Keep the final video
within eight minutes.

## Submission checklist

* Verify payment-event publication and reconciliation-result consumption end to end with Member 3.
* Collect each member's section, prompt-log entries and review evidence.
* Run the complete pipeline and record the actual results.
* Export the reviewed report as a PDF of at most 15 pages.
* Tag the final verified commit and upload the report and demo to the course page.
