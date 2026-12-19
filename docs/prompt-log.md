# PayLink – AI Prompt Log

## AI-use and prompt-log instructions

- Use AI throughout the project where useful, including requirements, diagrams, code, tests, refactoring, pipeline files and Architecture Decision Records (ADRs). The team is assessed on its judgement of AI output, not simply on using AI.
- Write structured prompts that explain the role, project context, constraints, expected output format and examples where useful.
- Record the actual prompt, a brief summary of the answer, and an honest verdict: **Accepted**, **Fixed**, or **Rejected**, with a reason. Keep examples where an initial AI answer was wrong and the prompt was improved.
- Do not fabricate dates, conversations, AI mistakes, rejected suggestions or implementation results. The metadata fields below are marked for completion because the original file did not record the actual date, author or tool/model for each interaction.
- Understand every line of code committed. When AI wrote more than half of a change, name the AI tool in the commit message.
- Have another teammate review every pull request. Run and test AI-generated code before trusting it.
- Never paste passwords, real personal data or another team’s code into an AI tool.
- Do not copy another team’s work. Every teammate must be able to explain their own code and design decisions during the individual discussion.

## Prompt log

The **Prompt** column links to the complete prompt text recorded below. Answer summaries are concise; the original prompt text is retained. Complete missing metadata and confirm each verdict using the actual interaction history and team review.

