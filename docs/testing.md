# Testing and TDD

## Domain-logic coverage gate

CI runs `npm run test:cov:domain -- --runInBand`. The dedicated Jest configuration measures application/business logic in Accounts, Wallet, Fees, Biller Integration, Biller Catalog, and Payment Processing. It excludes controllers, DTOs, TypeORM entities, module wiring, interfaces, and test files so simple presentation/persistence declarations do not inflate the result.

The gate enforces **at least 71% line coverage**, which keeps the project strictly above the assignment's 70% requirement. Add new business-logic modules to `jest.domain-coverage.config.json` when they are introduced. The Catalog and Payment Processing paths are already included for that reason.

The ordinary `npm test` command remains the fast full-suite test command. `npm run test:cov` remains available for the broad repository coverage report.

## TDD evidence in Git history

For each of at least three distinct features, preserve the cycle in separate local commits:

1. Write a test that describes the expected behavior and run it. Confirm that it fails for the intended reason (not because of a typo, missing dependency, or broken test setup). Commit the failing test with a message such as `test: specify active biller creation behavior`.
2. Implement the smallest change that makes the test pass. Run the focused test and the full test suite, then commit with a `feat:` message.
3. Refactor only while keeping the tests green, then commit with a `refactor:` message if there is a meaningful cleanup.

Do not rewrite or fabricate test history. It is acceptable for the red test commit to fail on its own; only push/open the PR after the final implementation and full CI checks pass. Keep these commits on the existing feature branch.
