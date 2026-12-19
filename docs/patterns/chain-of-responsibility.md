# Pattern note: Chain of Responsibility (fraud checks)

**Problem.** Four independent checks (blocked account, velocity, single-payment bounds, daily limit) must run in order and stop at the first failure. New rules will come.

**Code before.** Not applicable: written test-first. The alternative is one validation method with a long `if` ladder mixing database reads and limits, where testing one rule needs the setup of all the others.

**Original implementation prompt record.** The implementation history supplied in `paylink-member3.mbox` records a test-first fraud-chain task (`PATCH 03`, test specification) followed by the Chain of Responsibility implementation (`PATCH 04`). The original work did not include a separate refactoring prompt.

**Follow-up code-review prompt (added 2026-12-18; not represented as an original implementation prompt).**

> Review `src/payment-processing/fraud/fraud-chain.ts`, `src/payment-processing/config/payment-rules.config.ts`, `src/payment-processing/payment.repository.ts`, and their tests. Explain how the Chain of Responsibility is composed, whether each rule is independently testable, whether order matters, and how daily-limit/velocity checks behave under concurrent requests. Identify integration dependencies. Do not infer missing support endpoints or claim tests passed without run output.

**Follow-up AI review result.** The implementation composes blocked-account, velocity, amount-bounds, and daily-limit rules in a short-circuiting chain. Each rule depends on `FraudDataPort`, so unit tests can isolate rule behavior. In production, the payment service runs the chain inside a per-customer transaction/advisory lock, and repository queries exclude the just-inserted payment when calculating previous daily usage and recent-payment count. This is the concurrency control around the chain; the chain itself does not provide a lock. The account-block query reads active rows from `account_block`. The supplied archive has no Accounts support block/unblock endpoint, so manual support blocking remains an integration dependency for Member 1.

**Reviewer critique / limits.** This is a reasonable use of Chain of Responsibility because new checks can be inserted without growing one large validation method, and the first failing rule returns a business rejection. Rule order is observable: velocity runs before amount bounds, so a burst of otherwise invalid attempts can still trigger the velocity block. The daily-limit correctness depends on the surrounding customer lock and transaction, not merely the rule chain. The limits are configuration values and the team must confirm the chosen bill-amount basis and thresholds. Team member should confirm this review reflects the team's intended design before treating it as their own reflection.

**Review notes.**
- Rules return a `FraudResult` value instead of throwing, because a rejected payment is an expected business outcome that must be stored and shown to the customer.
- Storage sits behind `FraudDataPort`, so each rule is unit-tested without a database (`tests/fraud-chain.spec.ts`, rule coverage 100%).
- Limits use the bill amount, not bill + fee (the team's proposed answer to Q-44, still to be confirmed).
- The chain alone cannot stop two simultaneous payments from both passing the daily limit (Q-28). That is solved around it: the payment row is inserted first, under a per-customer advisory lock, and the daily-total query excludes the current payment. The integration test `HC4` and the daily-limit tests exercise this.
- Order: blocked, velocity, bounds, daily limit. Velocity runs before bounds so a burst of invalid amounts still triggers the block.

**Final code.** `src/payment-processing/fraud/fraud-chain.ts`, configuration in `config/payment-rules.config.ts`.
