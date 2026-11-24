# Requirements Pack - PayLink (TEMPLATE)

**Legend**
- **[BRIEF]** = confirmed from the Student Brief (copied, not interpreted)
- **[PENDING]** = team decision still needed
- **[TEAM]** = must be written by teammates

> Nothing marked TODO/[TEAM] has been written yet. Do not treat placeholders as approved requirements.
> Phase 1 requires: problem summary in own words, stakeholders, >= 25 user stories with Given/When/Then,
> >= 6 measurable NFRs, priorities, AI questions/ambiguities, and team decisions.

## 1. Problem summary [TEAM]
TODO: write in your own words (do not copy the brief). Suggested points to cover: who PayLink serves, what goes wrong with money, what management wants.

## 2. Stakeholders [TEAM]
| Stakeholder | Role / interest | Source (brief section or team discussion) |
|---|---|---|
| TODO | TODO | TODO |

## 3. Modules [BRIEF, Sec. 3.1]
Accounts and Wallet; Biller Catalog; Payment Processing; Biller Integration; Fees and Commissions; Notifications (minimum 6); extras: Fraud Checks, Reconciliation.

## 4. Functional requirements from the brief [BRIEF, Sec. 3.2]
The brief's list may be extended but **Must** items cannot be removed. Map each to user stories.

| ID | Requirement | Priority | User stories |
|---|---|---|---|
| FR-1 | A customer can register and has a basic verification level | Must | TODO: story IDs |
| FR-2 | A customer can be upgraded to verified, which raises limits | Should | TODO: story IDs |
| FR-3 | A customer can view wallet balance (available and held) and transaction history | Must | TODO: story IDs |
| FR-4 | A customer can top up the wallet (simulated card or agent cash) | Must | TODO: story IDs |
| FR-5 | Every balance change creates a ledger entry; balances are computed from the ledger | Must | TODO: story IDs |
| FR-6 | An admin can add, edit and disable billers and services | Must | TODO: story IDs |
| FR-7 | A customer can see the list of billers and the input fields each requires | Must | TODO: story IDs |
| FR-8 | A customer can run a bill inquiry and see the amount, fee and total before paying | Must | TODO: story IDs |
| FR-9 | A customer can pay a bill from the wallet | Must | TODO: story IDs |
| FR-10 | A repeated request with the same idempotency key returns the original result | Must | TODO: story IDs |
| FR-11 | A payment follows the life cycle in section 2.5 and no other transitions | Must | TODO: story IDs |
| FR-12 | Funds are held before the biller is called and released if the payment fails | Must | TODO: story IDs |
| FR-13 | A payment that times out becomes Unknown and is re-queried by the retry rules | Must | TODO: story IDs |
| FR-14 | The system accepts asynchronous callbacks from TopUpNet and ignores duplicates | Must | TODO: story IDs |
| FR-15 | The system supports at least 3 billers with different formats (ElectroCo, AquaCo, TopUpNet); NetCo batch is optional | Must | TODO: story IDs |
| FR-16 | Fees follow the rules in section 2.6, including the promotion period | Must | TODO: story IDs |
| FR-17 | An agent can pay on behalf of a customer and earns commission | Should | TODO: story IDs |
| FR-18 | Payments above the single-payment limit or the daily limit are rejected with a clear reason | Must | TODO: story IDs |
| FR-19 | More than 5 payments in 60 seconds blocks the account for 10 minutes | Should | TODO: story IDs |
| FR-20 | A support employee can search a payment by reference and see its full history | Must | TODO: story IDs |
| FR-21 | A support employee can block and unblock an account | Should | TODO: story IDs |
| FR-22 | A customer receives an SMS and a push message on completion and on failure | Must | TODO: story IDs |
| FR-23 | Failed notifications are retried 3 times then marked undelivered | Should | TODO: story IDs |
| FR-24 | An admin can edit fee and limit values without redeploying | Should | TODO: story IDs |
| FR-25 | Every money movement and admin action is written to an audit log | Must | TODO: story IDs |
| FR-26 | The system produces a daily reconciliation report from a settlement file | Should | TODO: story IDs |
| FR-27 | A customer can request a refund of a completed payment; support approves it | Could | TODO: story IDs |
| FR-28 | An admin can view daily totals: payments, fees earned, commissions paid, failures per biller | Could | TODO: story IDs |

