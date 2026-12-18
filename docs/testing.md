# Testing and TDD

## Domain-logic coverage gate

CI runs `npm run test:cov:domain -- --runInBand`. The dedicated Jest configuration measures application/business logic in Accounts, Wallet, Fees, Biller Integration, Biller Catalog, and Payment Processing. It excludes controllers, DTOs, TypeORM entities, module wiring, interfaces, and test files so simple presentation/persistence declarations do not inflate the result.

The gate enforces **at least 71% global line coverage**, which keeps the project strictly above the assignment's 70% requirement. It also enforces **at least 70% line coverage for `src/payment-processing/`**, so high coverage in unrelated modules cannot hide an under-tested payment module. Add new business-logic modules to `jest.domain-coverage.config.json` when they are introduced. The Catalog and Payment Processing paths are already included for that reason.

The ordinary `npm test` command remains the fast full-suite test command. `npm run test:cov` remains available for the broad repository coverage report.

## TDD evidence in Git history

For each of at least three distinct features, preserve the cycle in separate local commits:

1. Write a test that describes the expected behavior and run it. Confirm that it fails for the intended reason (not because of a typo, missing dependency, or broken test setup). Commit the failing test with a message such as `test: specify active biller creation behavior`.
2. Implement the smallest change that makes the test pass. Run the focused test and the full test suite, then commit with a `feat:` message.
3. Refactor only while keeping the tests green, then commit with a `refactor:` message if there is a meaningful cleanup.

Do not rewrite or fabricate test history. It is acceptable for the red test commit to fail on its own; only push/open the PR after the final implementation and full CI checks pass. Keep these commits on the existing feature branch.


## PostgreSQL-backed payment integration tests

The payment-processing suites create isolated temporary PostgreSQL databases and run the project's registered migrations. They are mandatory: the test harness now fails fast if `TEST_DATABASE_URL` is missing instead of silently skipping the suites.

The standard test commands provision a temporary PostgreSQL 16 container automatically when Docker is available and `TEST_DATABASE_URL` is not already set:

```powershell
npm test -- --runInBand
npm run test:cov:domain -- --runInBand
```

The runner removes the temporary container after Jest exits. To use an existing PostgreSQL test instance instead, set `TEST_DATABASE_URL` to a database whose user can create and drop isolated databases, then run the same commands:

```powershell
$env:TEST_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/paylink_test"
npm test -- --runInBand
npm run test:cov:domain -- --runInBand
```

If neither Docker nor `TEST_DATABASE_URL` is available, the test runner stops with a setup error. It does not report the PostgreSQL suites as skipped.

The CI app job provisions PostgreSQL and sets `TEST_DATABASE_URL`, so the same integration suites run there without starting another container. The full Compose smoke job separately starts the app and checks health and generated OpenAPI.

The Member 3 integration suites cover payment state transitions, fraud rules, duplicate requests, concurrent wallet operations, TopUpNet callbacks, callback/timeout serialization, Unknown-state re-query commands, and the API. The real biller status-query port remains intentionally unavailable until Member 2 agrees and implements the biller-specific status-query contract.
