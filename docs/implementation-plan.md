# Implementation Plan - Phase 1 (due Wednesday 25 November 2026)

Status values: Not Started | In Progress | Blocked | Completed. Responsible: TBD for all.
**"Created from template" is NOT "Completed".** Repo state could not be inspected (see notes), so statuses assume an empty repo.

## Deliverables (Student Brief Sec. 4, Phase 1 = 30 pts)
1. Requirements pack (PDF + `/docs/requirements.md`) - 10 pts
2. Design pack (Mermaid sources) - 10 pts
3. DevOps foundation (protected main, PR rules, Dockerfile + compose with empty app + DB, CI build/lint/test) - 5 pts
4. Prompt log (>= 5 entries, 2 with wrong first answer) - 5 pts
Done when: clone, `docker compose up`, app starts, green pipeline on `phase-1` tag. One PDF report uploaded to the course page.

## Tasks
| ID | Task | Description | Priority | Dependencies | Acceptance criteria | Status | Responsible |
|---|---|---|---|---|---|---|---|
| T1 | Inspect repo | Review existing files, branches, settings | High | - | Findings recorded; no existing work overwritten | Blocked (repo private/inaccessible to assistant; owner must check) | TBD |
| T2 | Repo scaffold | Folders and placeholder files per prompt Sec. 4 | High | T1 | Structure matches; merged via PR | In Progress (scaffold zip prepared, not yet committed) | TBD |
| T3 | Requirements template | `docs/requirements.md` with tables | High | T2 | Sections for all 8 items; confirmed vs pending clearly marked | In Progress (template made) | TBD |
| T4 | Requirements content | Problem summary, stakeholders, >= 25 stories, G/W/T, >= 6 NFRs, ambiguities, decisions | High | T3, team | All counts met; testable; prioritised | Not Started | TBD |
| T5 | Design templates | 6 Mermaid `.md` files + design README | High | T2 | Files exist with TODO markers | In Progress (templates made, rendering untested) | TBD |
| T6 | Design content | Complete 6 diagrams, consistent with each other | High | T4 | Render without errors; match brief Sec. 2.5 transitions | In Progress (4 of 6 drafted; use-case and domain class not started) | TBD |
| T7 | Prompt-log template | `docs/prompt-log.md` | Medium | T2 | Template + rules present | In Progress (template made) | TBD |
| T8 | Prompt-log entries | >= 5 real entries, 2 wrong-first-answer | High | ongoing | Honest, structured entries | Not Started | TBD |
| T9 | Root README | Overview, status, contribution flow | Medium | T2 | Untested instructions clearly labelled | In Progress (draft made) | TBD |
| D1 | Decide Node version, package manager | Team approval | High (urgent) | - | Recorded in requirements.md Sec. 11 + README | Blocked (decision) | TBD |
| D2 | Decide framework | Team approval (brief lists NestJS for Node) | High (urgent) | - | Recorded | Blocked (decision) | TBD |
| D3 | Decide database | Relational, >= 10 tables later; migrations in repo | High (urgent) | - | Recorded | Blocked (decision) | TBD |
| T10 | Empty app | Entry point, health endpoint, 1 real test, start/test scripts | High | D1, D2 | App starts; `/health` responds; test passes locally | Blocked | TBD |
| T11 | Lint setup | Linter + script | High | D1, D2 | Lint passes locally | Blocked | TBD |
| T12 | Dockerfile | Build image of empty app | High | T10 | Image builds and runs | Blocked | TBD |
| T13 | Compose | app + DB, env vars, volume, DB healthcheck, depends_on healthy | High | T12, D3 | `docker compose up` verified on a clean clone | Blocked | TBD |
| T14 | CI pipeline | Checkout, Node, install, build, lint, test, docker build; on push + PR to main | High | T10-T12 | Green run on GitHub | Blocked (structure-check job exists) | TBD |
| T15 | Branch protection | Rules per docs/github-setup.md | High | T14 (for required check) | Direct push to main rejected (verified) | Not Started | TBD |
| T16 | Private repo access | Add instructor and TAs | High | - | Collaborators added | Not Started | TBD |
| T17 | PDF report | Requirements pack PDF uploaded to course page | High | T4 | Uploaded before deadline | Not Started | TBD |
| T18 | Tag `phase-1` | Tag after all merged, CI green | High | all | Tag pushed; pipeline green on tag | Not Started | TBD |

## Notes
- The GitHub repo link could not be inspected (robots restriction on fetch; clone needs authentication - likely private as the brief requires).
- Time is very short: Phase 1 is due the day after this plan was written. Late penalty: 10% per day.
- Team chose Mermaid (allowed by the brief) instead of PlantUML.