## 5. User stories (minimum 25) [TEAM]
Format: "As a <role>, I want <goal>, so that <benefit>." Do not invent stories without team agreement.

| ID | Role | I want | So that | Module | Priority | Related FR | Author | Status |
|---|---|---|---|---|---|---|---|---|
| US-01 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-02 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-03 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-04 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-05 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-06 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-07 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-08 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-09 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-10 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-11 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-12 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-13 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-14 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-15 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-16 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-17 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-18 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-19 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-20 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-21 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-22 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-23 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-24 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |
| US-25 | TODO | TODO | TODO | TODO | Must/Should/Could | FR-? | TBD | Not started |

## 6. Acceptance criteria (Given / When / Then) [TEAM]
Every criterion must be testable. Include failure paths (brief Sec. 2.7 hard cases).

| Story | Given | When | Then |
|---|---|---|---|
| US-01 | TODO | TODO | TODO |
| US-02 | TODO | TODO | TODO |
| US-03 | TODO | TODO | TODO |
| US-04 | TODO | TODO | TODO |
| US-05 | TODO | TODO | TODO |
| US-06 | TODO | TODO | TODO |
| US-07 | TODO | TODO | TODO |
| US-08 | TODO | TODO | TODO |
| US-09 | TODO | TODO | TODO |
| US-10 | TODO | TODO | TODO |
| US-11 | TODO | TODO | TODO |
| US-12 | TODO | TODO | TODO |
| US-13 | TODO | TODO | TODO |
| US-14 | TODO | TODO | TODO |
| US-15 | TODO | TODO | TODO |
| US-16 | TODO | TODO | TODO |
| US-17 | TODO | TODO | TODO |
| US-18 | TODO | TODO | TODO |
| US-19 | TODO | TODO | TODO |
| US-20 | TODO | TODO | TODO |
| US-21 | TODO | TODO | TODO |
| US-22 | TODO | TODO | TODO |
| US-23 | TODO | TODO | TODO |
| US-24 | TODO | TODO | TODO |
| US-25 | TODO | TODO | TODO |

## 7. Non-functional requirements (minimum 6, measurable) [TEAM]
Brief Sec. 3.3 gives the expected qualities and targets (confirm which the team adopts and how each is measured):

| Quality [BRIEF] | Target [BRIEF] |
|---|---|
| Correctness | Zero double charges and zero negative balances in concurrency and duplicate tests |
| Performance | 100 payments per second sustained for 1 minute against mock billers |
| Resilience | A biller outage does not stop payments to other billers |
| Modifiability | Adding a biller touches only the Biller Integration module and configuration |
| Auditability | 100% of money movements have an audit record with who, when and why |
| Testability | At least 70% line coverage on domain logic, measured in CI |

| ID | Quality | Requirement | Metric / target | How measured (test/report) | Priority |
|---|---|---|---|---|---|
| NFR-1 | TODO | TODO | TODO | TODO | Must/Should/Could |
| NFR-2 | TODO | TODO | TODO | TODO | Must/Should/Could |
| NFR-3 | TODO | TODO | TODO | TODO | Must/Should/Could |
| NFR-4 | TODO | TODO | TODO | TODO | Must/Should/Could |
| NFR-5 | TODO | TODO | TODO | TODO | Must/Should/Could |
| NFR-6 | TODO | TODO | TODO | TODO | Must/Should/Could |

## 8. Priorities [TEAM]
Use Must / Should / Could consistently in every table above. Rationale for any priority change from the brief:
TODO

## 9. Business rules [BRIEF, Sec. 2.6, 2.5]
Fixed values live in the brief (limits, fees, commission, velocity, timeouts, retries, rounding). Do not duplicate them here until the team decides how to present them; always link to the brief.
Rule: values go in configuration, not code.

## 10. Questions asked by AI / ambiguities identified [TEAM]
| # | Question or ambiguity | Raised by (AI tool / teammate) | Date | Answer / resolution | Decided by |
|---|---|---|---|---|---|
| 1 | TODO | TODO | TODO | TODO | TODO |

## 11. Team decisions [TEAM / PENDING]
| # | Decision | Options considered | Decision | Date | Approved by |
|---|---|---|---|---|---|
| 1 | Framework | TODO | PENDING | | |
| 2 | Database | TODO | PENDING | | |
| 3 | Node.js version | TODO | PENDING | | |
| 4 | Package manager | TODO | PENDING | | |