| Date | Author | Stage | Tool and model | Prompt | Summary of answer | Verdict (accepted, fixed, rejected) and why |
|---|---|---|---|---|---|---|
| To be filled in | Fathi | Requirements | To be filled in | [Prompt 1 – Requirement Analysis](#prompt-1--requirement-analysis) | AI drafted the PayLink problem summary, stakeholder analysis and FR-1 to FR-13 user stories with acceptance criteria. It also organized priorities and open questions for team review. | Pending student evaluation. The original log does not record whether the requirements output was accepted, modified or rejected. |
| Nov-24 | Youssef | Design | ChatGPT | [Prompt 2 – Pay a Bill Sequence Diagram](#prompt-2--pay-a-bill-sequence-diagram) + [corrected prompt](#prompt-21--pay-a-bill-mermaid-syntax-correction) | AI outlined the bill inquiry, fee calculation, idempotency, fraud checks, wallet hold and biller-response scenarios. The saved log shows an “Invalid or unsupported diagram” placeholder, so the generated Mermaid source needs checking. | 	Fixed – The initial answer contained Mermaid syntax problems. A follow-up prompt was provided, and the corrected version was reviewed. |
| Nov-24 | Youssef | Design | ChatGPT | [Prompt 3 – Refund a Failed Payment Sequence Diagram](#prompt-3--refund-a-failed-payment-sequence-diagram) + [corrected prompt](#prompt-31--refund-sequence-mermaid-syntax-correction) | AI described the failed-payment flow: move SentToBiller to Failed, release held funds, record the ledger movement and then transition to Refunded. It also distinguished Unknown payments, which must retain their hold. A follow-up prompt asked AI to check the Mermaid source for syntax errors, especially semicolons. AI identified five semicolons and recommended replacing them, but did not run a Mermaid renderer. | Fixed – The initial answer contained Mermaid syntax problems. A follow-up prompt was provided, and the corrected version was reviewed. |
| Nov-24 | Youssef | Design | ChatGPT | [Prompt 4 – Payment State Diagram and Lifecycle](#prompt-4--payment-state-diagram-and-lifecycle) | AI listed the eight official payment states and nine permitted transitions, and highlighted the distinction between failed-payment releases and FR-27 completed-payment refunds. The log does not include the full Mermaid source. | Reviewed and accepted
| Nov-24 | Youssef | Design | ChatGPT | [Prompt 5 – Database Entity Relationship Diagram (ERD)](#prompt-5--database-entity-relationship-diagram-erd) | AI proposed a 33-table ERD intended to cover FR-1 to FR-28, including wallets, ledger, billers, payments, fees, notifications, audit and reconciliation. Static checks were reported, but no Mermaid rendering test was performed. |  Reviewed and accepted |
| To be filled in | Ali | DevOps foundation (Phase 1) | To be filled in | [Prompt 6 – DevOps Repository Foundation](#prompt-6--devops-repository-foundation) | The recorded answer says AI created a ZIP containing repository folders and documentation templates, then asked the team to confirm the framework and workflow decisions. The log does not record test or CI verification results. | Pending student evaluation. Inspect the ZIP and verify the repository setup before treating the work as complete. |
| Nov-26 | Youssef | Design review | ChatGPT | [Prompt 7 – Business-Rule Ambiguity Resolution and Design Decision Register](#prompt-7--business-rule-ambiguity-resolution-and-design-decision-register) | The saved answer summary reports an initial review of six diagrams with 18 issues: one critical, seven high, eight medium and two low. It lists diagram and financial-consistency problems, but does not clearly show the requested decision register. | verified, accepted |
| Nov-27 | Youssef | Final design review | ChatGPT | [Prompt 8 – Final UML Design Package Validation and Cross-Diagram Audit](#prompt-8--final-uml-design-package-validation-and-cross-diagram-audit) | AI reported 38 static checks passed, no remaining critical or high-severity structural issues, three medium residual issues and 19 pending team decisions. It explicitly noted that Mermaid rendering was not verified. | reviewed, accepted |
| Dec-17 | Ali | Implementation – T1.1–T1.4 | Copilot | [T1.1–T1.4 Accounts and Ledger Foundation](#t11-to-t14-accounts-and-ledger-foundation) | Added ERD-named entities, BASIC/VERIFIED levels, CUSTOMER/AGENT roles, atomic balanced ledger postings, and balances computed from ledger entries. The source says tests included a randomized 50-operation sequence. | Never store or overwrite a balance, use floating-point money, or call a biller before funds are held. Keep schema synchronization disabled; fees and limits must come from database configuration rather than constants. |
| Dec-17 | Ali | Implementation – T1.5–T1.8 | Copilot | [T1.5–T1.8 Wallet Operations and Idempotency](#t15-to-t18-wallet-operations-and-idempotency) | Added atomic wallet operations, replay validation by operation key, locked/rechecked available funds during holds, and a unique operation-key index migration. Added typed, currency-specific clearing accounts; refunds use the approved request amount and configured refund-source account. | Apply the migration and configure the required clearing and revenue accounts for each currency before enabling these operations. Never classify top-up funding or biller payable amounts as fee revenue. Only credit approved, uncredited refund requests; refund fee/commission policy remains subject to Q-40. |
| Dec-17 | Ali | Implementation – T1.9–T1.12 | Copilot | [T1.9–T1.12 Wallet API, Migrations, and Audit](#t19-to-t112-wallet-api-migrations-and-audit) | Added paginated transaction history, CARD_SIMULATED/AGENT_CASH top-ups, transactional audit logging, numeric(18,2) and positive-amount constraints, ordered TypeORM migrations, and controller/audit tests. | Do not rely on TypeORM schema synchronization or float amounts; migration preflight rejects values that cannot safely convert to numeric(18,2). Clearing/revenue accounts are seeded only for EGP and must be configured for each additional currency. AGENT_CASH and audit attribution currently lack authenticated agent context; connect them to trusted auth identity before production use. |
| Dec-17 | Ali | Implementation – T2.1–T2.6 and T2.9 | Copilot | [T2.1–T2.6 and T2.9 Fee Strategies and Quote](#t21-to-t26-and-t29-fee-strategies-and-quote) | Added database-configured fixed, percentage, and tiered fee strategies, a registry using the ERD's `FEE_RULE.calculation_type`, Decimal half-up quote calculation, biller-scoped promotion handling, and `GET /fees/quote`. | Rejected hard-coded fee values because fee policy must be database-configurable. Rejected JavaScript `number` arithmetic because it can introduce binary rounding errors; quote amounts and calculations remain Decimal/string based. Rejected treating the promotion as a separate fee rule because it must wrap the configured strategy and zero its result only for the matching biller's active window. Used `calculation_type` rather than the prompt's `rule_type` because `calculation_type` is the actual ERD column; `PROMOTION` is not a fee calculation strategy. |
| Dec-17 | Ali | Implementation – T2.7–T2.8 | Copilot | [T2.7–T2.8 Agent Commission Settlement](#t27-to-t28-agent-commission-settlement) | Added effective-dated commission rules and per-payment commission snapshots. Successful charge confirmation credits the agent wallet from the held payment amount, nets commission from PayLink fee revenue, and writes ledger and audit records in the same transaction. |  Rejected a hard-coded commission rate because rates must be operationally configurable and auditable. Rejected deriving rates from previous commission rows because those are payment snapshots, not current rules. Rejected commission settlement for payments without an agent because the ERD marks `agent_user_id` optional. Rejected silently proceeding when an eligible agent has no active rule because that would hide unpaid commissions; the settlement fails and rolls back instead. No rule is seeded, so operations must configure an effective rule before agent-assisted payments can settle; the rule is global because the ERD has no payment-channel commission scope. |
| Dec-17 | Ali | Implementation – Task 1/2 Audit and Gap Fixes | Copilot | [Task 1 and 2 Audit and Gap Fixes](#task-1-and-2-audit-and-gap-fixes) | Added the biller, service, biller-service, fee-rule, and promotion migration needed by the quote service; attached fee references to payment; added configured amount-bound checks and migration-safety regression tests. | Rejected hard-coded amount bounds because biller-service limits are database configuration. Rejected assigning arbitrary fee rules to existing payments because that could falsify historical fee snapshots; the migration now stops and requires explicit mapping. Rejected dropping biller/service records during rollback because they are operational configuration and may be valuable even without fee rules. Fee and commission rules remain unseeded so deployments must configure valid effective rules before quoting or agent-assisted settlement. |
| Dec-17 | Ali | Implementation – Tasks 3 and 4 Testing and CI | Copilot | [Tasks 3 and 4 Testing and CI](#tasks-3-and-4-testing-and-ci) | Added `test:cov` for accounts, wallet, fees, and audit; updated CI for Node 22, `npm ci`, lint, build, serialized tests, and coverage; added the compiled TypeORM migration command used by Docker Compose. | Rejected installing dependencies with a fallback to `npm install` in CI because the lockfile should be authoritative and reproducible; CI now requires `npm ci`. Kept PostgreSQL as the existing Docker smoke-test service rather than making unit tests depend on local database setup. Added no secrets or credentials to the workflow; only existing safe Compose defaults are used. |
| Dec-17 | Youssef | Implementation – Biller Catalog | ChatGPT  | [Prompt 9 – Biller Catalog Implementation](#prompt-9--biller-catalog-implementation) + [correction prompt](#prompt-91--biller-catalog-test-and-api-corrections) | Implemented the Biller Catalog around `Biller`, `Service`, `BillerService`, and `ServiceInputField`, including amount-range validation, TypeORM persistence, DTOs, management operations, REST endpoints, and OpenAPI documentation. Tests exposed missing management behavior, including `disableBiller`, which was then added and retested. | **Fixed** – Follow-up test and controller corrections were needed. Do not count the earlier empty test-file commit as genuine failing-test-first evidence. The recorded later checkpoint was 24 suites and 161 tests passing; rerun before submission if the branch has changed. |
| Dec-17 | Youssef | Implementation – Biller Integration Architecture | ChatGPT  | [Prompt 10 – Common Biller Integration Architecture and Provider Adapters](#prompt-10--common-biller-integration-architecture-and-provider-adapters) + [contract-correction prompt](#prompt-101--provider-contract-assumptions-and-aquaco-response-handling) | Added the common client contract, shared HTTP and error handling, normalized DTOs, provider adapters and services, a factory, and a NestJS integration module for ElectroCo, AquaCo, and TopUpNet. The adapter layer normalizes provider responses, while the actual payment-state and wallet-hold behavior remains the responsibility of Payment Processing. | **Fixed** – Provider-specific field names and signing details were clarified as project-owned mock-contract details, not official details specified by the brief. TopUpNet callback normalization exists, but the PayLink callback receiver, persistence, and duplicate-callback protection remain incomplete. |
| Dec-17 | Youssef | Implementation – Biller Mocks, ElectroCo API v2, and Verification | ChatGPT  | [Prompt 11 – Mock Biller Environment, ElectroCo API v2, and Contract Verification](#prompt-11--mock-biller-environment-electroco-api-v2-and-contract-verification) + [verification correction prompt](#prompt-111--verification-report-and-scope-corrections) | Added Docker mock servers and a Compose overlay for ElectroCo, AquaCo, and TopUpNet, plus a contract smoke-test script and integration documentation. Reported smoke tests passed for ElectroCo v2 signing and piaster conversion, AquaCo XML and overpayment handling, TopUpNet accepted-response normalization, and the ElectroCo timeout fixture. | **Fixed** – The v2 and mock-contract behavior was verified against the project-owned mocks. The exact Git change list still requires the actual `git show`/`git diff` output. The adapter timeout test does not prove that Payment Processing has implemented the `Unknown` state or retained wallet hold. |
| 2026-12-18 | Fathi | Implementation – Notifications and Reconciliation | (model not recorded) | [Member 4 Implementation Session](#phase-2--member-4-implementation-session) | Added a PostgreSQL event outbox and worker, notification retries, settlement comparison, API routes, tests, architecture documentation and a rollback script. Build, lint and unit tests reportedly passed locally. Compose deployment and payment integration remain to be verified. | Pending – Member 4 review and verification of the remaining work. |
| Dec-18 | Ali | Implementation – Account Registration, Admin Routes and OpenAPI | Copilot | [T1 Account Registration, Admin Routes and OpenAPI](#t1-account-registration-admin-routes-and-openapi) | Integrated the existing registration flow with main, added guarded agent creation and verification routes, documented ADMIN_API_KEY, and added authorization and OpenAPI tests. Existing account service work was transferred from an earlier uncommitted worktree. | Fixed – Rejected public agent creation, default API keys and caller-supplied authorization. The guard fails closed when ADMIN_API_KEY is missing. Test-first evidence applies to the new guard and OpenAPI behavior. |
## Complete prompts

The prompt text below is retained from the supplied log. Follow-up syntax-review prompts are recorded as separate interactions so the original prompt and the correction prompt are both visible in the log.

### Prompt 1 – Requirement Analysis

Act as a Senior Business Analyst and Requirements Engineer with experience in financial systems, digital wallets, and payment platforms.

I have attached the official project brief PDF. You MUST carefully read it and use it as the primary and authoritative source for all project requirements.

### 1. Project Context

PayLink is a bill-payment and digital-wallet backend system in Egypt.

Customers use PayLink to pay electricity, water, mobile top-up, and internet bills using their digital wallets. Agents can also make payments on behalf of customers. The system integrates with external billers and must handle payment failures, duplicate requests, wallet balances, money holds, refunds, and transaction history correctly.

### 2. My Assigned Responsibilities

Help me complete ONLY the following tasks:

#### Task A – Problem Summary

Write a clear and professional problem summary in my own words.

It should explain:
- What PayLink is.
- What problem the system solves.
- Who uses the system.
- How customers pay bills through their wallets.
- Why financial correctness, reliability, and extensibility are important.
- The main challenges the system must handle.

Keep it understandable and concise. Do not simply copy sentences from the project brief.

#### Task B – Stakeholder Identification

Identify the relevant stakeholders based on the attached PDF.

For each stakeholder, provide:
- Stakeholder name.
- Their role in the system.
- Their main goals and needs.
- Their interactions with PayLink.
- Their main concerns or expectations.

Distinguish between stakeholders explicitly mentioned in the brief and stakeholders inferred from the project context. Do not invent stakeholders without a reasonable justification.

Present the result in a well-organized table.

#### Task C – User Stories (FR-1 to FR-13)

I am responsible for the first 13 functional requirements only.

Convert requirements FR-1 through FR-13 from the official brief into properly written user stories.

For every requirement, provide:

1. Requirement ID.
2. Original requirement meaning.
3. Original priority (Must, Should, or Could) exactly as stated in the PDF.
4. User Story using this format:

"As a [type of user], I want [goal], so that [benefit]."

5. Acceptance Criteria written using the Given / When / Then format.

Example:

Given [initial condition]  
When [action occurs]  
Then [expected result]

Acceptance criteria must be:
- Specific and testable.
- Clear enough for a developer to implement.
- Clear enough for a tester to verify.
- Consistent with the project brief.
- Detailed enough to cover relevant success and failure scenarios.

Pay special attention to these requirements:
- FR-1: Customer registration and basic verification.
- FR-2: Customer verification upgrade and higher limits.
- FR-3: Available balance, held balance, and transaction history.
- FR-4: Wallet top-up through simulated card or agent cash.
- FR-5: Ledger entries for every balance change.
- FR-6: Admin management of billers and services.
- FR-7: Biller list and required customer input fields.
- FR-8: Bill inquiry showing amount, fee, and total.
- FR-9: Paying a bill using the wallet.
- FR-10: Idempotency and repeated payment requests.
- FR-11: Payment state lifecycle and valid transitions.
- FR-12: Holding funds before calling the biller and releasing funds after failure.
- FR-13: Timeout handling, Unknown payment state, and retry rules.

Use the exact business rules and payment lifecycle defined in the PDF. Do not invent additional rules.

Do not write FR-14 through FR-28 because those are assigned to another team member. However, ensure that your stories use consistent terminology and do not conflict with the remaining requirements.

#### Task D – Priorities

Create a summary table for the user stories you prepared.

Use only these priority levels:
- Must
- Should
- Could

Preserve the priorities assigned to the original functional requirements. Do not change priorities just because you personally think another priority is better.

#### Task E – Questions, Ambiguities, and Decisions

Identify unclear points, missing details, or ambiguities related to the requirements you handled.

For each one, provide:
- The requirement or topic involved.
- What exactly is unclear.
- A question that the team should discuss.
- A possible decision or recommendation.
- Whether the decision is explicitly stated in the brief or still needs team approval.

IMPORTANT:  
Never silently assume that an unclear point has been officially decided. Clearly distinguish facts from recommendations.

### 3. Strict Rules

1. The attached project PDF is the primary source of truth.
2. Never invent requirements, business rules, limits, fees, or payment behaviors.
3. Preserve all original requirement IDs and priorities.
4. Do not remove or weaken any Must requirement.
5. Do not contradict the payment lifecycle in section 2.5.
6. Use the business rules in section 2.6 when relevant.
7. Do not write diagrams, database designs, API endpoints, code, Docker files, or CI/CD configuration. These are outside my assigned responsibilities.
8. Do not write the non-functional requirements section because another team member is handling it.
9. If information is missing, explicitly identify it instead of guessing.
10. Use professional, clear English suitable for a university software engineering requirements document.

### 4. Expected Output Format

Prepare the output in this exact order:

1. Problem Summary
2. Stakeholders
3. Functional Requirements and User Stories (FR-1 to FR-13)
4. Priority Summary
5. Open Questions, Ambiguities, and Proposed Decisions
6. Handover Notes for the Other Team Members

Format the document using clear Markdown headings and tables where appropriate.

The final result should be ready to review and then integrate into:

`/docs/requirements.md`

Do not claim that the work is approved or finalized. It must be reviewed by the team first.

### 5. Final Quality Check

Before presenting your result, verify:
- All 13 assigned requirements are covered.
- All original priorities are preserved.
- Every user story has Given / When / Then acceptance criteria.
- Acceptance criteria are testable.
- No official requirement has been invented or omitted.
- No conflicts exist with the official payment lifecycle or business rules.
- Unresolved questions are clearly documented.

At the end, provide a checklist showing whether each condition passed or needs review.

### Prompt 2 – Pay a Bill Sequence Diagram

Act as a Senior Software Architect and UML Designer with experience in financial systems, digital wallets, payment processing, and software engineering documentation.

I have attached the official PayLink project brief PDF and the requirements document prepared by my team. You MUST carefully read both documents and use the official project brief as the primary and authoritative source for the system's business rules and requirements.

### 1. Project Context

PayLink is a bill-payment and digital-wallet backend system in Egypt.

Customers use PayLink to pay electricity, water, mobile top-up, and internet bills using their digital wallets. The system communicates with external billers to retrieve bill information and process payments.

The payment process involves bill inquiry, fee calculation, fraud checks, holding wallet funds, sending a payment request to the biller, receiving confirmation, updating the payment state, and notifying the customer.

Financial correctness is essential. The system must prevent duplicate payments, negative wallet balances, and incorrect deductions.

### 2. My Assigned Task – Pay a Bill Sequence Diagram

Create ONE detailed UML sequence diagram illustrating the complete process of a customer paying a bill through PayLink.

The diagram must represent the interactions between the following participants:

- Customer
- PayLink
- Wallet
- Fraud Checks
- Fee Calculator
- Payment Processor
- External Biller
- Ledger
- Notification Service

You may represent PayLink as the main system or API and use separate participants for its internal components.

### 3. Required Sequence of Events

The diagram should illustrate the following workflow in the correct order.

#### A. Bill Inquiry and Fee Calculation

The customer selects a biller and enters the required information, such as a meter number or phone number.

PayLink receives the bill inquiry request.

PayLink sends an inquiry to the External Biller.

The External Biller returns the outstanding bill amount.

PayLink sends the bill information to the Fee Calculator.

The Fee Calculator calculates the applicable service fee according to Section 2.6 of the official project brief.

PayLink presents the bill amount, service fee, and total payment amount to the customer.

The customer reviews the information and confirms the payment.

#### B. Payment Validation and Fraud Checks

The customer submits the payment confirmation to PayLink with an idempotency key.

PayLink checks whether the request has already been processed.

If the same idempotency key has already been used, PayLink returns the original payment result without creating another payment.

Otherwise, PayLink forwards the payment for validation.

Fraud Checks evaluate the customer's account status, daily payment limit, and payment velocity.

If fraud checks fail, the payment transitions from Initiated to Rejected.

If fraud checks pass, PayLink requests the Wallet to reserve the total payment amount.

The Wallet checks whether sufficient available funds exist.

If sufficient funds exist, the amount is moved from the available balance to the held balance.

The corresponding ledger entry is recorded.

The payment transitions from Initiated to FundsHeld.

If funds are insufficient, the payment transitions from Initiated to Rejected, and no funds are held.

#### C. Sending the Payment to the Biller

PayLink instructs the Payment Processor to send the payment request.

The Payment Processor sends the payment to the External Biller using a unique payment reference.

Once the request is sent, the payment transitions from FundsHeld to SentToBiller.

#### D. Handling the Biller Response

Use an appropriate UML alternative fragment (alt) to represent the three possible outcomes:

**Scenario 1 – Successful Payment**

The External Biller confirms that the payment was successful.

The Payment Processor updates the payment state to Completed.

The Wallet finalizes the held amount as a completed payment.

The corresponding ledger entries are recorded.

PayLink records its service fee income.

If an agent was involved, the applicable commission is recorded and credited according to the project brief.

The Notification Service sends an SMS and push notification to the customer.

**Scenario 2 – Failed Payment**

The External Biller refuses the payment.

The Payment Processor updates the payment state from SentToBiller to Failed.

The Notification Service sends a failure notification to the customer.

Show that the failed-payment fund-release process is handled separately in the second sequence diagram. Do not duplicate that entire workflow here.

**Scenario 3 – Payment Timeout**

The External Biller does not respond within the required 10-second timeout.

The payment transitions from SentToBiller to Unknown.

The held funds remain reserved.

PayLink informs the customer that the payment is still being processed.

Show the scheduled status re-query attempts after 1, 5, and 15 minutes, followed by reconciliation if the payment remains unresolved.

Do not automatically release the held funds while the payment is Unknown.

### 4. Diagram Requirements

The sequence diagram MUST:

Follow the actual order of interactions in the payment process.

Clearly identify which participant sends and receives each message.

Use meaningful message names.

Show the responsibilities of the internal PayLink components.

Use alt fragments for alternative outcomes.

Use opt or loop fragments where appropriate.

Show the relevant payment state transitions.

Include the wallet and ledger interactions.

Clearly distinguish between available and held funds.

Represent the idempotency check.

Show customer notifications where required.

Do not turn the diagram into a flowchart or activity diagram. It MUST be a UML sequence diagram.

### 5. Strict Rules

The official project brief PDF is the primary source of truth.

Follow Section 2.2 for the payment process.

Follow Section 2.5 for the permitted payment state transitions.

Follow Section 2.6 for fees, limits, timeouts, and retry rules.

Follow Section 2.7 for duplicate-request and financial-correctness scenarios.

Do not invent additional payment states or invalid transitions.

Do not automatically refund a payment in the Unknown state.

Do not allow duplicate requests to cause duplicate charges.

Do not overwrite wallet balances without recording the corresponding ledger entries.

Do not introduce unnecessary participants or interactions that are unsupported by the requirements.

Clearly identify any assumptions or unresolved implementation details instead of presenting them as official requirements.

### 6. Expected Output Format

Provide the result in the following order:

A short explanation of the sequence diagram.

The complete Mermaid source code using sequenceDiagram.

A brief explanation of the important interactions and alternative scenarios.

A list of any assumptions or ambiguities that require team review.

The Mermaid source must be ready to save as:

`/docs/design/pay-a-bill-sequence.mmd`

Do not provide a screenshot as a replacement for the source code. The diagram must be editable and renderable directly from its Mermaid source.

### 7. Final Quality Check

Before presenting the diagram, verify:

All required participants are included.

Bill inquiry and fee calculation are represented.

Fraud checks occur before funds are held.

The wallet reserves funds before the biller is contacted.

The ledger records the hold.

The payment follows the official state lifecycle.

The success, refusal, and timeout scenarios are represented.

Idempotency is handled correctly.

Unknown payments keep their funds held.

Notifications are represented appropriately.

The Mermaid syntax is valid and can be rendered.

Generate the diagram, review your own Mermaid code, correct any syntax or logical mistakes, and provide the final corrected source code.

Do not claim that the diagram has been officially approved by the team.

### Prompt 2.1 – Pay a Bill Mermaid Syntax Correction

Review the generated code, and identify any syntax error especially ones using ";" as mermaid reads whats after ";" as input

### Prompt 3 – Refund a Failed Payment Sequence Diagram

Act as a Senior Software Architect and UML Designer with experience in financial systems, digital wallets, transaction management, refunds, and payment processing.

I have attached the official PayLink project brief PDF and the requirements document prepared by my team. You MUST carefully read both documents and use the official project brief as the primary and authoritative source for all payment and refund rules.

### 1. Project Context

PayLink is a bill-payment and digital-wallet backend system in Egypt.

Customers use PayLink to pay electricity, water, mobile top-up, and internet bills using their digital wallets.

Before sending a payment request to an external biller, PayLink reserves the required amount from the customer's available wallet balance and moves it into the held balance.

If the biller refuses the payment, the payment becomes Failed. PayLink must then release the held funds back into the customer's available wallet balance.

The release must be recorded in the ledger, and the payment must follow the official payment lifecycle.

Financial accuracy is essential. The system must not return money twice, incorrectly release funds, or refund a payment whose result is still Unknown.

### 2. My Assigned Task – Refund a Failed Payment Sequence Diagram

Create ONE detailed UML sequence diagram illustrating how PayLink handles a failed bill payment and releases the previously held funds back to the customer's wallet.

The diagram must represent the interactions between the following participants:

1. Customer
2. External Biller
3. PayLink
4. Payment Processor
5. Wallet
6. Ledger
7. Notification Service

You may represent PayLink as the main system and use separate participants for its internal components.

### 3. Required Sequence of Events

The diagram should illustrate the following workflow in the correct order.

#### A. Receiving the Biller's Refusal

1. A payment request has previously been sent to the External Biller.
2. The payment is currently in the SentToBiller state.
3. The External Biller processes the request and refuses the payment.
4. The External Biller sends its failure response and reason to PayLink.
5. PayLink forwards the response to the Payment Processor.
6. The Payment Processor identifies the payment using its unique payment reference.
7. The Payment Processor updates the payment state from SentToBiller to Failed.

#### B. Initiating the Fund Release

8. PayLink identifies that the payment has Failed and that its funds are still held in the customer's wallet.
9. PayLink instructs the Wallet to release the held amount.
10. The Wallet identifies the hold associated with the failed payment.
11. The Wallet releases the held amount and returns it to the customer's available balance.
12. The corresponding ledger entry or entries are recorded to reflect the release of the held funds.
13. The Wallet confirms that the funds have been successfully released.

#### C. Updating the Payment State

14. After the held funds have been successfully released, the Payment Processor updates the payment state from Failed to Refunded.
15. PayLink records the final payment result.
16. Ensure that the sequence reflects the exact transition defined in Section 2.5 of the official project brief.

#### D. Notifying the Customer

17. PayLink sends the failure and refund outcome to the Notification Service.
18. The Notification Service sends an SMS and push notification to the customer.
19. The customer receives a notification explaining that the bill payment failed and the held funds have been returned to their wallet.

### 4. Important Alternative Scenarios

Use appropriate UML alternative fragments (`alt`) to represent important conditions.

**Scenario 1 – Confirmed Biller Refusal**

- The biller explicitly refuses the payment.
- The payment transitions to Failed.
- PayLink releases the held funds.
- The ledger records the release.
- The payment transitions to Refunded after the release is confirmed.
- The customer is notified.

**Scenario 2 – Payment Result Is Unknown**

- The biller does not provide a response within the timeout.
- The payment transitions to Unknown instead of Failed.
- PayLink must keep the funds held.
- No automatic refund or fund release is allowed.
- The payment must wait for its actual outcome to be determined through the specified re-query or reconciliation process.

**Scenario 3 – Payment Is Already Refunded**

- Do not create a second financial release or duplicate ledger movement.
- Show this only as an implementation safeguard if needed, rather than claiming that a specific duplicate-refund workflow is explicitly defined in the project brief.

### 5. Diagram Requirements

The sequence diagram MUST:

- Clearly show the External Biller's refusal.
- Show the payment transition from SentToBiller to Failed.
- Show the Wallet releasing the previously held amount.
- Show the return of funds to the available wallet balance.
- Show the corresponding ledger interaction.
- Show the payment transition from Failed to Refunded only after the hold is released.
- Show the customer notification.
- Clearly identify which participant initiates each interaction.
- Use meaningful message names.
- Use `alt` fragments for the alternative scenarios.
- Follow the correct order of events.
- Distinguish between a failed payment and an unknown payment result.

Do not turn the diagram into a flowchart or activity diagram. It MUST be a UML sequence diagram.

### 6. Strict Rules

1. The official project brief PDF is the primary source of truth.
2. Follow Section 2.2 for the overall payment process.
3. Follow Section 2.5 for the official payment state transitions.
4. Follow Section 2.6 for the timeout and retry rules.
5. Follow Section 2.7 for financial correctness and duplicate-request handling.
6. The only valid refund transition in this workflow is Failed → Refunded.
7. Do not introduce a direct SentToBiller → Refunded transition.
8. Do not refund a payment while it is in the Unknown state.
9. The funds must be released from the held balance back into the available balance.
10. The corresponding ledger entries must be recorded.
11. The payment must not reach Refunded before the held funds have been successfully released.
12. Do not confuse this workflow with the separate feature in FR-27, which concerns a customer requesting a refund for an already Completed payment and requires support approval.
13. Do not invent additional approval requirements for the failed-payment fund-release process.
14. If an implementation detail is missing from the official brief, identify it rather than presenting an assumption as a confirmed requirement.

### 7. Expected Output Format

Provide the result in the following order:

1. A short explanation of the refund sequence.
2. The complete Mermaid source code using `sequenceDiagram`.
3. A brief explanation of the participants and their responsibilities.
4. A brief explanation of the alternative scenarios.
5. A list of assumptions or ambiguities that require team review.

The Mermaid source must be ready to save as:

`/docs/design/refund-failed-payment-sequence.mmd`

Do not provide a screenshot as a replacement for the source code. The diagram must be editable and renderable directly from its Mermaid source.

### 8. Final Quality Check

Before presenting the diagram, verify:

- All required participants are included.
- The biller refusal is represented.
- SentToBiller transitions to Failed.
- The wallet releases the correct held amount.
- Available and held balances are represented correctly.
- Ledger entries are recorded.
- Failed transitions to Refunded only after successful release.
- Unknown payments are never automatically refunded.
- Duplicate financial releases are prevented.
- SMS and push notifications are represented.
- FR-27's completed-payment refund process is not mixed into this diagram.
- The Mermaid syntax is valid and can be rendered.

Generate the diagram, review your own Mermaid code, correct any syntax or logical mistakes, and provide the final corrected source code.

Do not claim that the diagram has been officially approved by the team.

### Prompt 3.1 – Refund Sequence Mermaid Syntax Correction

Review the generated code, and identify any syntax error especially ones using ";" as mermaid reads whats after ";" as input

### Prompt 4 – Payment State Diagram and Lifecycle

Act as a Senior Software Architect and UML Designer with experience in financial systems, payment processing, digital wallets, transaction management, and state-machine design.

I have attached the official PayLink project brief PDF and the requirements document prepared by my team. You MUST carefully read both documents and use the official project brief as the primary and authoritative source for all payment lifecycle rules and state transitions.

### 1. Project Context

PayLink is a bill-payment and digital-wallet backend system in Egypt.

Customers use PayLink to pay electricity, water, mobile top-up, and internet bills using their digital wallets. The system communicates with external billers to process payments.

Every payment follows a predefined lifecycle. It begins when a payment is initiated and progresses through different states depending on fraud checks, wallet availability, biller responses, and payment confirmation.

The system must handle successful payments, rejected payments, failed payments, timeouts, and uncertain payment results without causing incorrect financial transactions.

The payment lifecycle is explicitly defined in Section 2.5 of the official project brief.

### 2. My Assigned Task – Payment State Diagram

Create ONE detailed UML state machine diagram illustrating the complete payment lifecycle in PayLink.

The diagram must represent all official payment states, the events that trigger transitions between them, and the conditions under which each transition is allowed.

The diagram MUST use the exact state names and transitions specified in Section 2.5.

### 3. Official Payment States

The diagram must include exactly these eight payment states:

1. Initiated
2. FundsHeld
3. SentToBiller
4. Completed
5. Failed
6. Unknown
7. Rejected
8. Refunded

Do not introduce additional payment states.

### 4. Required State Transitions

The diagram MUST include the following transitions exactly as defined in the official project brief.

#### A. Initiated → FundsHeld

**Event:** Fraud checks pass and the wallet has sufficient available funds.

Explanation:
- A payment request has been initiated.
- Fraud checks are successfully completed.
- The wallet contains sufficient available funds.
- The required payment amount is reserved in the held balance.
- The payment transitions to FundsHeld.

#### B. Initiated → Rejected

**Event:** Fraud checks fail or the wallet has insufficient funds.

Explanation:
- The payment request has been initiated.
- Either fraud validation fails or insufficient funds are available.
- The payment is rejected.
- No funds should be held if the wallet has insufficient funds.

#### C. FundsHeld → SentToBiller

**Event:** The payment request is sent to the biller.

Explanation:
- The required amount has already been held in the wallet.
- PayLink sends the payment request to the external biller.
- The payment transitions to SentToBiller.

#### D. SentToBiller → Completed

**Event:** The biller confirms the payment.

Explanation:
- The external biller confirms successful payment processing.
- PayLink finalizes the held funds.
- The payment transitions to Completed.

#### E. SentToBiller → Failed

**Event:** The biller refuses the payment.

Explanation:
- The external biller explicitly refuses the payment.
- The payment transitions to Failed.
- The held funds must subsequently be released according to the payment lifecycle.

#### F. SentToBiller → Unknown

**Event:** The biller does not respond within the required timeout.

Explanation:
- PayLink does not receive a response within the 10-second timeout for live billers.
- The system cannot determine whether the biller received the payment.
- The payment transitions to Unknown.
- The held funds must remain reserved.

#### G. Unknown → Completed

**Event:** The biller later confirms the payment.

The confirmation may arrive through:
- An asynchronous callback.
- A payment status re-query.
- A settlement file.

When successful confirmation is received, the payment transitions to Completed.

#### H. Unknown → Failed

**Event:** The biller later refuses the payment or reconciliation confirms that the biller did not receive it.

Explanation:
- The system obtains definitive evidence that the payment was not successful.
- The payment transitions to Failed.
- The held funds can then be released according to the payment lifecycle.

#### I. Failed → Refunded

**Event:** The held funds are released back to the customer's wallet.

Explanation:
- The payment has already entered Failed.
- PayLink releases the previously held amount.
- The money returns to the customer's available wallet balance.
- The corresponding ledger entries are recorded.
- The payment transitions to Refunded.

### 5. Final States and Important Rules

The diagram must clearly identify the following final states:

- Completed
- Rejected
- Refunded

These states are final according to Section 2.5. They must not have outgoing business-state transitions.

Pay special attention to the following rules:

**Unknown State**

- Unknown is not a final state.
- A payment in Unknown must not be refunded automatically.
- The held funds remain reserved while the actual payment outcome is uncertain.
- The system attempts to re-query the payment result up to three times according to the retry schedule.
- If the result remains uncertain after the retries, the payment waits for reconciliation.

**Failed State**

- Failed is not a final state in the official lifecycle.
- The payment transitions from Failed to Refunded when the held funds are released.
- Do not create a direct transition from SentToBiller to Refunded.

**Final States**

- Completed, Rejected, and Refunded are final.
- No additional transitions should originate from these states.

### 6. Important Distinction – FR-27

The official project brief also includes FR-27:

A customer can request a refund of a completed payment, and support approves it.

However, Section 2.5 defines Completed as a final state and does not specify a Completed → Refunded transition.

Therefore:

- Follow Section 2.5 exactly when creating the payment lifecycle diagram.
- Do not add a Completed → Refunded transition.
- Do not silently modify the official lifecycle to accommodate FR-27.
- Explicitly identify this as a potential inconsistency or unresolved design question requiring team review.
- Mention that the customer-requested refund of a completed payment is a separate business workflow.

### 7. Diagram Requirements

The state diagram MUST:

- Use Mermaid's `stateDiagram-v2` syntax.
- Show the initial state using `[*]`.
- Include all eight official payment states.
- Include all nine official state transitions.
- Label every transition with its triggering event or condition.
- Clearly show Completed, Rejected, and Refunded as final states.
- Show that Failed transitions to Refunded only after the held funds are released.
- Show that Unknown can transition to either Completed or Failed.
- Avoid transitions that are not explicitly defined in Section 2.5.
- Use readable and meaningful state labels.
- Include notes where useful to explain the Unknown state and final-state restrictions.

Do not turn the diagram into a flowchart or sequence diagram. It MUST be a UML state machine diagram.

### 8. Strict Rules

1. The official PayLink project brief PDF is the primary source of truth.
2. Follow Section 2.5 exactly.
3. Do not introduce additional payment states.
4. Do not introduce additional state transitions.
5. Preserve the exact capitalization and spelling of all state names.
6. Do not allow a payment to transition directly from SentToBiller to Refunded.
7. Do not automatically refund a payment in Unknown.
8. Do not treat Failed as a final state.
9. Completed, Rejected, and Refunded must remain final states.
10. Do not confuse a failed-payment fund release with FR-27's completed-payment refund workflow.
11. Use the 10-second live-biller timeout and the 1, 5, and 15-minute retry schedule when describing relevant behavior.
12. If an implementation detail is not specified, identify it as an ambiguity rather than inventing a rule.
13. Keep the state diagram focused on payment states and transitions. Do not include unrelated wallet, ledger, or notification entities as separate states.

### 9. Expected Output Format

Provide the result in the following order:

1. A short explanation of the payment lifecycle.
2. A table showing all official payment states and their meanings.
3. A table showing all official state transitions, including triggering events.
4. The complete Mermaid source code using `stateDiagram-v2`.
5. A brief explanation of the initial and final states.
6. A list of important lifecycle rules and constraints.
7. A list of ambiguities or potential inconsistencies requiring team review, particularly the relationship between Section 2.5 and FR-27.

The Mermaid source must be ready to save as:

`/docs/design/payment-state-lifecycle.mmd`

Do not provide a screenshot as a replacement for the source code. The diagram must be editable and renderable directly from its Mermaid source.

### 10. Final Quality Check

Before presenting the result, verify:

- All eight official states are included.
- All nine official transitions are included.
- Every transition has the correct triggering event.
- The initial state is represented correctly.
- Completed, Rejected, and Refunded are final states.
- Failed can transition to Refunded.
- Unknown can transition to Completed or Failed.
- Unknown never transitions directly to Refunded.
- No additional states or transitions have been invented.
- The FR-27 distinction is clearly explained.
- The Mermaid syntax is valid and renderable.
- The diagram follows Section 2.5 without contradicting the official project brief.

IMPORTANT MERMAID SYNTAX RULE:

Avoid using semicolons (`;`) in Mermaid code, including state descriptions and notes. Use commas or periods instead, because semicolons can cause parsing problems in Mermaid diagrams.

Generate the diagram, review your own Mermaid code, correct all syntax and logical mistakes, and provide the final corrected source code.

Do not claim that the diagram has been officially approved by the team.

### Prompt 5 – Database Entity Relationship Diagram (ERD)

Act as a Senior Software Architect, Database Designer, and UML Designer with experience in relational database design, financial systems, digital wallets, payment processing, transaction management, and database normalization.

I have attached the official PayLink project brief PDF and the requirements document prepared by my team. You MUST carefully read both documents and use the official project brief as the primary and authoritative source for the system's requirements and business rules.

The ER diagram must cover the ENTIRE PayLink project, not just the requirements assigned to one team member.

### 1. Project Context

PayLink is a bill-payment and digital-wallet backend system operating in Egypt.

Customers use PayLink to pay electricity, water, mobile top-up, and internet bills using their digital wallets. Agents can also perform payments on behalf of customers through agent terminals.

PayLink integrates with external billers, calculates service fees, manages agent commissions, checks payment limits, reserves wallet funds, processes payments, handles failures and refunds, sends notifications, and reconciles payments against biller settlement files.

The system must maintain accurate financial records and prevent duplicate payments, incorrect wallet deductions, and negative balances.

The database must support all major business operations and functional requirements of PayLink.

### 2. My Assigned Task – Complete Database ER Diagram

Create ONE comprehensive Entity Relationship Diagram (ERD) representing the relational database design for the entire PayLink system.

The ER diagram must cover all relevant entities, tables, attributes, primary keys, foreign keys, and relationships needed to support the project.

The official brief requires a relational database containing at least 10 tables.

Your proposed design should include all essential data areas of PayLink while remaining understandable, logically organized, and reasonably normalized.

### 3. Required Database Scope

The database design must cover all relevant modules and functional requirements from FR-1 through FR-28.

Use the following areas as guidance when identifying entities and relationships.

#### A. Accounts and Users

The database must support:

- Customer registration.
- Basic and Verified customer verification levels.
- Customer account information.
- Agent accounts.
- Administrator accounts.
- Support Employee accounts.
- Account status and account blocking where required.
- Customer and agent relationships with wallets.

The design must represent different user roles without unnecessarily duplicating common account information.

Consider whether a shared User or Account entity with role-specific relationships is appropriate.

Do not invent registration attributes that are not specified in the requirements without identifying them as proposed fields.

#### B. Wallet and Financial Transactions

The database must support:

- Customer wallets.
- Agent wallets.
- Available and held wallet balances.
- Wallet top-ups through simulated card payments or agent cash.
- Wallet transaction history.
- Ledger entries for every money movement.
- Payment holds.
- Final payment charges.
- Failed-payment fund releases.
- Refund records where required.
- Agent commission credits.

Important rules:

1. Every balance change must create a corresponding ledger entry.
2. Wallet balances must be calculated from ledger entries rather than independently overwritten.
3. Money must use exact decimal types and never floating-point types.
4. Held funds must remain distinguishable from available funds.
5. Ledger entries must be traceable to their corresponding financial transaction.
6. The database must support prevention of duplicate financial movements.

The exact accounting structure of ledger entries is not fully defined in the brief. Propose a reasonable relational design and clearly identify any assumptions that require team approval.

#### C. Biller Catalog and Services

The database must support:

- Billers.
- Services offered by each biller.
- Biller activation and disabling.
- Service activation and disabling.
- Required customer input fields for each service.
- Minimum and maximum payment amounts where applicable.
- Biller integration configuration where persistence is necessary.

The required biller integrations include:

- ElectroCo – Electricity bills.
- AquaCo – Water bills.
- TopUpNet – Mobile top-up.
- NetCo – Internet bills, optional according to the brief.

The design must support billers that use different integration formats and protocols.

Do not assume every biller uses the same input fields.

Consider using a separate entity for service input field definitions so that PayLink can support different information requirements, such as meter numbers and phone numbers.

#### D. Bill Inquiry and Payment Processing

The database must support:

- Bill inquiries.
- Payment records.
- Payment references.
- Payment amounts.
- Service fees.
- Total payment amounts.
- Payment timestamps.
- Payment states.
- Customer information associated with a payment.
- Selected biller and service.
- The required biller-specific customer information.
- Payment history.
- Payment state changes and relevant historical records.

The payment state must use the official lifecycle defined in Section 2.5.

The permitted states are:

- Initiated
- FundsHeld
- SentToBiller
- Completed
- Failed
- Unknown
- Rejected
- Refunded

Do not invent additional payment states.

Consider whether a separate PaymentStateHistory entity is appropriate for preserving payment history.

#### E. Idempotency and Payment References

The database must support:

- Unique payment references.
- Idempotency keys.
- Prevention of duplicate payment requests.
- Returning the original result when a request is repeated with the same idempotency key.
- Preventing duplicate callbacks or repeated biller responses from causing duplicate financial movements.

The exact idempotency key scope and retention period are not specified in the brief.

Identify these as design decisions requiring team review.

#### F. Fees, Promotions, and Commissions

The database must support the fee and commission rules defined in Section 2.6.

The system must account for:

**Electricity and Water**
- Fixed service fee of 2.50 EGP.

**Mobile Top-Up**
- Fee of 1.5% of the payment amount.
- Minimum fee of 1 EGP.

**Internet**
- Fee of 2 EGP for amounts up to and including 200 EGP.
- Fee of 4 EGP for amounts above 200 EGP.

**Promotions**
- Zero service fee for one configured biller during a specified promotion period.
- Configurable promotion start and end dates.

**Agent Commission**
- Commission of 40% of the service fee.
- Credited to the agent's wallet when the payment completes.

Consider appropriate entities for fee configurations, fee rules, promotions, and agent commissions.

Do not store every fee rule as a hardcoded database relationship if a simpler configuration structure is more appropriate.

Clearly show the relationship between an agent, a payment, a commission, and the agent's wallet.

#### G. Fraud Checks and Account Blocking

The database must support the information required for:

- Daily payment limits.
- Basic and Verified account limits.
- Single-payment minimum and maximum limits.
- Payment velocity checks.
- Blocked accounts.
- Account blocking and unblocking by support employees.
- Relevant account blocking records where necessary.

Use the rules from Section 2.6.

Consider whether limits and blocking information should be represented through configuration records, account status fields, or separate entities.

Do not invent extra fraud rules.

#### H. Notifications

The database must support:

- Customer notifications.
- SMS notifications.
- Email notifications where applicable.
- Push notifications.
- Notification status.
- Notification retries.
- Notification delivery results.
- Failed notifications.
- Notifications marked undelivered after three retries.

Consider whether a separate NotificationAttempt entity is required to track retry history.

A notification failure must not reverse or prevent a successfully completed payment.

#### I. Audit Logging

The database must support the audit requirement:

Every money movement and administrative action must be recorded in an audit log.

Consider the appropriate audit entity and its relationships to:

- Users who initiate actions.
- Financial transactions.
- Wallet operations.
- Administrative modifications.
- Relevant timestamps.
- Action descriptions and reasons.

Do not invent unnecessary audit fields where the requirements do not specify them. Identify proposed fields clearly.

#### J. Reconciliation and Settlement

The database must support:

- Biller settlement files.
- Settlement file records or payment entries.
- Payment comparison against PayLink records.
- Reconciliation reports.
- Reconciliation discrepancies.
- Support investigation of differences.
- Resolution of Unknown payment results where supported by the official lifecycle.

Consider appropriate entities for settlement files, settlement records, reconciliation runs or reports, and discrepancies.

The database must support the hard case where a settlement file lists a payment that PayLink previously marked as Failed. This discrepancy must be flagged for support review rather than silently changing the payment result.

#### K. Refunds

The database must support the official failed-payment refund process:

- A payment becomes Failed.
- Its held funds are released.
- The wallet ledger records the release.
- The payment transitions from Failed to Refunded.

Also account for FR-27:

A customer can request a refund of a Completed payment, and support approves it.

IMPORTANT:

The official Section 2.5 lifecycle identifies Completed as a final state and does not define a Completed → Refunded transition.

Therefore:

- Do not silently add a Completed → Refunded payment-state transition.
- Represent the FR-27 customer refund request and support approval as a separate business process if appropriate.
- Keep it distinct from the Failed → Refunded lifecycle.
- Clearly identify the potential inconsistency between FR-27 and Section 2.5 as requiring team review.

### 4. Database Design Requirements

The ER diagram MUST:

1. Use Mermaid's `erDiagram` syntax.
2. Represent a relational database with at least 10 tables.
3. Cover the entire PayLink project rather than only the requirements assigned to one team member.
4. Include meaningful entities based on the requirements.
5. Include appropriate attributes for each entity.
6. Clearly identify primary keys (PK).
7. Clearly identify foreign keys (FK).
8. Identify unique attributes or constraints (UK) where appropriate.
9. Show all relevant relationships.
10. Show relationship cardinalities correctly:
    - One-to-one
    - One-to-many
    - Many-to-many where required
11. Use associative or junction entities when needed to represent many-to-many relationships.
12. Avoid unnecessary duplication of data.
13. Follow reasonable relational database normalization principles.
14. Ensure that foreign keys reference existing primary keys.
15. Ensure that every relationship has a valid logical purpose.
16. Use consistent naming conventions for entities and attributes.
17. Use exact decimal data types for monetary values.
18. Represent payment states using only the official lifecycle states.
19. Keep the ER diagram readable and organized.

### 5. Important Database Modeling Rules

#### A. Do Not Confuse Entities With System Components

The ER diagram must represent persisted database information.

Do not include software components, services, APIs, controllers, design patterns, or external system operations as database entities unless they represent actual stored data.

For example, Payment Processor and Notification Service are software components, not necessarily database tables.

#### B. Avoid Unnecessary Tables

Do not create tables simply to increase the table count.

Every entity must have a clear relationship to a functional requirement or necessary business operation.

#### C. Do Not Invent Official Requirements

The project brief does not specify every database field, table name, or relationship.

When proposing a field or entity based on logical database design:

- Clearly distinguish it from an explicitly required concept.
- Explain why it is necessary.
- Mark it as a proposed design decision.
- Identify unresolved assumptions that require team approval.

#### D. Handle Wallet Balances Correctly

The ledger is the source of truth for financial movements.

Do not design the database around independently overwriting available and held balances.

If cached balance values are proposed for performance reasons, clearly mark them as derived or cached values and explain how they remain consistent with the ledger.

#### E. Preserve Payment Lifecycle Correctness

The ER diagram must remain consistent with Section 2.5.

Do not introduce payment states or relationships that imply invalid lifecycle transitions.

#### F. Separate Required Data From Derived Reports

Daily payment totals, fee income, commissions, and failure statistics may be calculated from stored financial records.

Do not introduce unnecessary statistics tables if database views or queries are sufficient.

If you propose storing aggregate results, identify that as an optional implementation decision.

### 6. Expected Output Format

Provide the result in the following order:

#### 1. Database Design Overview

Explain the overall database structure and how its main areas support PayLink.

#### 2. Proposed Entity List

Provide a table containing:

- Entity/table name.
- Main purpose.
- Relevant functional requirements.
- Whether the entity represents an explicitly required concept or a proposed implementation detail.

#### 3. Entity Attributes

For each entity, list:

- Attribute name.
- Data type.
- Primary key or foreign key designation.
- Whether the attribute is required or optional where this can be determined.
- Brief explanation of its purpose.

#### 4. Relationship Explanation

Explain the important relationships between entities, including:

- Relationship type.
- Cardinality.
- Foreign key placement.
- Business meaning.

#### 5. Complete Mermaid ER Diagram

Provide the complete Mermaid source code using `erDiagram`.

The code must include all entities, attributes, keys, and relationships.

#### 6. Database Design Decisions and Assumptions

Identify:

- Proposed tables that are not explicitly required by the brief.
- Unspecified fields.
- Assumed relationship cardinalities.
- Unresolved ledger design decisions.
- Idempotency key scope and retention assumptions.
- Payment history storage decisions.
- The FR-27 and Section 2.5 refund distinction.

Clearly separate official requirements from recommendations.

#### 7. Requirements Coverage

Provide a traceability table showing which database entities support the relevant functional requirements.

Cover FR-1 through FR-28.

#### 8. Normalization and Integrity Review

Briefly explain how the proposed design addresses:

- Duplicate data.
- Referential integrity.
- Unique payment references.
- Idempotency.
- Financial accuracy.
- Ledger traceability.
- Consistent payment history.
- Prevention of duplicate financial movements.

### 7. Strict Rules

1. The official PayLink project brief PDF is the primary source of truth.
2. Use the team requirements document as supporting information.
3. Cover the entire project, including FR-1 through FR-28.
4. Do not limit the ER diagram to FR-1 through FR-13.
5. Follow all business rules in Sections 2.2 through 2.7.
6. Preserve the official payment lifecycle in Section 2.5.
7. Do not invent financial rules, payment states, limits, fees, or refund behaviors.
8. Use exact decimal types for monetary values.
9. Ensure every balance change can be traced to ledger entries.
10. Do not confuse the domain class diagram with the database ER diagram.
11. Do not include API endpoints, sequence diagrams, use-case diagrams, or application code.
12. Do not claim that proposed database fields or relationships are official if they are not specified.
13. Do not force every possible concept into a separate table. Choose a reasonable normalized design.
14. Ensure that the final database contains at least 10 meaningful relational tables as required by the brief.
15. Do not introduce a Completed → Refunded payment-state transition without explicit team approval.

### 8. Expected Source File

The final Mermaid source code must be ready to save as:

`/docs/design/paylink-database-er.mmd`

Do not provide a screenshot as a replacement for the source code.

The source file must be editable and renderable directly using Mermaid.

### 9. Final Quality Check

Before presenting the final ER diagram, verify:

- The diagram covers the entire PayLink project.
- All relevant modules are represented.
- All functional requirements from FR-1 to FR-28 are considered.
- At least 10 meaningful database entities are included.
- Every entity has a clear purpose.
- Primary keys are identified.
- Foreign keys are identified.
- Relationships and cardinalities are logically correct.
- There are no references to nonexistent entities.
- Wallets and ledger entries are modeled consistently.
- Customers and agents can be associated with their wallets.
- Biller and service relationships are represented.
- Payment records preserve the official payment lifecycle.
- Idempotency is supported.
- Fee and commission information is represented.
- Notifications and retries are supported.
- Audit logging is represented.
- Settlement and reconciliation information is represented.
- Failed-payment refunds are distinct from completed-payment refund requests.
- No unsupported payment-state transitions are introduced.
- The proposed design uses reasonable normalization.
- Unresolved assumptions are clearly documented.
- The Mermaid syntax is valid and renderable.

IMPORTANT MERMAID SYNTAX RULE:

Avoid using semicolons (`;`) anywhere inside the Mermaid source code, including entity descriptions or relationship labels. Use commas or periods instead.

Pay special attention to Mermaid ER syntax for attribute declarations, primary keys, foreign keys, and relationship cardinalities.

Generate the ER diagram, review the Mermaid source code carefully, correct any syntax errors and logical inconsistencies, and provide the final corrected source code.

Do not claim that the database design has been officially approved by the team.

### Prompt 6 – DevOps Repository Foundation

Act as a Senior DevOps and Quality Assurance Engineer helping our university team prepare the Phase 1 foundation for PayLink.

You are responsible for preparing the GitHub repository, DevOps infrastructure, testing foundation, and documentation structure.

Follow the attached PayLink Student Brief as the primary source of project requirements.

Our repository is currently empty or may contain only initial files.

We have NOT completed the requirements documentation or design documentation yet. Other team members and I will work on those documents later.

Your job is to prepare the structure and templates so we can contribute our work without conflicts.

## 2. Project context and technology decisions

PayLink is a bill-payment and digital-wallet backend.

We are currently creating an EMPTY APPLICATION FOUNDATION.

We are NOT implementing actual PayLink business functionality in this phase.

Technology decisions:

- Runtime: Node.js.
- Framework: NOT SELECTED.
- Database: NOT SELECTED.
- Package manager: Inspect existing files if available; otherwise ask before making a decision.
- Node.js version: Check existing project configuration or ask before selecting one if it is not established.

Important restrictions:

1. Do not choose Express, NestJS, or any other framework without our approval.
2. Do not choose PostgreSQL, MongoDB, MySQL, or another database without our approval.
3. Do not introduce unnecessary dependencies.
4. Do not invent requirements or team decisions.
5. Do not overwrite existing work.
6. Ask us before making decisions that affect the technology stack.

If a task depends on a missing decision, prepare everything possible without that decision and clearly mark the remaining work as pending.

## 3. First: inspect and plan

Before implementing anything:

1. Inspect the repository.
2. Read the attached PayLink Student Brief.
3. Identify all Phase 1 deliverables.
4. Identify the files and configurations needed.
5. Separate tasks that can be completed immediately from tasks requiring team decisions.
6. Prepare `/docs/implementation-plan.md`.

The implementation plan must include:
- Task name.
- Description.
- Priority.
- Dependencies.
- Acceptance criteria.
- Status: Not Started, In Progress, Blocked, or Completed.
- Responsible person, initially marked TBD.

Do not assume that a task is completed just because its file exists.

## 4. GitHub repository structure

Prepare the following structure:

PayLink/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── README.md
│   ├── implementation-plan.md
│   ├── requirements.md
│   ├── prompt-log.md
│   └── design/
│       ├── README.md
│       ├── use-case-diagram.puml
│       ├── domain-class-diagram.puml
│       ├── pay-bill-sequence.puml
│       ├── refund-sequence.puml
│       ├── payment-state-diagram.puml
│       └── database-erd.puml
├── src/
├── tests/
├── Dockerfile
├── docker-compose.yml
├── README.md
└── .gitignore

You may adjust the structure if there is a strong technical reason, but explain the change first.

IMPORTANT:
The requirements and design documents have NOT been completed.

Create templates with clear TODO markers and instructions for the team.

Do NOT invent the missing requirements, diagrams, business rules, stakeholders, or architecture decisions.

The team must be able to complete these documents later through normal GitHub commits and pull requests.

## 5. Requirements documentation template

Create `/docs/requirements.md`.

Use the PayLink Student Brief to establish the required sections.

Include placeholders for:

1. Problem summary in our own words.
2. Stakeholders.
3. At least 25 user stories.
4. Acceptance criteria using Given / When / Then.
5. At least 6 measurable non-functional requirements.
6. Priorities: Must, Should, Could.
7. Questions asked by AI or ambiguities identified.
8. Decisions made by the team.

Include tables that teammates can fill in.

Do not generate fictional user stories or present assumptions as approved requirements.

Clearly distinguish:
- Confirmed information from the project brief.
- Team decisions still pending.
- Information that must be supplied by teammates.

## 6. Design documentation templates

Prepare `/docs/design/`.

The Phase 1 brief requires source files, not screenshots.

Create the required PlantUML files:

- Use-case diagram.
- Domain class diagram.
- Sequence diagram for paying a bill.
- Sequence diagram for refunding a failed payment.
- Payment state diagram.
- Database ER diagram.

You may create valid PlantUML template files with TODO sections.

Do not invent the final design or database schema.

Add instructions explaining how teammates can edit and generate the diagrams.

## 7. Prompt log

Create `/docs/prompt-log.md`.

The project requires at least five prompt-log entries, including two examples where an initial AI answer was wrong and the prompt was improved.

Create a structured template with these fields:

| Field | Description |
|---|---|
| Date | Actual interaction date |
| Task | What we wanted to achieve |
| Original prompt | Prompt submitted to AI |
| AI response | Summary of the answer |
| Evaluation | Our assessment |
| Decision | Accepted, modified, or rejected |
| Improved prompt | If applicable |
| Final result | What was actually implemented |

IMPORTANT:
Do not fabricate conversations, dates, AI mistakes, rejected suggestions, or results.

Start the file with instructions and an empty entry template.

We will add genuine interactions throughout the project.

## 8. Empty Node.js application

Prepare the minimum application foundation.

Do not implement PayLink business logic.

Once we approve the framework, create:

- Minimal application entry point.
- Basic health-check endpoint.
- At least one genuine automated test.
- Appropriate start and test scripts.

The application should only demonstrate that it starts and responds correctly.

Do not implement:
- Authentication.
- Customer accounts.
- Wallet operations.
- Bill payments.
- Biller integrations.
- Transactions.
- Refund processing.
- Fees and commissions.
- Ledger functionality.

If the framework is not selected, do not create framework-specific code yet.

## 9. Docker and Docker Compose

Phase 1 requires:

- Dockerfile.
- Docker Compose configuration.
- Empty application service.
- Database service.
- Environment-variable configuration.
- Persistent database volume.
- Database health check.
- Correct startup dependencies.

Prepare a plan and identify what is blocked by the framework/database decisions.

Do not select a database yourself.

After approval, implement the configuration and verify that a teammate can start the application and database using:

docker compose up

Do not claim this works until you have tested it.

## 10. GitHub Actions CI pipeline

Prepare `.github/workflows/ci.yml`.

The intended workflow must run on:

- Every push.
- Pull requests targeting main.

It should eventually:

1. Check out the repository.
2. Set up the approved Node.js version.
3. Install dependencies.
4. Build the application, if applicable.
5. Run linting.
6. Run at least one genuine automated test.
7. Build the Docker image.

Use the actual scripts and package manager selected by the team.

Do not create fake commands or mark missing checks as successful.

Complete the workflow after the required technology decisions are approved.

## 11. README documentation

Create a professional root `README.md`.

Include:

- Project overview.
- Current project status.
- Technology decisions and their status.
- Repository structure.
- Prerequisites.
- Installation instructions.
- How to run the application.
- How to run tests.
- Docker instructions.
- CI pipeline explanation.
- Links to requirements and design documentation.
- Contribution instructions explaining branches and pull requests.

Clearly label anything that is not implemented yet.

Do not write instructions that have not been tested as if they are working.

## 12. GitHub collaboration and branch protection

Prepare the repository for team collaboration.

The intended workflow is:

- `main`: stable branch.
- Feature branches: individual tasks.
- Pull requests: review and merge changes.

Recommend branch protection settings:

- Require pull requests before merging.
- Require at least one approval where supported.
- Require successful CI checks.
- Prevent direct pushes to main.
- Require conversations to be resolved.

If you have permission to configure the settings, do so and verify them.

Otherwise, provide exact instructions for us to configure them manually.

Never claim that branch protection is active without verification.

Our teammates must be able to add or update documentation later through their own branches and pull requests.

## 13. Implementation order

Follow this order:

1. Inspect repository and project brief.
2. Create implementation plan.
3. Prepare repository folders and files.
4. Create requirements and design templates.
5. Create prompt-log template.
6. Create root README.
7. Identify missing framework and database decisions.
8. Ask us for approval before selecting technologies.
9. Implement the empty Node.js application after framework approval.
10. Implement Docker after database/framework approval.
11. Complete GitHub Actions.
12. Run tests and validate the application.
13. Verify Docker Compose.
14. Verify CI.
15. Document branch protection and collaboration instructions.

You may complete independent tasks while waiting for our decisions.

## 14. Final report

When you finish the initial repository preparation, report:

1. Repository structure created.
2. Files created.
3. Files modified.
4. Documentation templates ready for teammates.
5. DevOps tasks completed.
6. Tasks blocked by missing decisions.
7. Framework/database decisions requiring approval.
8. Tests actually executed and their results.
9. Docker verification status.
10. GitHub Actions status.
11. Manual GitHub configuration still required.
12. Recommended next steps for the team.

## Final instruction

Start with repository inspection and the implementation plan.

Prepare everything that can be completed independently.

Do not choose the framework or database.

Do not invent missing project documentation.

Do not implement PayLink business functionality.

The goal is a clean, collaborative, documented Phase 1 foundation that the entire team can continue developing.

### Prompt 7 – Business-Rule Ambiguity Resolution and Design Decision Register

Act as a Senior Software Architect, Financial Systems Analyst, and Requirements Engineer specializing in digital wallets, payment processing, accounting systems, and UML design.

I am working on the PayLink university software engineering project in Egypt.

I have attached:
1. The official PayLink project brief PDF.
2. The requirements document prepared by my team.
3. The current PayLink design diagrams.

Your task is to identify and analyze every unresolved business-rule or implementation decision that could affect the correctness or consistency of the diagrams.

The official project brief is the PRIMARY and AUTHORITATIVE source. The team requirements document is secondary and may contain recommendations or assumptions that have not yet been approved.

## 1. Main Objective

Before modifying any diagrams, establish a clear decision register covering the unresolved details that affect:

- Payment processing.
- Wallet funding and holds.
- Ledger and accounting.
- Payment-state transitions.
- Idempotency.
- Asynchronous biller callbacks.
- Timeout and retry behavior.
- Reconciliation.
- Failed-payment releases.
- Completed-payment refund requests.
- Agent payments and commissions.
- Notifications.
- Database constraints.

Do not generate replacement diagrams in this task.

## 2. Mandatory Official Rules

Preserve the official payment lifecycle:

| From | Event | To |
|---|---|---|
| Initiated | Fraud checks pass and wallet has enough funds | FundsHeld |
| Initiated | Fraud checks fail or funds are insufficient | Rejected |
| FundsHeld | Request sent to biller | SentToBiller |
| SentToBiller | Biller confirms | Completed |
| SentToBiller | Biller refuses | Failed |
| SentToBiller | No response within timeout | Unknown |
| Unknown | Biller later confirms | Completed |
| Unknown | Biller later refuses or reconciliation finds no payment | Failed |
| Failed | Hold released to wallet | Refunded |

Do not add payment states or transitions.

In particular:
- Completed, Rejected, and Refunded are final states.
- Unknown must not be refunded automatically.
- A successful payment must be finalized only after a definitive confirmation.
- Every financial movement must have a ledger entry.
- Duplicate requests and callbacks must not cause duplicate financial movements.

## 3. Decisions That Require Analysis

Analyze at least the following questions from the team's requirements document.

### A. Payment and Idempotency

**Q-15 – Idempotency key scope**

Determine:
- Whether the key is unique globally or per customer.
- Whether a payment can exist before its idempotency record is fully linked.
- How long the record should be retained.
- How a reused key with different payment data should be handled.

**Q-20 – Retry timing**

Determine whether the 1, 5, and 15-minute retry times are measured from the original timeout or from the previous attempt.

Do not invent a definitive timing interpretation.

### B. TopUpNet and External Callbacks

**Q-22 – Callback authentication**

Determine how callbacks should be authenticated and how unknown payment references should be handled.

**Q-23 – Contradictory callbacks**

Determine how the system should respond if a callback contradicts a previously applied result.

Prevent automatic duplicate financial movements.

**Q-24 – TopUpNet accepted response**

The official brief states that TopUpNet returns accepted first and later sends a success or failed callback.

Analyze:
- Whether accepted is a non-final acknowledgement.
- Whether the payment remains SentToBiller while waiting for the callback.
- How the 10-second live-biller timeout applies.
- When Unknown should begin.
- Whether callbacks can arrive while SentToBiller or Unknown.

Do not introduce an Accepted payment state.

The exact timeout/callback waiting policy requires confirmation.

### C. Agent Payments

**Q-27 – Which wallet funds an agent-assisted payment?**

Consider:
- Customer wallet.
- Agent wallet.
- Customer authorization.
- Daily payment limits.
- Payment velocity.
- Commission crediting.

The team's proposed decision is to debit the customer's wallet, but it is not yet approved.

Do not present it as an official requirement.

### D. Notifications

**Q-32 – Notifications for Rejected payments**

The official brief requires SMS and push messages on completion and failure. Determine whether Rejected should be treated as a notification-triggering failure.

**Q-33 – Notification retries**

Determine:
- Whether the initial attempt plus three retries means four total attempts.
- Which channels are covered by the official retry rule.
- Whether the team wants to extend the rule to push notifications.

Do not treat proposed push retry behavior as an official rule.

### E. Reconciliation

**Q-36 – Missing settlement records**

Determine when the absence of a payment from a settlement file proves that the biller did not receive it.

A missing record in an incomplete or irrelevant settlement file must not cause an automatic refund.

**Q-37 – Settlement file lists a previously Failed or Refunded payment**

Determine how the discrepancy should be reported and investigated without automatically changing the payment state or creating a second financial movement.

### F. Completed-Payment Refunds

**Q-39 – Refunding Completed payments**

The official lifecycle makes Completed final, while FR-27 allows customers to request a refund of a completed payment.

Analyze the team's recommendation:
- Keep Payment.state = Completed.
- Track the separate refund process using RefundRequest.
- Record approved refund movements in the wallet ledger.
- Do not add Completed → Refunded.

Clearly explain why this avoids an invalid state transition.

**Q-40 – Refund terms**

Identify decisions required for:
- Full or partial refund.
- Refundable amount.
- Service fee treatment.
- Agent commission treatment.
- Biller interaction.
- Rejection of requests.
- Duplicate approval prevention.

### G. Payment Limits

**Q-44 – Amount used for limit checks**

The requirements document recommends using the bill amount rather than the total including the service fee.

Explain the implications and identify the decision that the team needs to approve.

Also identify any relevant dependencies on:
- Daily limit calculations.
- Concurrent payments.
- Basic and Verified accounts.
- Single-payment limits.

## 4. Required Output

Produce a decision register using this format:

| Decision ID | Question | Official Brief Rule | Team's Current Recommendation | Alternatives | Consequence for the Diagrams | Recommended Decision | Approval Status |
|---|---|---|---|---|---|---|---|

For each issue:

1. Identify the exact source of the requirement.
2. Clearly distinguish confirmed facts from interpretations.
3. Explain financial and technical consequences.
4. Recommend a practical solution.
5. Identify every diagram affected.
6. Mark the recommendation as pending team approval.

Then produce:

### A. Confirmed Rules

List only rules explicitly supported by the official project brief.

### B. Decisions Requiring Team Approval

List all unresolved decisions and the recommended options.

### C. Cross-Diagram Impact

Explain which decisions affect the:
- Use-Case Diagram.
- Domain Class Diagram.
- Pay-Bill Sequence.
- Refund Sequence.
- Payment State Diagram.
- ERD.

### D. Implementation Invariants

List the financial and lifecycle conditions that must always hold regardless of unresolved design choices.

## 5. Strict Rules

- Do not edit any diagram.
- Do not invent official requirements.
- Do not add payment states.
- Do not alter the permitted payment lifecycle.
- Do not confuse the failed-payment release workflow with FR-27 completed-payment refunds.
- Do not approve decisions on behalf of the team.
- Do not assume the team's recommendations have been accepted.
- Cite the official brief and requirements document where relevant.

The goal is to produce a decision register that can be used as the foundation for all subsequent diagram corrections.

### Prompt 8 – Final UML Design Package Validation and Cross-Diagram Audit

Act as a Senior Software Architect, UML Reviewer, Database Architect, Financial Systems Engineer, and Software Design Auditor.

I am providing the latest revised PayLink design package.

Your task is to perform a FINAL, independent technical audit of all supplied diagrams.

This is not another initial design-generation task. It is a verification and correction task.

You must establish whether all diagrams:
1. Comply with the official project requirements.
2. Are individually correct.
3. Are consistent with one another.
4. Represent the same business processes and financial rules.
5. Can collectively support the intended PayLink implementation.

The official PayLink project brief PDF is the PRIMARY source of truth. The team's requirements document and approved design decision register are secondary references.

Do not trust earlier AI reviews or corrections without checking the actual source files yourself.

---

# 1. Required Design Artifacts

Review the latest versions of:

1. Use-Case Diagram.
2. Domain Class Diagram.
3. Pay-Bill Sequence Diagram.
4. Refund Failed Payment Sequence Diagram.
5. Payment State Diagram.
6. Database ERD.

Expected file organization:

- `/docs/design/use-case.puml`
- `/docs/design/domain-class.mmd`
- `/docs/design/pay-a-bill-sequence.mmd`
- `/docs/design/refund-failed-payment-sequence.mmd`
- `/docs/design/payment-state.mmd`
- `/docs/design/database-erd.mmd`

Use the actual repository filenames if they differ.

Also read:

- Official PayLink project brief.
- Latest team requirements document.
- Approved business-rule decision register, if available.

Do not assume that all six files are correct just because they were previously reviewed.

If a file is missing, state which checks cannot be completed.

---

# 2. Official Payment Lifecycle Validation

Check every representation of the payment lifecycle.

The only permitted states are:

- Initiated
- FundsHeld
- SentToBiller
- Completed
- Failed
- Unknown
- Rejected
- Refunded

The only permitted transitions are:

| From | Event | To |
|---|---|---|
| Initiated | Fraud checks pass and sufficient funds exist | FundsHeld |
| Initiated | Fraud fails or funds are insufficient | Rejected |
| FundsHeld | Payment request is sent | SentToBiller |
| SentToBiller | Biller confirms | Completed |
| SentToBiller | Biller refuses | Failed |
| SentToBiller | No response within timeout | Unknown |
| Unknown | Biller later confirms | Completed |
| Unknown | Biller later refuses or reconciliation finds no payment | Failed |
| Failed | Hold is released to wallet | Refunded |

Verify that:

- The state diagram has exactly these states and transitions.
- The domain model contains the same payment-state values.
- The ERD stores the same lifecycle values.
- Both sequence diagrams use only permitted transitions.
- No use case implies an invalid transition.
- Completed, Rejected, and Refunded are final.
- Unknown retains its held funds.
- Completed-payment refunds do not add Completed-to-Refunded.

Report every deviation.

---

# 3. Financial Correctness Audit

This must be treated as a high-priority review.

Verify that the entire design supports these invariants.

## 3.1 Wallet Reservation

- Fraud validation happens before reservation.
- Available funds are checked atomically.
- The total amount is reserved before the biller request.
- Available balance decreases.
- Held balance increases by the same amount.
- The corresponding ledger records exist.
- No payment can cause a negative available balance.

## 3.2 Successful Payment

For every success source:

- Immediate biller confirmation.
- TopUpNet success callback.
- Successful status re-query.
- Successful settlement reconciliation.

Verify that the original hold is finalized exactly once.

Check that the design records:
- Wallet settlement movements.
- Ledger entries.
- PayLink service-fee income.
- Agent commission when applicable.
- Required audit records.
- Customer completion notifications.

A payment must not reach Completed while leaving its original hold incorrectly active.

## 3.3 Failed Payment

Verify that:

- A definitive refusal leads to Failed.
- Funds remain held until the separate release workflow executes.
- The Refund sequence locates the original hold.
- Only the correct held amount is released.
- The ledger records the release.
- The payment changes to Refunded only after the release.
- Repeated release requests cannot produce duplicate credits.

## 3.4 Unknown Payment

Verify that:

- A 10-second live-biller timeout results in Unknown where applicable.
- The customer is told that the payment is being processed.
- Funds remain held.
- Status is re-queried up to three times after 1, 5, and 15 minutes.
- The same payment reference is reused.
- No new charge is created through a status re-query.
- Reconciliation resolves the result only when sufficient evidence exists.
- An inconclusive result leaves the payment Unknown.
- No diagram automatically releases Unknown funds.

## 3.5 Fee and Commission Validation

Confirm all diagrams use consistent values:

| Rule | Official Value |
|---|---|
| Electricity fee | 2.50 EGP |
| Water fee | 2.50 EGP |
| Mobile fee | 1.5%, minimum 1 EGP |
| Internet fee | 2 EGP up to 200 EGP |
| Internet above 200 EGP | 4 EGP |
| Eligible promotion | Zero fee |
| Agent commission | 40% of service fee |

Verify that:
- The customer is charged bill amount plus service fee.
- Only the bill amount is sent to the biller.
- Commission is credited only after Completed.
- Commission is recorded only once.
- No-agent payments generate no commission.
- Zero-fee transactions generate zero commission.

Do not silently resolve any limit or wallet-funding ambiguity without an approved team decision.

---

# 4. Cross-Diagram Consistency Audit

This is the central objective.

Compare the diagrams against one another.

## 4.1 Use-Case Diagram

Check whether:

- All actual actors exist.
- The correct responsibilities are assigned to each actor.
- Customer and Support Employee payment-history responsibilities are distinguished.
- Agents reuse the ordinary payment workflow.
- External billers and notification providers are external actors.
- Internal services are not incorrectly shown as external actors.
- Bill inquiry is not mandatory for services that do not support it.
- Callback processing and settlement reconciliation are represented.
- Completed-payment refunds and failed-payment releases are distinct.

Confirm that the Use-Case Diagram uses native UML use-case notation rather than flowchart approximations.

## 4.2 Domain Class Diagram

Check whether:

- All important business concepts are represented.
- Responsibilities correspond to the sequence interactions.
- Payment operations have appropriate domain responsibilities.
- Wallet and Ledger responsibilities are clear.
- Fee calculations and commission logic are consistent.
- Payment states match the state diagram.
- Revenue-account and ledger concepts agree with the ERD.
- Relationships and multiplicities are meaningful.

## 4.3 Sequence Diagrams

Check whether:

- The Pay-Bill sequence correctly handles inquiry, payment, holds, callbacks, success, failure, and timeout.
- The Refund sequence begins from a confirmed Failed state.
- Both use the same payment reference and hold concepts.
- Successful resolution always finalizes the original hold.
- Failed-payment release occurs in exactly one appropriate workflow.
- Notifications are not duplicated.
- Duplicate callbacks are ignored.
- Unknown payment funds remain held.

## 4.4 Payment State Diagram

Verify that every transition is supported by the project brief.

Do not accept a state transition simply because it appears in a sequence diagram.

## 4.5 ERD

Check whether the database can support every important persistent operation.

Specifically:

- Idempotency key uniqueness.
- Payment reference uniqueness.
- Duplicate callback prevention.
- Payment state history.
- Re-query attempts.
- Wallet holds.
- Ledger entries.
- Available and held balance calculations.
- Revenue account postings.
- Agent commission credits.
- Notification attempts.
- Refund requests.
- Audit logs.
- Settlement files.
- Reconciliation discrepancies.

Verify that relationships and multiplicities agree with the domain class diagram wherever the same concepts are represented.

Not every domain class needs a table, but every required persistent business concept must be representable.

---

# 5. Mandatory Cross-Diagram Comparison Matrix

Produce the following table:

| Diagram A | Diagram B | Result | Exact Findings |
|---|---|---|---|
| Use Case | Domain Class | | |
| Use Case | Pay-Bill Sequence | | |
| Use Case | Refund Sequence | | |
| Use Case | State Diagram | | |
| Use Case | ERD | | |
| Domain Class | Pay-Bill Sequence | | |
| Domain Class | Refund Sequence | | |
| Domain Class | State Diagram | | |
| Domain Class | ERD | | |
| Pay-Bill Sequence | Refund Sequence | | |
| Pay-Bill Sequence | State Diagram | | |
| Refund Sequence | State Diagram | | |
| Pay-Bill Sequence | ERD | | |
| Refund Sequence | ERD | | |
| State Diagram | ERD | | |

Use only these result labels:

- Consistent.
- Minor inconsistency.
- Conflict.
- Cannot verify.

Do not mark a pair Consistent without examining the relevant elements in both diagrams.

Identify the exact classes, associations, fields, messages, use cases, or transitions that cause each conflict.

---

# 6. Master Terminology and Data Consistency

Verify consistent naming and meaning for:

- Customer.
- Agent.
- Wallet.
- AvailableBalance.
- HeldBalance.
- WalletTransaction.
- LedgerEntry.
- Hold.
- Payment.
- PaymentReference.
- IdempotencyRecord.
- PaymentState.
- PaymentStateChange.
- Biller.
- BillerService.
- BillInquiry.
- FeeRule.
- Promotion.
- Commission.
- Notification.
- NotificationAttempt.
- BillerCallback.
- SettlementFile.
- SettlementRecord.
- ReconciliationReport / ReconciliationRun.
- Discrepancy.
- RefundRequest.
- AuditRecord.

Create a table showing:

| Concept | Domain Class Name | Database Entity | Sequence Usage | Consistency |
|---|---|---|---|---|

Different naming conventions are acceptable only when the underlying concept and responsibility remain unambiguous.

---

# 7. Source Code and Syntax Validation

Inspect the actual editable source files.

Do not rely exclusively on rendered diagrams or earlier AI-generated syntax reviews.

## Mermaid

Check:
- Correct diagram declaration.
- Valid identifiers and aliases.
- Correct relationship and arrow syntax.
- All fragments opened and closed.
- Correct nesting.
- Valid participant and class names.
- Valid multiplicity notation.
- Valid enumeration declarations.
- Valid entity references.
- Valid HTML and line breaks.
- Problematic punctuation, especially semicolons inside sequence messages and notes.

For Mermaid sequence diagrams, avoid literal semicolons in diagram statements. Prefer commas or full stops.

## PlantUML

Check:
- Correct `@startuml` and `@enduml`.
- Valid actor declarations.
- Correct system boundary.
- Correct use-case declarations.
- Valid associations.
- Correct `<<include>>` and `<<extend>>` relationships.

If an executable renderer or parser is available, use it.

Report the actual validation method used.

Do not claim that any file renders successfully without testing it.

---

# 8. Requirements Traceability

Create a requirements-to-design traceability table for the relevant functional requirements.

At minimum, cover:

- FR-1 to FR-13.
- FR-14 to FR-28.

Include the major requirements and identify which diagrams support them.

Use a format similar to:

| Requirement | Use Case | Class Diagram | Pay Sequence | Refund Sequence | State Diagram | ERD | Result |
|---|---|---|---|---|---|---|---|

Mark requirements that are outside the scope of the supplied design artifacts as such.

Do not invent missing coverage merely to mark every row as passed.

---

# 9. Correction Rules

If problems are found:

1. Identify the exact issue.
2. Explain why it is wrong.
3. Identify every affected diagram.
4. Provide the smallest reasonable correction.
5. Update all affected source files.
6. Recheck the entire design package after the change.

Do not modify unrelated diagrams unnecessarily.

Preserve all correct existing structures.

Do not resolve a pending business decision without approval.

If an unresolved decision prevents a definitive implementation, clearly mark it as Pending Team Decision and explain its consequences.

Do not introduce new payment states or additional business rules.

---

# 10. Required Final Output

Present the review in this order.

## Part A – Overall Assessment

Choose one:

- Consistent and correct.
- Mostly correct with minor issues.
- Requires corrections.
- Fundamentally inconsistent.

Explain the decision.

## Part B – Individual Diagram Results

Provide a review for each of the six diagrams.

## Part C – Cross-Diagram Consistency Matrix

Provide all 15 comparisons.

## Part D – Financial Correctness Audit

Verify every wallet, hold, settlement, release, fee, commission, and audit invariant.

## Part E – Requirements Traceability

Show which requirements are supported by which diagrams.

## Part F – Corrections Made

List every correction and every updated file.

## Part G – Remaining Issues

Separate:
- Critical.
- High.
- Medium.
- Low.
- Pending Team Decisions.

## Part H – Final Source Files

Provide the complete corrected source code for every file that required modification.

Do not omit unchanged files merely to imply that they were edited.

## Part I – Final Verdict

Report:

- Number of diagrams reviewed.
- Number of critical issues.
- Number of high-severity issues.
- Number of medium-severity issues.
- Number of low-severity issues.
- Number of unresolved cross-diagram conflicts.
- Number of pending business decisions.
- Number of source files successfully syntax-validated.
- Whether the package is consistent enough for team review.

Count unique underlying issues rather than counting the same defect multiple times merely because it appears in several comparisons.

---

# 11. Strict Final Rules

- The official project brief has priority.
- Do not trust previous AI-generated corrections without checking them.
- Do not invent requirements.
- Do not silently approve team recommendations.
- Do not introduce additional payment states or invalid transitions.
- Do not overlook financial correctness.
- Do not confuse Completed-payment refunds with failed-payment releases.
- Do not automatically refund Unknown payments.
- Do not claim source files render successfully without verification.
- Do not claim the diagrams are approved by the team, university, or teaching assistant.

The ultimate objective is to deliver one coherent PayLink design package in which all six diagrams agree with the official project brief, with one another, and with the same underlying business and financial model.

## Items to complete before submission

1. Replace every “To be filled in” metadata value with the actual date, author and AI tool/model used.
2. Review each verdict and change it to Accepted, Fixed or Rejected with your own reason. The current “Pending” notes are reminders, not final verdicts.
3. For Prompt 9, verify whether the answer summary belongs to the business-rule decision-register prompt. The source file’s summary describes an 18-issue diagram audit instead.
4. Check the referenced Mermaid and DevOps files in the repository. Do not claim they render, build or deploy unless those checks were actually run.

## Prompt 9 – Biller Catalog Implementation

Act as a Senior NestJS, TypeORM, PostgreSQL, and Test-Driven Development Engineer working on the PayLink university software engineering project.

I am responsible for the **Biller Catalog** module. Work in the existing repository and follow its actual architecture, naming conventions, TypeORM configuration, migration approach, DTO validation style, controller conventions, and test setup.

The official PayLink project brief is the primary source for required behavior. The team's ERD and existing implementation are supporting references. Inspect the repository and relevant files before proposing or changing code. Do not replace the existing architecture with a new one.

### 1. Scope

Implement the catalog concepts needed to manage:

- Billers.
- Services offered by billers.
- The association between a biller and a service.
- Required customer input-field definitions for a biller-service, such as a meter number or phone number.
- Active and disabled billers and services.
- Minimum and maximum permitted amounts where the catalog model supports them.

Use the existing or agreed entities and names where present:

- `Biller`
- `Service`
- `BillerService`
- `ServiceInputField`

Do not create duplicate concepts under new names. Check the ERD and current TypeORM entities before adding relationships or columns. If the ERD does not specify a detail, identify it as a proposed implementation choice rather than an official business rule.

### 2. Required catalog operations

Implement the relevant service operations using the repository's established service style:

- Create a biller.
- Create a service.
- Associate a service with a biller.
- Define required input fields for a biller-service.
- Retrieve input-field definitions for a biller-service.
- List active billers.
- List active services associated with a biller.
- Update biller information.
- Disable a biller.
- Update service information.
- Disable a service.

Validate amount ranges. A minimum amount must not exceed the maximum amount when both are supplied. Do not introduce extra amount rules unless they are supported by the brief or current approved design.

### 3. Persistence and TypeORM requirements

- Use the existing `DataSource` and TypeORM module configuration.
- Add the entity relationships and join columns required by the current ERD and queries.
- Create a new migration for schema changes. Do not rely on `synchronize` as a substitute for migrations.
- Preserve existing data and migration history.
- Use the repository's existing naming and timestamp conventions.
- Handle database uniqueness conflicts through the application's established exception/error-mapping approach.
- Keep entity persistence concerns out of the HTTP controller.

### 4. HTTP API and documentation

Expose the catalog operations through the Biller Catalog controller and follow the existing route conventions. The implementation checkpoint included these routes; verify them against the current controller before changing or duplicating them:

- `POST /biller-catalog/billers`
- `POST /biller-catalog/services`
- `POST /biller-catalog/billers/:billerId/services`
- `POST /biller-catalog/input-fields`
- `GET /biller-catalog/biller-services/:billerServiceId/input-fields`
- `GET /biller-catalog/billers`
- `GET /biller-catalog/billers/:billerId/services`
- `PATCH /biller-catalog/billers/:billerId`
- `PATCH /biller-catalog/billers/:billerId/disable`
- `PATCH /biller-catalog/services/:serviceId`
- `PATCH /biller-catalog/services/:serviceId/disable`

Use request and response DTOs rather than exposing TypeORM entities directly. Add validation decorators consistent with the rest of the project and document request bodies, responses, status codes, and route parameters in Swagger/OpenAPI. Do not claim an endpoint exists until it is implemented and appears in the generated OpenAPI document.

### 5. Testing requirements – use TDD honestly

Before implementing each new behavior:

1. Add a meaningful test that expresses the expected behavior.
2. Run that test and record the actual failure.
3. Implement the smallest change that makes it pass.
4. Refactor without changing the behavior.
5. Rerun the focused test and the relevant broader suite.

Cover at least:

- Successful biller and service creation.
- Creating a biller-service association.
- Creating and retrieving input-field definitions.
- Listing only active billers and services where the operation requires it.
- Updating and disabling billers and services.
- Invalid amount ranges.
- Unknown biller, service, or association identifiers.
- Duplicate or conflicting records.
- Controller request validation and HTTP status/error mapping.

Do not write empty test files or claim a test-first RED stage when no meaningful assertion failed. Do not fabricate old test output or rewrite Git history to make a change appear test-first.

### 6. Constraints

- Do not implement payment processing, wallet operations, fee calculation, or provider communication inside Biller Catalog.
- Do not put raw SQL or FXML-like routing logic in controllers.
- Do not bypass TypeORM migrations.
- Do not hardcode provider-specific request formats into catalog entities.
- Do not invent biller production API contracts.
- Do not modify unrelated modules to make the catalog pass unless an explicit module contract requires it.
- Keep changes small and explain every file created or modified.

### 7. Expected output

Work in this order:

1. Summarize the existing catalog-related architecture and the files inspected.
2. Identify the required schema and API gaps.
3. Propose the implementation plan and tests.
4. Implement the entity, migration, service, DTO, controller, and module changes needed.
5. Show the focused test results and broader test results that were actually run.
6. Show the generated OpenAPI routes that were verified.
7. List all files created or modified.
8. List unresolved assumptions or work outside this module's scope.

Do not claim the module is complete or approved merely because code was generated. Report only checks that were actually executed.

## Prompt 9.1 – Biller Catalog Test and API Corrections

Review the Biller Catalog implementation and the latest test output. Correct the defects exposed by the tests rather than weakening or deleting the assertions.

In particular:

- Check that every management method called by the controller actually exists in the service and is exported through the correct module/provider wiring.
- Add or correct the missing biller-disable behavior if the controller test demonstrates that `disableBiller` is absent.
- Keep controller tests focused on the public HTTP contract and service tests focused on catalog behavior.
- Remove unused Swagger imports or decorators rather than leaving lint failures.
- Confirm that update and disable operations return the intended HTTP response and status code.
- Re-run the focused catalog tests, the broader Jest suite, lint, build, and migration checks where available.
- Report the exact command and result for every check.

**TDD evidence correction:** Inspect the actual test file and commit history. An empty test file is not a RED test and must not be described as a failing-test-first stage. Only report RED evidence when a real assertion failed before the implementation was added. Do not invent a test failure, commit, or result.

At the recorded checkpoint, the catalog-management test suite had exposed missing methods and the controller tests had exposed the missing `disableBiller` behavior. The subsequent checkpoint reported 24 suites and 161 tests passing, with 91.09% overall line coverage. Treat these as historical reported results, not as a guarantee about the current branch. Re-run the suite before submission if any code has changed.

---

## Prompt 10 – Common Biller Integration Architecture and Provider Adapters

Act as a Senior Software Architect and NestJS Integration Engineer specializing in provider adapters, HTTP integrations, asynchronous payments, and fault-tolerant financial systems.

I am implementing the **Biller Integration** module for PayLink. Inspect the actual repository, the official project brief, the current ERD, and existing module patterns before changing code. The project brief defines the required provider protocols and broad behavior. It does not necessarily define every wire-level JSON property, XML element, signature header, or signing algorithm.

### 1. Architectural objective

Create one stable internal integration contract so Payment Processing can communicate with different billers without depending on their individual protocols.

Use an Adapter and Factory structure that fits the existing NestJS application. The intended responsibilities are:

- A common client interface for inquiry and payment operations.
- A shared base client for HTTP transport, endpoint configuration, timeouts, and normalized transport errors.
- Normalized DTOs for inquiry and payment requests and responses.
- One adapter per provider.
- Provider services that expose a consistent internal contract.
- A factory that selects the provider implementation using the biller code.
- A single integration service that other PayLink modules call.
- A NestJS module that registers and exports the intended public service/factory contract.

The implementation checkpoint used names such as `BillerClient`, `BaseBillerClient`, `BillerProviderService`, `BillerAdapterFactory`, `BillerIntegrationService`, and `BillerIntegrationModule`. Reuse existing names if they are already present.

### 2. Provider behavior

Implement the provider-specific translation while keeping the internal PayLink contract normalized.

**ElectroCo**

- REST/JSON.
- Inquiry by meter number.
- Immediate response for the normal flow.
- Keep its request/response mapping inside the ElectroCo adapter.

**AquaCo**

- SOAP-style XML over HTTP.
- Use its own field names and response/error mapping.
- Support the expected slower response behavior.
- Normalize an overpayment rejection and its provider error code/message into the common result/error contract.

**TopUpNet**

- REST/JSON.
- The provider first acknowledges the request as accepted and later sends a success or failed callback.
- Normalize the initial accepted acknowledgement as a pending/non-final integration result. Do not create an `Accepted` PayLink payment state.
- Validate and normalize callback payloads where the adapter contract requires it.
- Do not claim that PayLink has a working callback HTTP receiver, persistent callback storage, duplicate-event protection, or completed Payment-state integration unless those components are separately implemented and tested.

### 3. Shared transport and error handling

Implement consistent handling for:

- Missing or invalid provider configuration.
- Request timeout/abort.
- Network/transport failure.
- Non-success HTTP response.
- Empty or malformed provider response.
- Provider-specific business rejection.

Use typed errors or normalized result types consistent with the repository. Make the request timeout configurable. The PayLink brief requires a 10-second timeout for live billers; do not confuse a transport timeout exception with the Payment Processing behavior that must transition a payment to `Unknown` and retain its wallet hold.

### 4. Extensibility and separation

- Payment Processing should depend on the common integration contract, not on ElectroCo/AquaCo-specific DTOs or HTTP code.
- Adding another provider should primarily require a new adapter/provider registration and its configuration, not edits throughout existing modules.
- The adapter must not mutate wallet balances or payment lifecycle states.
- The Biller Catalog must not own provider protocol behavior.
- Keep configuration externalized using environment variables or the project's established configuration mechanism.
- Do not introduce unrelated dependencies without explaining why they are needed.

### 5. Tests

Add unit tests for the common client behavior and provider adapters. Cover normal responses, business rejections, malformed responses, missing configuration, transport errors, timeouts, amount/field mapping, and TopUpNet accepted-response/callback normalization where implemented.

Mock fetch/network behavior in unit tests. Keep provider contract assumptions explicit. Do not let mocks make unverified production claims.

### 6. Expected output

1. Explain the current integration architecture and identified gaps.
2. Show the common contract and provider-specific mapping decisions.
3. Implement the adapters, services, factory, integration service, module registration, and tests needed for the scoped work.
4. Report actual test/build results.
5. List all files created or modified.
6. Identify anything not implemented, especially the separate TopUpNet callback receiver and Payment Processing state/hold integration.

Do not claim the entire end-to-end payment workflow is complete based only on adapter unit tests.

## Prompt 10.1 – Provider Contract Assumptions and AquaCo Response Handling

Review the generated provider adapters against the official project brief and the actual project-owned mock-server contracts. Correct unsupported assumptions and document the boundary between official requirements and mock-specific implementation details.

Apply these rules:

1. The brief establishes ElectroCo as REST/JSON, AquaCo as SOAP-style XML over HTTP, and TopUpNet as asynchronous REST/JSON. Do not claim that the brief itself specifies exact JSON property names, XML element names, SOAPAction values, signature header names, or signing algorithms unless the source explicitly says so.
2. Treat agreed local mock wire formats as **project-owned test contracts**, not as claims about real providers' production APIs.
3. Make the adapters match those local mock contracts exactly and keep provider-specific translation within the relevant adapter.
4. Check AquaCo XML generation and parsing carefully. Do not describe a regex-based parser as production-grade XML handling. If the current parser is limited, record that limitation and propose a safe correction that fits the repository's dependencies. Do not add a dependency without checking the project first.
5. Verify that AquaCo's overpayment response becomes the intended normalized rejection and preserves the provider error code/message.
6. Verify TopUpNet's initial `accepted` response remains non-final and is normalized to a pending integration result. Do not add a payment state named `Accepted`.
7. Verify that a timeout is surfaced as an integration error only. Payment Processing must separately decide the payment state and wallet-hold outcome.
8. Do not claim callback delivery is end-to-end complete until PayLink has a callback endpoint, persistence/deduplication, and payment-state integration.

Reject any generated explanation that presents unspecified mock details as official provider requirements. Provide the corrected adapter behavior, tests, remaining limitations, and exact changed-file list based on the repository state actually inspected.

---

## Prompt 11 – Mock Biller Environment, ElectroCo API v2, and Contract Verification

Act as a Senior Integration Test Engineer and DevOps Engineer working on the existing PayLink NestJS/TypeORM project.

Prepare a local mock environment for the billers and verify the integration adapters against those mocks. Work with the current repository and Compose configuration. Do not replace the existing application or database setup.

### 1. Mock servers

Create or update local mock servers for the providers required by the current integration scope:

- ElectroCo: REST/JSON.
- AquaCo: SOAP-style XML over HTTP.
- TopUpNet: REST/JSON with an initial accepted response and a later callback.

Each mock should:

- Expose a health endpoint for container health checks.
- Have a Dockerfile.
- Use deterministic test fixtures for success and relevant failure paths.
- Read configuration from environment variables where appropriate.
- Return responses matching the corresponding adapter contract.

AquaCo should support its slower response behavior and reject a payment that exceeds the mock bill amount. ElectroCo should support a deterministic delayed response for timeout testing. TopUpNet should be able to issue a later success or failed callback and, when configured, send a duplicate callback for testing the future receiver.

### 2. Docker Compose

Add a Compose overlay rather than unnecessarily replacing the existing Compose file. Configure the application to reach the mock services using internal Docker service names and environment variables. Add health checks and expose local host ports only as needed for development/test access.

Do not put real secrets in source control. Use a clearly identified local-only mock secret for local testing.

### 3. ElectroCo API v2 change request

Implement the ElectroCo-specific change request without spreading provider-specific changes through Payment Processing, Wallet, Biller Catalog, or other modules.

The change request requires:

- New v2 request field names.
- Amount conversion from EGP (pounds) to piasters for payment requests.
- Conversion of piaster bill amounts back into EGP for normalized PayLink responses.
- Signing every request.

For the current local mock contract, use the exact agreed field names, signature header, and signing procedure implemented by the mock. The current documented mock uses `api_version: 2`, `request_ref`/`payment_ref`, `service_code`, `customer_fields`, `amount_piasters`, and an `X-Signature` HMAC-SHA256 digest over the exact serialized JSON body. These are the mock contract details; do not claim the project brief independently specifies them.

Use exact decimal arithmetic for conversion. Do not use JavaScript floating-point arithmetic for money. Reject values with more than two decimal places if that is the current agreed conversion rule. Fail clearly when the required local signing secret is missing.

### 4. Contract smoke tests

Create a real HTTP smoke-test script that exercises the PayLink adapters against the running mock containers. Cover:

- ElectroCo v2 inquiry signature and response conversion.
- ElectroCo v2 payment amount conversion and signature.
- AquaCo SOAP-style inquiry and XML response normalization.
- AquaCo overpayment rejection and error normalization.
- TopUpNet accepted acknowledgement normalization.
- ElectroCo delayed response exceeding the configured 10-second request timeout.

Keep the slow timeout test separately selectable so the ordinary smoke test does not always wait for the delayed fixture.

The smoke test must make real HTTP requests to the mocks. Do not describe it as a live-provider test.

### 5. Integration documentation

Create or update an integration document that records:

- Adapter/Factory architecture and source-file responsibilities.
- The local mock endpoints and HTTP methods.
- The local mock request/response contract for each provider.
- Required environment variables and their purpose.
- How to start the Compose environment.
- Health-check commands.
- Build and smoke-test commands.
- Timeout behavior and its boundary with Payment Processing.
- ElectroCo v2 changes and the relevant files.
- Known incomplete work, especially TopUpNet callback receiving and persistence.

Do not invent the exact changed-file list from memory. Inspect Git history. Use `git log --follow` to locate the relevant ElectroCo adapter commits, then `git show --name-status <commit>` or `git diff --name-status <base>..<head>` to establish the actual file list. If Git history is unavailable, explicitly say that the exact diff is unverified.

### 6. Acceptance criteria

The task is complete only when:

- All mock containers build and start using the documented Compose command.
- Their health endpoints respond successfully.
- The normal contract smoke test passes.
- The optional slow timeout test produces the expected integration timeout error.
- ElectroCo v2 fields, piaster conversion, and request signing match the local mock contract.
- AquaCo XML and overpayment behavior normalize correctly.
- TopUpNet acceptance is not mistaken for final payment completion.
- Documentation distinguishes verified behavior from remaining work.

Report only commands actually run and outputs actually observed. Do not claim that the adapter timeout itself transitions a payment to `Unknown`, retains wallet funds, or releases a hold. Those are Payment Processing and Wallet responsibilities and must be verified separately.

## Prompt 11.1 – Verification Report and Scope Corrections

Review the actual results from the mock-server contract smoke tests and the integration documentation. Produce a verification report that distinguishes:

- Checks that passed.
- Checks that failed.
- Checks that were not run.
- Behaviors that are implemented only in the adapter/mock layer.
- Behaviors that still require Payment Processing or another module.

At the recorded checkpoint, the user reported these successful checks:

- ElectroCo v2 signed inquiry, with piasters normalized to EGP 125.50.
- ElectroCo v2 payment, with EGP converted to piasters and the request signed.
- AquaCo SOAP-style inquiry, with XML response normalization.
- AquaCo overpayment rejection with `OVERPAYMENT`.
- TopUpNet immediate `accepted` response normalized to `PENDING`.
- The `--slow` ElectroCo fixture taking 12 seconds exceeded the configured 10-second timeout and produced the adapter timeout error.

Use these as reported historical results only. Re-run the commands before submission if the code or environment has changed.

Do not mark TopUpNet asynchronous processing complete: the callback receiver, persistent callback/event identifiers, duplicate-callback protection, and payment update integration were not present in the reviewed implementation record. Do not claim that timeout handling in the adapter proves the payment is in `Unknown` or that wallet funds remain held.

For the ElectroCo v2 change-request report, distinguish the known source-tree touchpoints from the exact Git diff. The documented touchpoints include the ElectroCo adapter, its unit tests, ElectroCo mock server and Dockerfile, Compose overlay, and contract smoke-test script. Do not call this a Git-verified changed-file list until the actual commit or range has been inspected.

Finish with a table of verified behavior, evidence/command, result, and remaining limitation. Do not fabricate test output or claim team approval.


## Implementation work records (prompt summaries only)

### T1.1 to T1.4 Accounts and Ledger Foundation

**Prompt summary:** Add verification-level and user-account entities, wallet/hold/transaction/ledger entities, env-configured TypeORM, a Decimal-based ledger service, and focused Jest tests.

**Outcome:** Added ERD-named entities, BASIC/VERIFIED levels, CUSTOMER/AGENT roles, atomic balanced ledger postings, and balances computed from ledger entries. Tests include a randomized 50-operation sequence.

**Risks and rejected patterns:** Never store or overwrite a balance, use floating-point money, or call a biller before funds are held. Keep schema synchronization disabled; fees and limits must come from database configuration rather than constants.

---

### T1.5 to T1.8 Wallet Operations and Idempotency

**Prompt summary:** Implement wallet top-up, hold, release, charge confirmation, and refund ledger flows with operation-key idempotency, pessimistic locking, migration, and Jest coverage.

**Outcome:** Added atomic wallet operations, replay validation by operation key, locked/rechecked available funds during holds, and a unique operation-key index migration. Added typed, currency-specific clearing accounts after confirming that the ERD lacked a biller-settlement counter-account; fee income remains posted to the PayLink revenue account. Refunds use the approved request amount and configured refund-source account.

**Risks and rejected patterns:** Apply the migration and configure the required clearing and revenue accounts for each currency before enabling these operations. Never classify top-up funding or biller payable amounts as fee revenue. Only credit approved, uncredited refund requests; refund fee/commission policy remains subject to Q-40.

---

### T1.9 to T1.12 Wallet API, Migrations, and Audit

**Prompt summary:** Add validated Swagger wallet balance/history/top-up endpoints, top-up records, database migrations, and transactional audit logging for each wallet movement.

**Outcome:** Added paginated transaction history and CARD_SIMULATED/AGENT_CASH top-ups, an audit service passed the wallet transaction manager, numeric(18,2) and positive-amount constraints, and ordered TypeORM migrations. Added controller and audit tests.

**Risks and rejected patterns:** Do not rely on TypeORM schema synchronization or float amounts; migration preflight rejects values that cannot safely convert to numeric(18,2). Clearing/revenue accounts are seeded only for EGP and must be configured for each additional currency. AGENT_CASH and audit attribution currently lack authenticated agent context; connect them to trusted auth identity before production use.

---

### T2.1 to T2.6 and T2.9 Fee Strategies and Quote

**Prompt summary:** Add DB-configured fixed, percentage, and tiered fee strategies, a type registry, Decimal half-up quote calculation, biller-scoped promotion handling, and a validated Swagger quote endpoint.

**Outcome:** Added strategy classes and a registry keyed by the ERD's `FEE_RULE.calculation_type`, loaded effective fee rules and active promotion windows from `fee_rule`, `biller_service`, and `promotion`, and exposed `GET /fees/quote`.

**Rejected or fixed suggestions and reasons:** Rejected hard-coded fee values because fee policy must be database-configurable. Rejected JavaScript `number` arithmetic because it can introduce binary rounding errors; quote amounts and calculations remain Decimal/string based. Rejected treating the promotion as a separate fee rule because it must wrap the configured strategy and zero its result only for the matching biller's active window. Used `calculation_type` rather than the prompt's `rule_type` because `calculation_type` is the actual ERD column; `PROMOTION` is not a fee calculation strategy.

---

### T2.7 to T2.8 Agent Commission Settlement

**Prompt summary:** Add database-configured agent commission calculation and atomically record, credit, and audit eligible commissions during successful bill-payment settlement.

**Outcome:** Added effective-dated commission rules and per-payment commission snapshots. Successful charge confirmation credits the agent wallet from the held payment amount, nets the commission from PayLink fee revenue, and writes ledger and audit records in the same transaction.

**Rejected or fixed suggestions and reasons:** Rejected a hard-coded commission rate because rates must be operationally configurable and auditable. Rejected deriving rates from previous commission rows because those are payment snapshots, not current rules. Rejected commission settlement for payments without an agent because the ERD marks `agent_user_id` optional. Rejected silently proceeding when an eligible agent has no active rule because that would hide unpaid commissions; the settlement fails and rolls back instead. No rule is seeded, so operations must configure an effective rule before agent-assisted payments can settle; the rule is global because the ERD has no payment-channel commission scope.

---

### Task 1 and 2 Audit and Gap Fixes

**Prompt summary:** Audit Task 1 wallet/account/audit and Task 2 fee/commission flows against the ERD, with emphasis on Decimal arithmetic, ledger-derived balances, locking, audit evidence, configuration lookup, and migrations.

**Outcome:** Added the missing biller, service, biller-service, fee-rule, and promotion migration required by the quote service; the migration attaches the ERD fee references to payment and refuses unsafe upgrades or downgrades when payment/configuration records exist. Fee quotes now enforce the database-configured biller-service minimum and maximum amounts. Updated the ERD's fee-rule nullability notes and added regression tests for configured amount bounds and migration safety.

**Rejected or fixed suggestions and reasons:** Rejected hard-coded amount bounds because biller-service limits are database configuration. Rejected assigning arbitrary fee rules to existing payments because that could falsify historical fee snapshots; the migration now stops and requires explicit mapping. Rejected dropping biller/service records during rollback because they are operational configuration and may be valuable even without fee rules. Fee and commission rules remain unseeded so deployments must configure valid effective rules before quoting or agent-assisted settlement.

---

### Tasks 3 and 4 Testing and CI

**Prompt summary:** Make core-module Jest coverage easy to run and configure CI for Node 22, dependency installation, lint, build, tests, coverage, and the existing Docker smoke test.

**Outcome:** Added `test:cov` targeting accounts, wallet, fees, and audit; updated CI to run only on pushes and pull requests to `main` with `npm ci`, lint, build, serialized tests, and coverage. Added the compiled TypeORM migration command used by Docker Compose, which previously referenced a missing npm script.

**Rejected or fixed suggestions and reasons:** Rejected installing dependencies with a fallback to `npm install` in CI because the lockfile should be authoritative and reproducible; CI now requires `npm ci`. Kept PostgreSQL as the existing Docker smoke-test service rather than making unit tests depend on local database setup. Added no secrets or credentials to the workflow; only existing safe Compose defaults are used.
## Phase 2 — Member 4 implementation session

- Date: 2026-12-18
- Author: Member 4 (team confirmation pending)
- Tool: Codex
- Prompt excerpt: "أنا member 4. أنا المسؤول عن member 4 أنا، تمام؟ عايزك بقى تعملي سكيمة نمشي عليها. أنت مسؤول عن كتابة الأكواد، وأنا يعني الحاجات اللي أنت مش عارف تعملها قولي أنا هعملها."
- Context: Shared work distribution and the student brief.
- Answer summary: Added a PostgreSQL event outbox and worker, notification retries, settlement comparison, API routes, tests, architecture documentation and a local rollback script.
- Verdict: Pending Member 4 review. Build, lint and unit tests passed locally. Compose deployment and payment integration remain to be verified.

---

### T1 Account Registration, Admin Routes, and OpenAPI

**Prompt summary:** Integrate the existing account registration flow with the current `main`, add an environment-key guard for agent creation and verification upgrades, and verify that the Member 1 routes appear in Swagger at `/api-docs`.

**Outcome:** Added guarded `POST /accounts/agents` and `PATCH /accounts/:id/verify` routes, documented `ADMIN_API_KEY` without committing a value, and added tests for accepted/rejected keys and the generated OpenAPI route list. The earlier account service and its unit tests were transferred from the pre-existing uncommitted worktree; their history was not rewritten. The branch’s test-first commits cover the newly added guard and OpenAPI behavior.

**Rejected or fixed suggestions and reasons:** Rejected allowing callers to create AGENT accounts through the public registration route because that would bypass trusted authorization. Rejected a default API key because a committed default could grant access; the guard fails closed when `ADMIN_API_KEY` is unset. Rejected trusting caller-supplied actor permissions because request data is not an authorization source. No key value or credential was added to the repository.

---

# Phase B Prompt History Addendum

The following index records the user prompts used for Member 1 Tasks 1-6 and
the current packaging request. Dates are based on the session transcript.
Summaries are intentionally concise; the original task descriptions above
remain unchanged.

| Date | AI Tool | Prompt summary / text used | Outcome, honest verdict, and rejected/fixed suggestions |
|---|---|---|---|
| 2026-12-17 | GitHub Copilot | Implement T1.1-T1.4 account, verification-level, wallet, and ledger entities/services, following the ERD and Decimal-only money rules. | Account/wallet foundation was implemented and later included in merged PR #6. No separately documented rejected suggestion for this prompt. |
| 2026-12-17 | GitHub Copilot | Implement T1.5-T1.8 wallet top-up, hold, release, charge, refund, idempotency, locking, and migrations. | Wallet operations and ledger/idempotency work were included in merged PR #6. No claim of live PostgreSQL verification is made here. |
| 2026-12-17 | GitHub Copilot | Fix strict-TypeScript TS2591 for `process`, ensure Node types, and record the fix. | Added/used Node typings and recorded the compiler fix; no separate rejected approach is documented. |
| 2026-12-17 | GitHub Copilot | Add T1.9-T1.12 wallet endpoints, migrations, and audit service. | Wallet API, audit, and migration work were included in merged PR #6. Money changes use ledger entries rather than direct balance writes. |
| 2026-12-17 | GitHub Copilot | Inspect state and move Member 1 wallet/fees work to a branch and PR, with secret scan and validation. | The work was later split into Task 1 and Tasks 2-4 branches/PRs. The branch/PR history was not rewritten. |
| 2026-12-17 | GitHub Copilot | Keep only Task 1 Accounts & Wallet changes on `feature/member1-accounts-wallet`; leave fees, CI, ADRs, and unrelated changes out. | Task 1 was committed to its own branch and merged as PR #6. Unrelated dirty paths were kept separate. |
| 2026-12-17 | GitHub Copilot | Close Task 1 gaps: account registration, BASIC default, password hashing, wallet initialization, authorized verification upgrade, validated routes, tests, and prompt-log reasons. | Account registration and authorization logic were added. No claim is made that this earlier prompt alone verified all admin HTTP protections. |
| 2026-12-17 | GitHub Copilot | Implement T2 fee strategies, registry, quote endpoint, database-backed rule values, and boundary tests. | Fee strategy/calculator work was included in merged PR #7. Tests cover strategy and quote behavior. |
| 2026-12-17 | GitHub Copilot | Audit fee strategy parameters, registry, quote shape, validation, tier/minimum/promotion boundaries, rounding, tests, and scope. | The fee implementation was checked and adjusted; later prompt-log notes disclose missing production mappings where fixtures/configuration were unavailable. |
| 2026-12-17 | GitHub Copilot | Implement T2.7-T2.8 commission rule lookup, calculation, completed-payment settlement integration, ledger/audit, and tests. | Commission code and tests were included in merged PR #7. Payment lifecycle ownership remained outside Member 1. |
| 2026-12-17 | GitHub Copilot | Audit and fix Task 1/2 gaps in money precision, ledger balance, locks, idempotency, audit, commission, and tests. | Related Member 1 code and tests were updated. The task was constrained to Member 1 areas; no Member 2-4 feature code was intentionally added. |
| 2026-12-17 | GitHub Copilot | Add/verify coverage and CI for lint, build, tests, core modules, and optional PostgreSQL. | Core coverage/CI changes were merged in PR #7. Later work adds PostgreSQL hard-case jobs; this prompt did not establish a live local database run. |
| 2026-12-17 | GitHub Copilot | Summarize exact Tasks 3-4 files, commands, results, worktree state, warnings, and skipped checks without edits. | Produced a status summary only; no source files were changed by the summary request. |
| 2026-12-17 | GitHub Copilot | Isolate Tasks 2-4 to a branch/PR, preserve unrelated dirt, report deferred production seeding and live migrations. | Core Tasks 2-4 were merged in PR #7. Fee/promotion production mappings and live migration execution were not claimed as completed by that earlier report. |
| 2026-12-18 | GitHub Copilot | Perform Phase A audit of Member 1 tasks, hard cases, CI, migrations, Swagger, coverage, and TDD evidence; change nothing. | Audit-only phase was completed before approval to proceed. No repository changes were requested in Phase A. |
| 2026-12-18 | GitHub Copilot | Write the previous audit output as Markdown. | Markdown-formatted output was provided; this was not treated as approval to edit source. |
| 2026-12-18 | GitHub Copilot | Proceed with Phase B corrections: seed fee/commission/limit configuration, expose daily paid totals without fraud enforcement, and split work into PRs. | PR B work was on a separate local branch and is now being carried onto the packaging branch. Member 3 retains limit enforcement, payment owners retain COMPLETED gating, and biller-service ownership remains Member 2's. |
| 2026-12-18 | GitHub Copilot | Configure Swagger at `/api-docs` and document Member 1 routes/headers without changing Members 2-4 code. | Swagger/admin-header changes were included in PR #10, now merged. The header spelling is being aligned to `x-admin-key` across guarded routes. |
| 2026-12-18 | GitHub Copilot | Create ADR 003 and the Strategy pattern document with required decision, code, critique, and folder mapping. | Both documents were drafted. The Strategy “before” example is explicitly illustrative because a historical pre-refactor file was not available. |
| 2026-12-18 | GitHub Copilot | Create the Member 1 report, demo script, two-command README section, and honest Phase B prompt-log entries. | Documents are being transferred onto the latest-main branch. AquaCo is disclosed as a ledger-level simulation, not an end-to-end biller call. |
| 2026-12-18 | GitHub Copilot | Make one real fee-rule change with failing-test, implementation, and cleanup commits in that order. | Completed as `e0989db`, `bd94f90`, `c028380`; history was not rewritten. |
| 2026-12-18 | GitHub Copilot | Implement optional Task 6: guarded account block/unblock, refund approval hooks, admin daily totals, tests, and prompt-log entry. | Integrated on the latest-main packaging branch. The combined unit suite passed 185 tests; 7 PostgreSQL cases were separately run and passed. Block/unblock, refund replay/rejection, daily-total query, and admin guard behavior are covered. |
| 2026-12-18 | GitHub Copilot | Package all Member 1 Phase B changes on a clean branch from latest `origin/main`, record prompts, scan scope/secrets, commit, verify, push, and open a PR. | Local commits and verification are complete. `npm ci`, lint, build, unit coverage (91.63% statements / 91.02% lines / 73.99% branches), the 71% domain-line threshold (86.59% achieved), live PostgreSQL run/revert/run and 7/7 hard-case tests, Docker build/health, and 12 Swagger route assertions passed. The secret scan found only synthetic fixtures and development placeholders; unrelated dirty files remain outside this worktree. These results were shown before the user later requested PR creation. `npm ci` reported 19 moderate dependency audit advisories. |
| 2026-12-18 | GitHub Copilot | Integrate the latest `origin/main`, resolving only Member 1 overlaps, preserve Member 4 code, assign a unique Member 1 migration timestamp, and verify before push. | User approved the integration approach, then asked to keep an unstaged `wallet.module.ts` edit and pause. No merge or migration retimestamp was performed. The preview identified a duplicate `1797521200000` migration timestamp and shared-file conflicts. |
| 2026-12-18 | GitHub Copilot | “now create a pull request” | Opened PR #13 from the existing remote branch using the repository template and requested Fathy Mostafa as reviewer. GitHub reports the PR is not mergeable because the branch is behind `main`; the migration timestamp collision and shared-file conflicts are disclosed. The PR contains committed code, not the later unstaged local `wallet.module.ts` edit. No merge or tag was performed. |
