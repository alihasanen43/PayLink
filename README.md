# PayLink

PayLink is a bill-payment and digital-wallet backend developed as a university year-work project. It allows customers to pay electricity, water and mobile bills through a wallet, while supporting transaction fees, agent commissions, fraud checks, asynchronous callbacks and payment reconciliation.

## 1. Technology Stack

- **Language:** TypeScript
- **Framework:** NestJS
- **Database:** PostgreSQL 16
- **ORM:** TypeORM
- **Monetary calculations:** decimal.js
- **Validation:** class-validator and class-transformer
- **API documentation:** Swagger / OpenAPI
- **Testing:** Jest
- **Deployment:** Docker and Docker Compose
- **CI/CD:** GitHub Actions

## 2. Main Modules

| Module | Responsibility |
|---|---|
| Accounts and Wallet | Customer and agent accounts, verification, wallets, ledger entries and top-ups |
| Biller Catalog | Billers, services, input fields and service amount limits |
| Payment Processing | Payment lifecycle, idempotency, payment orchestration and fraud checks |
| Biller Integration | Provider adapters, bill inquiries, payments, status queries and callback normalization |
| Fees and Commissions | Fixed, percentage, tiered and promotional fees, and agent commissions |
| Notifications | Payment notifications and retry handling |
| Reconciliation | Settlement comparison, discrepancies and reconciliation results |
| Events | Transactional event outbox, event subscriptions and background event processing |
| Audit | Records of financial and administrative actions |

## 3. Architecture

PayLink uses a **Layered Modular Monolith** as its main application architecture. Responsibilities are divided into independently organized modules with defined interfaces.

Notifications and Reconciliation use an event-driven approach through a PostgreSQL-backed outbox and a separate background worker. This allows asynchronous processing and retries without making notification delivery part of the payment transaction.

### Communication

- Synchronous module calls are used for the core payment and wallet operations.
- Payment events are written to the transactional outbox.
- The background worker processes notification and reconciliation jobs.
- Failed jobs are retried according to the configured retry policy.
- Reconciliation results are consumed by Payment Processing and acknowledged after successful application.

See `docs/adr/` for the architecture decisions and alternatives.

## 4. Design Patterns

| Pattern | Implementation | Purpose |
|---|---|---|
| State | `src/payment-processing/domain/` | Controls valid payment lifecycle transitions |
| Chain of Responsibility | `src/payment-processing/fraud/` | Runs independent fraud rules |
| Strategy | `src/fees/strategies/` | Supports different fee-calculation algorithms |
| Adapter | `src/biller-integration/adapters/` | Hides provider-specific protocols |
| Factory | `src/biller-integration/biller-adapter.factory.ts` | Selects the appropriate biller service |
| Observer / Outbox | `src/events/` | Publishes and processes application events |
| Command | `src/payment-processing/requery.service.ts` | Encapsulates scheduled payment status re-queries |

Pattern implementation notes and AI critiques are maintained in `docs/patterns/`.

## 5. Payment Processing

Payments follow the lifecycle defined in the project brief:

`INITIATED → FUNDS_HELD → SENT_TO_BILLER`

A biller response or later status result determines the outcome:

- `COMPLETED`: payment confirmed.
- `FAILED`: biller refused or did not receive the payment.
- `UNKNOWN`: no definitive response was received.
- `REJECTED`: payment rejected before being sent to the biller.
- `REFUNDED`: a failed payment's held funds have been released.

Completed, Rejected and Refunded are final states. Unknown payments are not automatically refunded. Their funds remain held until a definitive result is received.

Payment Processing includes idempotency, wallet concurrency protection, daily limits, velocity checks and blocked-account checks.

## 6. Biller Integrations

Three project-owned mock billers are provided:

| Biller | Protocol | Integration |
|---|---|---|
| ElectroCo | REST / JSON | Signed API v2, integer piasters and status queries |
| AquaCo | SOAP-style XML / HTTP | XML requests, provider-specific response handling and status queries |
| TopUpNet | REST / JSON | Asynchronous acceptance, callbacks and status queries |

The adapters normalize provider-specific results into common application-facing contracts.

Status queries use the original payment reference. They do not submit another payment request.

