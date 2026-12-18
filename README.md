# PayLink

Bill-payment and digital-wallet backend for the university year-work project. The repository is under active Phase 2 development.

## Current foundation

The current codebase includes:

- NestJS 10 application using TypeScript strict mode and Node.js 22.
- PostgreSQL 16 with TypeORM 0.3 and one shared TypeORM `DataSource`.
- Explicit TypeORM migrations; schema synchronization is disabled.
- Account and verification-level entity foundations.
- Wallet, holds, transactions, ledger, clearing-account and top-up foundations.
- Audit-log service and Jest unit / integration-style tests.
- Fee-calculation strategies and commission services, with database migrations for fee and commission configuration.
- Global DTO validation and generated OpenAPI documentation at `/api` (unless disabled).

The fee-configuration migration creates the initial biller, service, biller-service, fee-rule and promotion tables. The full Biller Catalog API, Biller Integration adapters, Payment Processing, Notifications and Reconciliation are still being developed; check the active feature branches for their implementation status.

## Technology decisions

| Area | Technology |
|---|---|
| Runtime | Node.js 22 |
| Package manager | npm |
| Framework | NestJS 10 + TypeScript strict mode |
| Database | PostgreSQL 16 |
| ORM | TypeORM 0.3 |
| Monetary arithmetic | `decimal.js`; PostgreSQL `numeric` columns |
| DTO validation / transformation | `class-validator` / `class-transformer` |
| Password hashing | `bcrypt` |
| API documentation | `@nestjs/swagger` / OpenAPI |
| Tests | Jest |

## Run with Docker Compose

Docker Compose starts PostgreSQL and the API. The API waits for PostgreSQL to become healthy, applies pending TypeORM migrations, and then starts NestJS.

```powershell
docker compose up --build
```

The API is available at `http://localhost:3000`.

- Health check: `http://localhost:3000/health`
- Swagger UI: `http://localhost:3000/api`
- OpenAPI JSON: `http://localhost:3000/api-json`

Swagger is enabled by default for local Docker Compose. Set `SWAGGER_ENABLED=false` to disable it. In production, Swagger is disabled by default unless explicitly enabled.

To stop the services:

```powershell
docker compose down
```

To also remove the local PostgreSQL volume (this deletes the database data):

```powershell
docker compose down -v
```

## Local development

Use Node.js 22 (the repository `.nvmrc` specifies `22`) and install the exact locked dependencies:

```powershell
npm ci
npm run lint
npm run build
npm test
```

When running outside Docker, PostgreSQL must already be reachable and `DATABASE_URL` (or the individual `DB_*` variables) must be set in the terminal. Apply migrations before starting the API:

```powershell
npm run migration:run
npm start
```

The local migration command builds the TypeScript project and runs pending compiled migrations. `npm run migration:show` displays migration status; `npm run migration:revert` reverts the latest migration.

## Database and migration conventions

- The application and migration CLI use the shared `DataSource` exported from `src/database/data-source.ts`.
- Register every new entity in `src/database/data-source.ts`.
- Register every new migration in the explicit `migrations` array in `src/database/data-source.ts`.
- Keep `synchronize: false`. Schema changes must be represented by migrations, not automatic schema synchronization.
- Migrations run as a separate step before the API process. Do not create a separate database connection for each feature module.
- Use PostgreSQL `numeric` and `decimal.js` for monetary amounts. Do not use JavaScript `number` for money calculations.

## Repository structure

```text
src/
  accounts/       account and verification-level foundations
  audit/          audit logging
  database/       shared DataSource, decimal transformer, migrations
  fees/           fee strategies, fee calculation and commissions
  wallet/         wallet, ledger, holds, transactions and top-ups
  main.ts         global validation, Swagger and application bootstrap
tests/            Jest unit and integration-style tests
docs/             requirements, design diagrams and implementation plan
```

## CI

GitHub Actions runs repository structure checks, ESLint, the TypeScript build, Jest tests, coverage, and a Docker Compose smoke test. The Docker smoke test verifies both `/health` and the generated OpenAPI JSON endpoint.

## Contributing

1. Never push directly to `main`.
2. Work on a feature branch and keep commits focused.
3. Add or update tests for behavior you change.
4. Add and register a migration for every database schema change.
5. Open a pull request; a teammate must review it and CI must pass before merge.
6. Resolve all review conversations before merging.

See `docs/README.md` for requirements and design documentation.
