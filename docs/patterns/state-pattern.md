# Pattern note: State (payment life cycle)

**Problem.** A payment must follow exactly the transitions of brief section 2.5. Money depends on it: refunding an `Unknown` payment or completing a `Rejected` one loses money.

**Code before.** Not applicable: the module was written test-first, so no earlier version exists in the history. The alternative this pattern replaces is a string comparison such as `if (state === 'FAILED' && next === 'REFUNDED')` repeated in the payment service, the callback handler and the re-query job, where each copy can drift from the table.

**Original implementation prompt record.** The implementation history supplied in `paylink-member3.mbox` records a test-first State-machine task (`PATCH 01`, test specification) followed by the State-pattern implementation (`PATCH 02`). The original work did not include a separate refactoring prompt.

**Follow-up code-review prompt (added 2026-12-18; not represented as an original implementation prompt).**

> Review `src/payment-processing/domain/payment-state.ts`, `tests/payment-state.spec.ts`, and the payment-result/timeout paths. Explain how the State pattern is used, check the transition table against the required payment lifecycle, identify what the tests prove, and call out any concurrency issue that the state objects alone cannot prevent. Do not invent requirements or claim tests passed unless the run output is available.

**Follow-up AI review result.** The state objects encapsulate the permitted transitions for all eight payment states, and the exhaustive state/event test checks the table. The State pattern prevents arbitrary transitions, but does not by itself serialize concurrent database operations or make wallet ledger posting atomic with a payment transition. The code review found a callback-versus-timeout race in that surrounding orchestration. The follow-up implementation now locks the payment row and passes the same TypeORM transaction manager into wallet confirmation/release, so the ledger posting, lifecycle change, and Unknown retry scheduling share one database transaction. A PostgreSQL integration regression test was added for callback success racing with callback-window expiry; execution is still pending a runnable PostgreSQL test environment.

**Reviewer critique / limits.** This is an appropriate use of State because the lifecycle has a small, explicit set of legal transitions with financial consequences. Its main cost is that adding a state requires updating the enum, handler map, transition tests, and persistence expectations. Idempotency remains a separate concern: the state machine rejects illegal transitions, while database constraints and idempotent wallet operation keys prevent duplicate effects. The payment-row lock is also necessary; the State pattern alone cannot solve a time-of-check/time-of-use race. Team member should confirm this review reflects the team's intended design before treating it as their own reflection.

**Review notes.**
- The transitions are one class per state, each owning its table row, instead of one lookup table, so adding a state means adding a class.
- Illegal transitions throw `InvalidPaymentTransitionError`; there is deliberately no `FAILED -> FAILED` or other no-op transition, because a no-op would hide a duplicate being processed. Idempotency is enforced separately by a guarded `UPDATE ... WHERE payment_state = <previous state>`.
- The test enumerates every state/event pair and fails if any pair outside the table is accepted; that test is what protects the table.
- `Unknown` has no `HOLD_RELEASED` event, so it can never be refunded without first becoming `Failed`.

**Final code.** `src/payment-processing/domain/payment-state.ts`. Tests: `tests/payment-state.spec.ts`.