The mock contracts are project-defined interfaces for the assignment, not claims about real external provider APIs.

See `docs/mock-billers.md` for endpoint details and local testing instructions.

## 7. Running the Project

### Requirements

- Node.js 22 or later
- Docker Desktop with Docker Compose
- Git

### Start the application, database and mock billers

From the repository root:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml up -d --build
```

Check the services:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml ps
```

Check application health:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Check the mock billers:

```powershell
Invoke-RestMethod http://localhost:4101/health
Invoke-RestMethod http://localhost:4102/health
Invoke-RestMethod http://localhost:4103/health
```

### API documentation

When Swagger is enabled, open:

`http://localhost:3000/api-docs`

### Stop the stack

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml down
```

The command above preserves the PostgreSQL volume. Use `-v` only when you intentionally want to remove the database volume.

## 8. Running Tests

Install dependencies:

```powershell
npm ci
```

Build:

```powershell
npm run build
```

Lint:

```powershell
npm run lint
```

Run the complete test suite:

```powershell
npm test -- --runInBand
```

Run domain coverage:
## Member 1: Accounts and Wallet API
The accounts API registers BASIC customer accounts and initializes their EGP
wallets. The wallet API exposes balance, transaction history, top-up, refund-review,
and daily-paid-total routes; the fee API exposes `GET /fees/quote`. Swagger
lists these routes at `/api-docs` when enabled.

From a clean clone, run these two commands to install dependencies and start
the app with PostgreSQL:

```powershell
npm ci
docker compose up -d --build
```

Agent creation (`POST /accounts/agents`), verification upgrades
(`PATCH /accounts/{id}/verify`), account block/unblock, refund review, and
daily-paid-total reporting require the `x-admin-key` header. The app process
must receive a unique `ADMIN_API_KEY`; the example file intentionally leaves
it blank. The main-branch deployment job injects the repository secret through
a temporary Compose override.
Swagger is enabled by default outside production. Set `SWAGGER_ENABLED=true` to
enable it in production.
```powershell
npm run test:cov:domain -- --runInBand
```

The test runner provisions a temporary PostgreSQL 16 container when `TEST_DATABASE_URL` is not configured and Docker is available. PostgreSQL integration tests are mandatory and are not silently skipped when the database is unavailable.

The domain coverage requirement is at least 70% line coverage.

## 9. Configuration

Copy `.env.example` to `.env` when local overrides are needed.

The optional mock-biller configuration is documented in `.env.billers.example`.

Important settings include:

- `ELECTROCO_API_SECRET`
- `BILLER_REQUEST_TIMEOUT_MS`
- `AQUACO_DELAY_MS`
- `TOPUPNET_CALLBACK_DELAY_MS`
- `TOPUPNET_DUPLICATE_CALLBACKS`
- `TOPUPNET_CALLBACK_SECRET`
- `PAYLINK_PUBLIC_URL`
- `PAYMENT_REQUERY_POLL_MS`

Do not commit real credentials or secrets.

## 10. Documentation

| Document | Purpose |
|---|---|
| `docs/adr/` | Architecture Decision Records |
| `docs/design/` | System design diagrams |
| `docs/prompt-log.md` | AI prompts, decisions and critiques |
| `docs/patterns/` | Design-pattern implementation reviews |
| `docs/payment-processing.md` | Payment lifecycle and processing |
| `docs/biller-integration.md` | Biller adapter architecture |
| `docs/mock-billers.md` | Mock biller contracts and setup |
| `docs/notifications-reconciliation.md` | Event-driven integration |
| `docs/testing.md` | Testing strategy and verification |
| `docs/member-4-plan.md` | Notifications and Reconciliation implementation |

## 11. Known Limitations

- Mock billers store payment statuses in memory. Their status history is lost if a mock server restarts.
- Provider contracts are project-owned mock contracts and do not establish compatibility with real external providers.
- Notification delivery uses local simulation rather than real SMS, email or push gateways.
- NetCo batch integration is optional in the project brief and is not part of the three live mock integrations.
- Support block/unblock API ownership remains a cross-module dependency; the payment-side fraud checks read active account-block records.

This repository is part of an academic project. The mock environment is intended for local development and demonstration, not production financial transactions.
