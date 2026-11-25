# PayLink

Bill-payment and digital-wallet backend (university year-work project).
This repository currently holds the **Phase 1 foundation only** - no PayLink business logic is implemented.

## Current status
| Area | Status |
|---|---|
| Repo structure, docs templates | Created (templates, not completed) |
| Requirements / design docs | **Not done** - team to complete |
| Node.js application | Empty NestJS app with `GET /health` |
| Docker / Compose | App + PostgreSQL 16 (healthcheck, named volume) |
| CI | Structure check, lint/build/test, docker compose smoke test |
| Branch protection | **Not verified** - see `docs/github-setup.md` |

## Technology decisions
| Item | Decision |
|---|---|
| Runtime | Node.js |
| Node.js version | 22 LTS |
| Package manager | npm |
| Framework | NestJS 10 |
| Database | PostgreSQL 16 |
| Test framework / linter | Jest (ts-jest) / ESLint + typescript-eslint |

## Repository structure
```
.github/workflows/ci.yml   CI workflow (skeleton)
docs/                      requirements, design, plan, prompt log
src/                       application code (empty)
tests/                     automated tests (empty)
Dockerfile                 (placeholder)
docker-compose.yml         (placeholder)
```

## Run with Docker
```
git clone https://github.com/alihasanen43/PayLink.git && cd PayLink
docker compose up --build
curl http://localhost:3000/health   # {"status":"ok"}
```
Defaults work without a `.env`; copy `.env.example` to `.env` to override.

## Local development (Node 22, npm)
```
npm install
npm run lint && npm run build && npm test
npm start            # after build
```

## CI pipeline
On every push (and PRs to `main`): structure check, `npm` lint + build + test, and a `docker compose up` smoke test that curls `/health`.

## Documentation
- [Docs index](docs/README.md) | [Requirements](docs/requirements.md) | [Design](docs/design/README.md)
- [Implementation plan](docs/implementation-plan.md) | [Prompt log](docs/prompt-log.md) | [GitHub setup](docs/github-setup.md)

## Contributing
1. Never push directly to `main`.
2. Branch from `main`: `docs/requirements-<name>`, `feature/<task>`, `ci/<task>`.
3. Commit small; name the AI tool in the commit message if AI wrote more than half.
4. Open a pull request; a teammate must review and CI must pass before merge.
5. Resolve all review conversations, then merge.
