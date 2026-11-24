# PayLink

Bill-payment and digital-wallet backend (university year-work project).
This repository currently holds the **Phase 1 foundation only** - no PayLink business logic is implemented.

## Current status
| Area | Status |
|---|---|
| Repo structure, docs templates | Created (templates, not completed) |
| Requirements / design docs | **Not done** - team to complete |
| Node.js application | **Not started** - blocked on framework decision |
| Docker / Compose | **Not implemented** - blocked on framework + database decision |
| CI | Skeleton only (structure check); full pipeline blocked |
| Branch protection | **Not verified** - see `docs/github-setup.md` |

## Technology decisions
| Item | Decision |
|---|---|
| Runtime | Node.js |
| Node.js version | PENDING |
| Package manager | PENDING |
| Framework | PENDING (brief lists NestJS as its Node option) |
| Database | PENDING (brief: relational, >= 10 tables, migrations in repo) |
| Test framework / linter | PENDING |

## Repository structure
```
.github/workflows/ci.yml   CI workflow (skeleton)
docs/                      requirements, design, plan, prompt log
src/                       application code (empty)
tests/                     automated tests (empty)
Dockerfile                 (placeholder)
docker-compose.yml         (placeholder)
```

## Prerequisites / install / run / test / Docker
**Not available yet.** To be written after the technology decisions are approved and tested.

## CI pipeline
Currently only checks that required Phase 1 files exist. Target: checkout, setup Node, install, build, lint, test, build Docker image - on every push and on PRs to `main`.

## Documentation
- [Docs index](docs/README.md) | [Requirements](docs/requirements.md) | [Design](docs/design/README.md)
- [Implementation plan](docs/implementation-plan.md) | [Prompt log](docs/prompt-log.md) | [GitHub setup](docs/github-setup.md)

## Contributing
1. Never push directly to `main`.
2. Branch from `main`: `docs/requirements-<name>`, `feature/<task>`, `ci/<task>`.
3. Commit small; name the AI tool in the commit message if AI wrote more than half.
4. Open a pull request; a teammate must review and CI must pass before merge.
5. Resolve all review conversations, then merge.
