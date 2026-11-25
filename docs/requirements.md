# PayLink – Requirements Document
**Phase 1 – Requirements Pack (Member 1: FR-1 to FR-13, Member 2: FR-14 to FR-28, NFRs and priority review)**

**Status:** Draft – Pending Team Review

---

# 1. Problem Summary

## 1.1 What is PayLink?

PayLink is a digital bill-payment and wallet platform designed to help customers in Egypt pay their utility and service bills through a digital wallet. The platform supports payments for electricity, water, mobile, internet.

Customers can use PayLink through a mobile application. Agents provide payment services to customers through terminals in local shops. The platform connects customers with external billers which allows them to inquire about bills and complete payments without visiting the service provider's offices.

## 1.2 What problem does it solve?

Paying utility bills traditionally requires customers to visit service offices or wait in queues. PayLink aims to make this process more convenient by providing a central digital platform for bill inquiries and payments.

However, processing payments through digital wallets introduces important financial and technical challenges which the system must be able to handle correctly. The system must also communicate with different billers that may use different protocols and response mechanisms.

## 1.3 Who uses it?

The main users  include:

- **Customers:** Register, maintain wallet balances, view transaction history, inquire about bills, and pay bills.
- **Agents:** Help customers complete payments through terminals and receive commissions for eligible transactions.
- **Administrators:** Manage billers and the services available through PayLink.
- **Support Employees:** Investigate payment issues and access payment histories.
- **External Billers:** Provide bill information and receive payment requests from PayLink.

## 1.4 How does it work?

A payment starts when a customer selects a biller and enters the required information (meter number/phone number). PayLink retrieves the bill amount, calculates the service fee, and displays the total amount before payment.

After the customer confirms the payment, PayLink checks the account and wallet balance. The required amount is reserved in the held balance before the payment request is sent to the biller. The payment is then updated according to the biller's response. A successful payment is completed, while a failed payment results in the reserved funds being sent back to the customer's wallet.

## 1.5 What challenges does it face?

PayLink must address several important challenges:

1.  Every movement of money must be recorded, and wallet balances must be calculated from ledger entries.
2.  Repeated requests must not cause multiple charges or duplicate payments.
3. The system must handle insufficient funds, and other unsuccessful payment scenarios.
4.  A timeout does not necessarily mean that a payment failed. The system must keep the payment in an unknown state until its actual result is known.
5.  Simultaneous transactions must not cause a wallet balance to become negative.
6.  The platform must communicate with billers that use different protocols and response mechanisms.
7.  New billers should be supported without requiring unnecessary changes to unrelated parts of the system (Open-Closed principle).

The main objective is to build a reliable backend that processes payments correctly and supports different billers and payment scenarios.

---

# 2. Stakeholders

The following table identifies the main stakeholders involved in PayLink.

The classification distinguishes stakeholders explicitly mentioned in the project brief from those inferred from the system's business and operational context.

| Stakeholder | Classification | Role in the System | Goals and Needs | Interactions with PayLink | Main Concerns |
|---|---|---|---|---|---|
| Customers | Explicit | Individuals who use PayLink to pay bills through their digital wallets. | Convenient bill payments, accurate wallet balances, clear fees, and reliable transaction results. | Register, receive verification levels, top up wallets, view balances, inquire about bills, and make payments. | Incorrect deductions, duplicate payments, unavailable services, and delayed payment confirmation. |
| Agents | Explicit | Local shop operators who provide PayLink payment services through terminals. | Complete customer payments and receive their eligible commissions. | Assist customers with payments and perform agent-related wallet operations. | Correct payment processing and accurate commission calculations. |
| Administrators | Explicit | Users responsible for managing billers and their services. | Maintain correct and up-to-date biller information and service availability. | Add, edit, and disable billers and services. | Incorrect configurations and unauthorized administrative changes. |
| Support Employees | Explicit | Employees responsible for investigating payment issues and helping customers. | Access accurate payment information and investigate unsuccessful or disputed transactions. | Search for payments using references and review their histories. | Missing transaction records and unclear payment states. |
| External Billers | Explicit | Companies that provide utility and service bills and receive payments. | Receive correct payment requests and process payments accurately. | Respond to bill inquiries, receive payment requests, and provide payment confirmations or failure responses. | Incorrect requests, communication failures, and inconsistent payment information. |
| PayLink Management | Explicit | The organization responsible for the PayLink business and its operation. | Deliver a reliable service, maintain customer trust, and support business growth. | Defines business objectives and expects the system to meet its operational requirements. | Financial losses, customer complaints, and system reliability. |
| Notification Providers | Inferred | External services used to deliver SMS, email, or push notifications. | Receive valid notification requests and deliver messages successfully. | Receive notification requests from PayLink and return delivery results where supported. | Failed delivery and communication interruptions. |
| Regulators / Compliance Authorities | Explicit | External authorities concerned with financial services and the handling of customer funds. | Ensure that financial activities are properly recorded and handled responsibly. | Their interaction with the system is not directly specified in the brief. | Financial accountability and traceability of money movements. |
| Operations / Reconciliation Personnel | Inferred | Personnel who may review settlement results and investigate differences. | Identify discrepancies between PayLink records and biller settlement information. | Review reconciliation reports and investigate flagged differences. | Missing records and unresolved discrepancies. |

**Note:** The inferred stakeholders are included to provide a broader view of the operating environment. Their specific permissions and workflows are not fully defined in the project brief and require confirmation if they are included in the system scope.

---

# 3. Functional Requirements and User Stories (FR-1 to FR-13)

This part covers the first 13 functional requirements, prepared by Member 1. FR-14 to FR-28 follow in Section 3B.

The original priorities from the project brief are preserved.

## FR-1 – Customer Registration and Basic Verification

**Original Requirement:** A customer can register and has a basic verification level.

**Priority:** Must

**User Story:**

As a customer, I want to register for a PayLink account and receive a basic verification level, so that I can access the platform and use its wallet services.

**Acceptance Criteria:**

**Scenario 1 – Successful Registration**

- Given a person has not yet registered for PayLink and provides the required registration information,
- When the person submits a valid registration request,
- Then the system creates a customer account and assigns it the Basic verification level.

**Scenario 2 – Account Verification Level**

- Given a customer account has been successfully created,
- When the customer accesses their account information,
- Then the account must be identified as having the Basic verification level.

**Scenario 3 – Basic Account Payment Limit**

- Given a customer has a Basic verification level,
- When the system evaluates the customer's daily payment limit,
- Then the applicable daily limit must be 5,000 EGP.

---

## FR-2 – Upgrade Customer Verification

**Original Requirement:** A customer can be upgraded to verified, which raises limits.

**Priority:** Should

**User Story:**

As a customer, I want to upgrade my account to the Verified level, so that I can benefit from higher daily payment limits.

**Acceptance Criteria:**

**Scenario 1 – Successful Verification Upgrade**

- Given a customer currently has the Basic verification level,
- When the customer's verification upgrade is successfully approved,
- Then the system updates the customer's verification level to Verified.

**Scenario 2 – Higher Daily Payment Limit**

- Given a customer has the Verified verification level,
- When the system evaluates the customer's daily payment limit,
- Then the applicable daily limit must be 30,000 EGP.

**Scenario 3 – Basic Account Limit Remains Unchanged**

- Given a customer still has the Basic verification level,
- When the system evaluates the customer's daily payment limit,
- Then the applicable daily limit remains 5,000 EGP.

**Note:** The project brief does not specify the required documents, verification procedure, or approval mechanism for upgrading an account. These details require a team decision.

---

## FR-3 – View Wallet Balance and Transaction History

**Original Requirement:** A customer can view wallet balance (available and held) and transaction history.

**Priority:** Must

**User Story:**

As a customer, I want to view my available wallet balance, held balance, and transaction history, so that I can monitor my funds and previous transactions.

**Acceptance Criteria:**

**Scenario 1 – View Available Balance**

- Given a customer has an active PayLink wallet,
- When the customer requests their wallet information,
- Then the system displays the available wallet balance.

**Scenario 2 – View Held Balance**

- Given some wallet funds are reserved for pending payments,
- When the customer requests their wallet information,
- Then the system displays the held balance separately from the available balance.

**Scenario 3 – View Transaction History**

- Given a customer has performed wallet transactions,
- When the customer requests their transaction history,
- Then the system displays the customer's recorded transactions.

**Scenario 4 – No Held Funds**

- Given a customer's wallet has no currently held funds,
- When the customer views the wallet information,
- Then the held balance is displayed as zero.

**Important Terminology:**

- **Available Balance:** Money that the customer can currently use.
- **Held Balance:** Money reserved for a payment that has not yet been confirmed.
- **Ledger:** A record of money movements used to calculate wallet balances.

---

## FR-4 – Wallet Top-Up

**Original Requirement:** A customer can top up the wallet (simulated card or agent cash).

**Priority:** Must

**User Story:**

As a customer, I want to add money to my PayLink wallet using a simulated card payment or agent cash, so that I have funds available to pay my bills.

**Acceptance Criteria:**

**Scenario 1 – Simulated Card Top-Up**

- Given a customer has an existing PayLink wallet,
- When the customer completes a simulated card top-up,
- Then the system records the successful top-up and updates the wallet balance accordingly.

**Scenario 2 – Agent Cash Top-Up**

- Given a customer wants to add funds through an agent,
- When the agent completes the cash top-up process,
- Then the system records the top-up and updates the customer's wallet balance accordingly.

**Scenario 3 – Top-Up Balance Recording**

- Given a wallet top-up has been successfully completed,
- When the wallet balance is recalculated,
- Then the credited amount must be reflected in the wallet's available balance.

**Note:** The brief does not define minimum or maximum top-up amounts, simulated card failure behavior, or the detailed agent cash confirmation process. These points require further clarification.

---

## FR-5 – Ledger Entries for Every Balance Change

**Original Requirement:** Every balance change creates a ledger entry; balances are computed from the ledger.

**Priority:** Must

**User Story:**

As a system operator, I want every wallet balance change to be recorded in the ledger, so that all financial movements can be tracked and wallet balances can be calculated accurately.

**Acceptance Criteria:**

**Scenario 1 – Record a Successful Top-Up**

- Given a customer successfully tops up their wallet,
- When the wallet balance is updated,
- Then the system creates a corresponding ledger entry for the money movement.

**Scenario 2 – Record a Payment Hold**

- Given a payment passes the required checks and sufficient funds are available,
- When the system reserves the payment amount,
- Then the system records the corresponding money movement in the ledger.

**Scenario 3 – Record a Successful Payment**

- Given a biller confirms a payment,
- When the system converts the held amount into a completed payment,
- Then the system records the corresponding financial movement.

**Scenario 4 – Record a Failed Payment Release**

- Given a payment has failed and its held funds are released,
- When the system returns the funds to the customer's available balance,
- Then the system records the corresponding release in the ledger.

**Scenario 5 – Calculate Wallet Balance from Ledger**

- Given a wallet has multiple recorded ledger entries,
- When the system calculates the wallet balances,
- Then the balances must be derived from the ledger entries rather than being independently overwritten.

**Important Rule:**

The ledger is the source of truth for wallet money movements. The system must not simply overwrite a wallet balance without recording the corresponding financial movement.

---

## FR-6 – Admin Management of Billers and Services

**Original Requirement:** An admin can add, edit and disable billers and services.

**Priority:** Must

**User Story:**

As an administrator, I want to add, edit, and disable billers and their services, so that PayLink can maintain accurate and manageable service information.

**Acceptance Criteria:**

**Scenario 1 – Add a Biller**

- Given an administrator has access to biller management,
- When the administrator submits the required information for a new biller,
- Then the system creates and stores the biller information.

**Scenario 2 – Edit a Biller**

- Given a biller already exists in the system,
- When the administrator updates its information,
- Then the system saves the updated information.

**Scenario 3 – Disable a Biller**

- Given a biller is currently active,
- When the administrator disables it,
- Then the system updates its status to Disabled.

**Scenario 4 – Add or Edit a Service**

- Given a biller exists in the system,
- When the administrator adds or edits one of its services,
- Then the system stores the updated service information.

**Scenario 5 – Disable a Service**

- Given a service currently exists in the biller catalog,
- When the administrator disables the service,
- Then the system updates the service's status to Disabled.

**Note:** The exact information required when creating or editing a biller or service is not fully specified in FR-6. The team should agree on the required fields.

---

## FR-7 – View Available Billers and Required Input Fields

**Original Requirement:** A customer can see the list of billers and the input fields each requires.

**Priority:** Must

**User Story:**

As a customer, I want to view the available billers and the information required by each service, so that I can provide the correct details when making a bill inquiry or payment.

**Acceptance Criteria:**

**Scenario 1 – View Biller List**

- Given a customer accesses the biller catalog,
- When the customer requests the available billers,
- Then the system displays the billers available through PayLink.

**Scenario 2 – View Service Requirements**

- Given a customer selects a biller or one of its services,
- When the customer views the service information,
- Then the system displays the input fields required by that service.

**Scenario 3 – Electricity Bill Input**

- Given a customer selects the electricity service,
- When the system displays the required customer information,
- Then it must display the meter number field required by the biller.

**Scenario 4 – Mobile Top-Up Input**

- Given a customer selects the mobile top-up service,
- When the system displays the required customer information,
- Then it must display the phone number field required by the biller.

**Note:** Meter number and phone number are examples provided in the project brief. The complete field definitions for every biller and service should follow the biller contracts.

---

## FR-8 – Bill Inquiry and Fee Display

**Original Requirement:** A customer can run a bill inquiry and see the amount, fee and total before paying.

**Priority:** Must

**User Story:**

As a customer, I want to inquire about my bill and see the bill amount, service fee, and total payment amount, so that I know exactly how much I will pay before confirming the transaction.

**Acceptance Criteria:**

**Scenario 1 – Successful Bill Inquiry**

- Given a customer has selected a biller and entered the required information,
- When the customer submits a valid bill inquiry,
- Then the system requests the bill information from the relevant biller and displays the returned bill amount.

**Scenario 2 – Display Service Fee**

- Given a bill inquiry has returned a valid bill amount,
- When the system prepares the payment summary,
- Then the system calculates and displays the applicable service fee.

**Scenario 3 – Display Total Payment Amount**

- Given the bill amount and service fee have been calculated,
- When the system displays the payment summary,
- Then the total amount must equal the bill amount plus the service fee.

**Scenario 4 – Electricity and Water Fee**

- Given the customer is inquiring about an electricity or water bill,
- When the applicable service fee is calculated,
- Then the fixed service fee must be 2.50 EGP, unless an applicable promotion makes the fee zero.

**Scenario 5 – Mobile Top-Up Fee**

- Given the customer is inquiring about a mobile top-up,
- When the applicable service fee is calculated,
- Then the fee must be 1.5% of the top-up amount, with a minimum fee of 1 EGP, unless an applicable promotion makes the fee zero.

**Scenario 6 – Internet Fee**

- Given the customer is inquiring about an internet bill,
- When the applicable service fee is calculated,
- Then the fee must be 2 EGP for amounts up to and including 200 EGP, and 4 EGP for amounts above 200 EGP, unless an applicable promotion makes the fee zero.

**Scenario 7 – Promotion Fee**

- Given an applicable promotion is active for the selected biller,
- When the system calculates the service fee during the promotion period,
- Then the service fee for that biller must be zero.

**Note:** Detailed fee management and implementation are covered by FR-16. The criteria above ensure that the customer-facing bill inquiry reflects the fee rules defined in the project brief.

---

## FR-9 – Pay a Bill Using the Wallet

**Original Requirement:** A customer can pay a bill from the wallet.

**Priority:** Must

**User Story:**

As a customer, I want to pay an inquired bill using my PayLink wallet, so that I can complete bill payments without using a separate payment method for each biller.

**Acceptance Criteria:**

**Scenario 1 – Successful Payment Initiation**

- Given a customer has completed a bill inquiry and has sufficient available wallet funds,
- When the customer confirms the payment,
- Then the system initiates the payment process using the bill amount and applicable service fee.

**Scenario 2 – Insufficient Wallet Balance**

- Given a customer does not have sufficient available wallet funds to cover the total payment amount,
- When the customer attempts to pay the bill,
- Then the payment must be rejected and must not proceed to the biller.

**Scenario 3 – Successful Biller Confirmation**

- Given a payment request has been sent to the biller,
- When the biller confirms that the payment was successful,
- Then the payment must be marked as Completed.

**Scenario 4 – Biller Refusal**

- Given a payment request has been sent to the biller,
- When the biller refuses the payment,
- Then the payment must be marked as Failed and its held funds must be released according to the payment lifecycle.

**Scenario 5 – Single Payment Amount Limits**

- Given a customer attempts to make a payment,
- When the system validates the payment amount,
- Then the payment amount must respect the minimum limit of 5 EGP and maximum limit of 10,000 EGP.

**Scenario 6 – Daily Payment Limit**

- Given a customer has a Basic or Verified account,
- When the system evaluates the customer's daily payment total,
- Then the applicable daily limit must be 5,000 EGP for Basic accounts or 30,000 EGP for Verified accounts.

---

## FR-10 – Idempotency for Repeated Payment Requests

**Original Requirement:** A repeated request with the same idempotency key returns the original result.

**Priority:** Must

**User Story:**

As a customer, I want repeated payment requests with the same idempotency key to return the original result, so that network problems or repeated submissions do not cause duplicate payments or charges.

**Acceptance Criteria:**

**Scenario 1 – First Payment Request**

- Given a customer submits a payment request with a new idempotency key,
- When the system receives the request,
- Then the system processes it as a new payment request.

**Scenario 2 – Repeated Payment Request**

- Given a payment request has already been processed using a specific idempotency key,
- When the same request is submitted again with the same key,
- Then the system returns the original payment result instead of creating a second payment.

**Scenario 3 – No Duplicate Financial Movement**

- Given a payment request is repeated using the same idempotency key,
- When the system handles the repeated request,
- Then it must not create a second charge or duplicate the original wallet financial movement.

**Scenario 4 – Original Result Preservation**

- Given a payment has an existing result,
- When the same idempotency key is used again,
- Then the system must return the original result rather than processing a new payment independently.

---

## FR-11 – Payment Life Cycle and Valid State Transitions

**Original Requirement:** A payment follows the life cycle in section 2.5 and no other transitions.

**Priority:** Must

**User Story:**

As a system operator, I want every payment to follow the defined payment life cycle, so that payment processing remains consistent and invalid state changes are prevented.

**Acceptance Criteria:**

**Scenario 1 – Initiated to FundsHeld**

- Given a payment has been initiated,
- When fraud checks pass and the wallet has sufficient available funds,
- Then the payment state changes from Initiated to FundsHeld.

**Scenario 2 – Initiated to Rejected**

- Given a payment has been initiated,
- When a fraud check fails or the wallet has insufficient funds,
- Then the payment state changes from Initiated to Rejected.

**Scenario 3 – FundsHeld to SentToBiller**

- Given a payment is in FundsHeld,
- When the payment request is sent to the biller,
- Then the payment state changes to SentToBiller.

**Scenario 4 – SentToBiller to Completed**

- Given a payment is in SentToBiller,
- When the biller confirms the payment,
- Then the payment state changes to Completed.

**Scenario 5 – SentToBiller to Failed**

- Given a payment is in SentToBiller,
- When the biller refuses the payment,
- Then the payment state changes to Failed.

**Scenario 6 – SentToBiller to Unknown**

- Given a payment is in SentToBiller,
- When the biller does not respond within the required timeout,
- Then the payment state changes to Unknown.

**Scenario 7 – Unknown to Completed**

- Given a payment is in Unknown,
- When the biller later confirms that the payment was received through a callback, retry, or settlement file,
- Then the payment state changes to Completed.

**Scenario 8 – Unknown to Failed**

- Given a payment is in Unknown,
- When the biller later refuses the payment or reconciliation confirms that the payment was not received,
- Then the payment state changes to Failed.

**Scenario 9 – Failed to Refunded**

- Given a payment is in Failed,
- When its held funds are released back to the wallet,
- Then the payment state changes to Refunded.

**Scenario 10 – Final States**

- Given a payment has reached Completed, Rejected, or Refunded,
- When another state transition is requested,
- Then the system must not allow any further state transition.

**Scenario 11 – Invalid State Transition**

- Given a payment is currently in a particular state,
- When an event attempts a transition that is not defined in the official payment life cycle,
- Then the system must reject that transition.

### Official Payment State Transition Reference

| Current State | Event | Next State |
|---|---|---|
| Initiated | Fraud checks pass and wallet has enough funds | FundsHeld |
| Initiated | Fraud check fails or funds are insufficient | Rejected |
| FundsHeld | Request sent to biller | SentToBiller |
| SentToBiller | Biller confirms | Completed |
| SentToBiller | Biller refuses | Failed |
| SentToBiller | No answer within timeout | Unknown |
| Unknown | Biller later confirms through callback, retry, or settlement file | Completed |
| Unknown | Biller later refuses, or reconciliation finds no payment | Failed |
| Failed | Hold released to the wallet | Refunded |

**Important Rules:**

- Every payment must be in exactly one state.
- Completed, Rejected, and Refunded are final states.
- Unknown must not be refunded automatically.
- Money can only be returned after the system is sure that the biller did not receive the payment.

---

## FR-12 – Hold Funds Before Calling the Biller and Release Them After Failure

**Original Requirement:** Funds are held before the biller is called and released if the payment fails.

**Priority:** Must

**User Story:**

As a customer, I want PayLink to reserve the required payment amount before contacting the biller and return the reserved funds if the payment fails, so that my wallet remains accurate and my money is protected.

**Acceptance Criteria:**

**Scenario 1 – Reserve Funds Before Biller Request**

- Given a customer has initiated a payment and passed the required fraud checks,
- And the wallet has sufficient available funds,
- When the system prepares to send the payment request to the biller,
- Then the system moves the total payment amount from the available balance to the held balance before calling the biller.

**Scenario 2 – Successful Payment**

- Given a payment has been sent to the biller and its funds are held,
- When the biller confirms the payment,
- Then the system finalizes the payment and converts the held amount into the appropriate completed financial movements.

**Scenario 3 – Failed Payment**

- Given a payment has been sent to the biller and its funds are held,
- When the biller refuses the payment,
- Then the payment becomes Failed and the held funds are released back to the customer's available balance according to the payment lifecycle.

**Scenario 4 – Insufficient Funds**

- Given the customer's available balance is insufficient to cover the total payment,
- When the system evaluates the payment,
- Then the payment is Rejected and no funds are held.

**Scenario 5 – Unknown Payment**

- Given a payment has been sent to the biller and its response times out,
- When the payment enters the Unknown state,
- Then the system must keep the funds held until the actual payment result is known.

**Scenario 6 – Record the Hold and Release**

- Given funds are moved into or released from the held balance,
- When the financial movement occurs,
- Then the system records the corresponding ledger entry.

---

## FR-13 – Unknown Payment State and Retry Rules

**Original Requirement:** A payment that times out becomes Unknown and is re-queried by the retry rules.

**Priority:** Must

**User Story:**

As a customer, I want PayLink to track payments whose biller responses are delayed or missing and retry checking their status, so that an uncertain payment result can eventually be resolved without incorrectly returning or charging my money.

**Acceptance Criteria:**

**Scenario 1 – Biller Timeout**

- Given a payment request has been sent to a live biller,
- When the biller does not respond within 10 seconds,
- Then the payment state changes to Unknown.

**Scenario 2 – Keep Funds Held During Unknown**

- Given a payment has entered the Unknown state,
- When the system continues waiting for the biller's actual result,
- Then the held amount remains reserved and is not automatically refunded.

**Scenario 3 – First Re-query**

- Given a payment has entered Unknown,
- When one minute has passed according to the retry schedule,
- Then the system performs the first re-query for the payment result.

**Scenario 4 – Second Re-query**

- Given the payment is still unresolved after the first re-query,
- When five minutes have passed according to the retry schedule,
- Then the system performs the second re-query.

**Scenario 5 – Third Re-query**

- Given the payment is still unresolved after the second re-query,
- When fifteen minutes have passed according to the retry schedule,
- Then the system performs the third re-query.

**Scenario 6 – Wait for Reconciliation**

- Given the payment remains unresolved after the three scheduled re-queries,
- When the retry limit has been reached,
- Then the payment waits for reconciliation rather than being automatically refunded.

**Scenario 7 – Late Biller Confirmation**

- Given a payment is in Unknown,
- When the biller later confirms that the payment was received,
- Then the payment state changes to Completed.

**Scenario 8 – Late Biller Refusal**

- Given a payment is in Unknown,
- When the biller later confirms that the payment was refused,
- Then the payment state changes to Failed.

**Scenario 9 – Reconciliation Finds No Payment**

- Given a payment is in Unknown,
- When reconciliation determines that the biller did not receive the payment,
- Then the payment state changes to Failed and the held funds can be released according to the payment lifecycle.

**Scenario 10 – No Automatic Refund While Unknown**

- Given a payment is still in Unknown,
- When the system processes its retry or waiting period,
- Then it must not release the held funds automatically until the system is sure that the biller did not receive the payment.

---

# 3 (continued). Functional Requirements and User Stories (FR-14 to FR-28)

This part was prepared by Member 2. It covers the remaining 15 requirements. The original priorities from the project brief are preserved. Where an expected result depends on a point the brief does not define, the story refers to an open question in Section 6 (Q-22 onwards).

## FR-14 – TopUpNet Asynchronous Callbacks

**Original Requirement:** The system accepts asynchronous callbacks from TopUpNet and ignores duplicates.

**Priority:** Must

**User Story:**

As a customer, I want PayLink to apply the final result that TopUpNet sends later, exactly once, so that my mobile top-up is settled correctly and I am never charged twice.

**Acceptance Criteria:**

**Scenario 1 – "Accepted" Is Not a Final Result**

- Given a mobile top-up payment is in SentToBiller,
- When TopUpNet replies "accepted",
- Then the payment is not marked Completed or Failed, and its funds remain held.

**Scenario 2 – Success Callback**

- Given a TopUpNet payment is in SentToBiller or Unknown and its funds are held,
- When TopUpNet sends a "success" callback for its reference,
- Then the payment changes to Completed, the hold becomes a final charge, PayLink's fee income is recorded, and any agent commission is credited.

**Scenario 3 – Failed Callback**

- Given a TopUpNet payment is in SentToBiller or Unknown and its funds are held,
- When TopUpNet sends a "failed" callback for its reference,
- Then the payment changes to Failed, the hold is released to the available balance with a ledger entry, and the payment then changes to Refunded.

**Scenario 4 – Duplicate Success Callback**

- Given a success callback has already completed a payment,
- When TopUpNet sends "success" for the same payment again,
- Then the callback is ignored and logged, and no state change, ledger entry, charge, fee income or commission is added.

**Scenario 5 – Simultaneous Duplicate Callbacks**

- Given a payment is awaiting its TopUpNet result,
- When two identical callbacks are processed at the same time,
- Then exactly one takes effect and the other is ignored and logged.

**Scenario 6 – Callback That Would Break the Life Cycle**

- Given a payment is already Completed or Refunded,
- When a callback arrives with any result,
- Then the payment state and wallet balances remain unchanged and the callback is logged.

**Note:** Callback authentication, unknown references, contradictory callbacks and a callback that never arrives are not defined (Q-22 to Q-24).

---

## FR-15 – Support Billers with Different Formats

**Original Requirement:** The system supports at least 3 billers with different formats (ElectroCo, AquaCo, TopUpNet); NetCo batch is optional.

**Priority:** Must

**User Story:**

As a customer, I want to pay billers that communicate in different ways through the same PayLink payment process, so that I can use one wallet for all supported services.

**Acceptance Criteria:**

**Scenario 1 – ElectroCo (REST, JSON)**

- Given ElectroCo is active,
- When a customer inquires by meter number and then pays,
- Then PayLink communicates using REST and JSON, and an immediate confirmation changes the payment to Completed.

**Scenario 2 – AquaCo (SOAP-style XML over HTTP)**

- Given AquaCo is active and answers after 2 to 4 seconds,
- When a customer inquires or pays,
- Then PayLink exchanges SOAP-style XML over HTTP, translates AquaCo's field names and error codes into PayLink's own results, and does not treat this delay as a timeout.

**Scenario 3 – AquaCo Overpayment Restriction**

- Given an AquaCo bill amount and a PayLink service fee,
- When PayLink sends the payment,
- Then the amount sent to AquaCo does not exceed the bill amount (the service fee is not included).

**Scenario 4 – AquaCo Refusal**

- Given an AquaCo payment is in SentToBiller,
- When AquaCo refuses it with an error code,
- Then the payment changes to Failed, the hold is released, the payment changes to Refunded, and the customer receives an SMS with a clear reason.

**Scenario 5 – TopUpNet (Asynchronous REST, JSON)**

- Given TopUpNet is active,
- When a customer pays for a mobile top-up,
- Then PayLink handles the "accepted" reply and the later callback as described in FR-14.

**Scenario 6 – Adding a Biller**

- Given a new biller must be supported,
- When it is added,
- Then only a new integration and configuration are added, and existing modules remain unchanged.

**Optional – NetCo:** NetCo uses a daily batch CSV file, has no live inquiry, and returns a result file the next morning. It is optional and is not needed to satisfy this Must requirement. See Q-25 before implementing it.

---

## FR-16 – Service Fee Rules and Promotion

**Original Requirement:** Fees follow the rules in section 2.6, including the promotion period.

**Priority:** Must

**User Story:**

As a customer, I want service fees to be calculated by the published rules, including active promotions, so that I am charged the correct amount.

**Acceptance Criteria:**

**Scenario 1 – Electricity and Water**

- Given no promotion applies to the biller,
- When the fee is calculated for an electricity or water bill of 350.00 EGP,
- Then the fee is 2.50 EGP and the total is 352.50 EGP.

**Scenario 2 – Mobile Top-Up Percentage**

- Given no promotion applies,
- When the fee is calculated for a 200.00 EGP top-up,
- Then the fee is 3.00 EGP (1.5%).

**Scenario 3 – Mobile Top-Up Minimum**

- Given no promotion applies,
- When the fee is calculated for a 50.00 EGP top-up (1.5% is 0.75 EGP),
- Then the fee is 1.00 EGP.

**Scenario 4 – Internet Tier Boundary**

- Given no promotion applies,
- When fees are calculated for internet amounts of 200.00 EGP and 200.01 EGP,
- Then the fees are 2.00 EGP and 4.00 EGP respectively.

**Scenario 5 – Active Promotion**

- Given a promotion is configured for one biller with a start and end date,
- When a fee is calculated for that biller during the period,
- Then the fee is 0.00 EGP.

**Scenario 6 – Promotion Does Not Apply**

- Given a promotion is configured for one biller,
- When a fee is calculated for another biller, or for that biller outside the promotion period,
- Then the normal fee rule applies.

**Scenario 7 – Exact Decimal Calculation**

- Given any money amount or fee,
- When it is stored or calculated,
- Then an exact decimal type is used and no floating-point type is used.

**Note:** Rounding, promotion boundary dates and the moment that decides promotion eligibility are open (Q-13, Q-26).

---

## FR-17 – Agent Payment and Commission

**Original Requirement:** An agent can pay on behalf of a customer and earns commission.

**Priority:** Should

**User Story:**

As an agent, I want to pay a bill on behalf of a customer at my terminal and receive my commission, so that I can serve customers and earn from successful payments.

**Acceptance Criteria:**

**Scenario 1 – Pay on Behalf of a Customer**

- Given an agent is using a PayLink terminal for a customer,
- When the agent submits a bill payment on the customer's behalf,
- Then the payment is linked to both the customer and the agent and follows the same fee, idempotency, fraud-check, hold and life-cycle rules as other payments.

**Scenario 2 – Commission on Completion**

- Given an agent payment has a service fee of 2.50 EGP,
- When the payment changes to Completed,
- Then 1.00 EGP (40% of the fee) is credited to the agent's wallet with a ledger entry.

**Scenario 3 – No Commission Before or Without Completion**

- Given an agent payment is in any state other than Completed,
- When the agent's wallet is checked,
- Then no commission has been credited for that payment.

**Scenario 4 – Late Completion**

- Given an agent payment is in Unknown,
- When it is later confirmed and changes to Completed,
- Then the commission is credited at that time.

**Scenario 5 – Commission Credited Once**

- Given commission has been credited for a payment,
- When a duplicate request, callback or biller response is received,
- Then no further commission is credited.

**Scenario 6 – Zero Fee**

- Given a promotion makes the service fee 0.00 EGP,
- When an agent payment completes,
- Then the calculated commission is 0.00 EGP.

**Scenario 7 – Customer Payment**

- Given a customer pays without an agent,
- When the payment completes,
- Then no commission is recorded.

**Note:** The brief does not say whose wallet funds an agent payment, how the customer authorises it, or whose limits apply (Q-27).

---

## FR-18 – Single-Payment and Daily Limits

**Original Requirement:** Payments above the single-payment limit or the daily limit are rejected with a clear reason.

**Priority:** Must

**User Story:**

As a customer, I want a payment that breaks a limit to be rejected with a clear reason, so that I understand why it was not processed and my money is not touched.

In these scenarios, "limit amount" means the amount that is compared with the limits. Whether it includes the service fee is open (Q-44). The minimum of 5 EGP comes from section 2.6.

**Acceptance Criteria:**

**Scenario 1 – Single-Payment Boundaries Accepted**

- Given all other checks pass and sufficient funds and daily allowance exist,
- When the limit amount is exactly 5.00 EGP or exactly 10,000.00 EGP (use a Verified account for 10,000.00),
- Then the single-payment limit check passes.

**Scenario 2 – Above the Single-Payment Maximum**

- Given a payment has been initiated,
- When its limit amount is 10,000.01 EGP,
- Then it changes to Rejected, the reason states that the 10,000 EGP maximum was exceeded, no funds are held, and the biller is not called.

**Scenario 3 – Below the Single-Payment Minimum**

- Given a payment has been initiated,
- When its limit amount is 4.99 EGP,
- Then it changes to Rejected with a reason stating the 5 EGP minimum, and no funds are held.

**Scenario 4 – Daily Limit Reached Exactly**

- Given a Basic customer has used 4,800.00 EGP of today's limit,
- When the customer makes a payment with a limit amount of 200.00 EGP,
- Then the daily-limit check passes.

**Scenario 5 – Basic Daily Limit Exceeded**

- Given a Basic customer has used 4,800.00 EGP of today's limit,
- When the customer makes a payment with a limit amount of 200.01 EGP,
- Then the payment changes to Rejected with a daily-limit reason, and no funds are held.

**Scenario 6 – Verified Daily Limit Exceeded**

- Given a Verified customer has used 29,000.00 EGP of today's limit,
- When the customer makes a payment with a limit amount of 1,000.01 EGP,
- Then the payment changes to Rejected with a daily-limit reason, and no funds are held.

**Note:** Which payment states count toward the used amount and when the day resets are open (Q-03, Q-14). This includes concurrent payments that each fit the limit but exceed it together (Q-28).

---

## FR-19 – Payment Velocity Block

**Original Requirement:** More than 5 payments in 60 seconds blocks the account for 10 minutes.

**Priority:** Should

**User Story:**

As a support employee, I want an account that makes payments too quickly to be blocked automatically for a limited time, so that suspicious activity is contained without manual monitoring.

**Acceptance Criteria:**

**Scenario 1 – Five Payments Allowed**

- Given an account has made 4 payments in the last 60 seconds,
- When it makes a 5th payment,
- Then the velocity rule does not block it.

**Scenario 2 – Sixth Payment Triggers the Block**

- Given an account has made 5 payments in the last 60 seconds,
- When it attempts a 6th payment,
- Then the account is blocked for 10 minutes, and the 6th payment changes to Rejected with a velocity reason and no hold (see Q-29).

**Scenario 3 – Payment During the Block**

- Given a velocity block started less than 10 minutes ago,
- When the account attempts a payment,
- Then the payment changes to Rejected and no funds are held.

**Scenario 4 – Block Expires**

- Given 10 minutes have passed since the velocity block started and no other block applies,
- When the account attempts a payment,
- Then the velocity block no longer prevents it.

**Scenario 5 – Old Payments Leave the Window**

- Given 5 earlier payments were all made more than 60 seconds ago,
- When the account makes a new payment,
- Then those 5 payments do not count toward the velocity rule.

**Scenario 6 – Idempotent Replay**

- Given a payment was already created with an idempotency key,
- When the same request is replayed,
- Then it is not counted as another payment, because FR-10 creates no new payment.

---

## FR-20 – Search a Payment by Reference

**Original Requirement:** A support employee can search a payment by reference and see its full history.

**Priority:** Must

**User Story:**

As a support employee, I want to search for a payment by its reference and see its full history, so that I can investigate customer problems accurately.

**Acceptance Criteria:**

**Scenario 1 – Payment Found**

- Given a payment exists,
- When a support employee searches for its reference,
- Then the system shows the payment's current state, bill amount, service fee, total and biller.

**Scenario 2 – State History**

- Given a payment has changed state more than once,
- When the support employee views its history,
- Then every state it entered is shown in time order with the time of each change.

**Scenario 3 – Unresolved Payment**

- Given a payment is in Unknown,
- When the support employee views it,
- Then it is shown as Unknown with its recorded re-query attempts and is not shown as successful or failed.

**Scenario 4 – Reference Not Found**

- Given no payment has the entered reference,
- When the search is run,
- Then the system reports that no payment was found.

**Scenario 5 – Unauthorised User**

- Given a user is not a support employee,
- When the user attempts to use the support search,
- Then access is denied.

**Scenario 6 – Read-Only Search**

- Given a payment is displayed,
- When the support employee searches or views it,
- Then its state and financial records remain unchanged.

**Note:** The brief does not list what "full history" contains. Q-30 proposes also showing related ledger entries, callbacks and notification results.

---

## FR-21 – Block and Unblock an Account

**Original Requirement:** A support employee can block and unblock an account.

**Priority:** Should

**User Story:**

As a support employee, I want to block and unblock an account, so that I can stop payments from a problem account and restore it when appropriate.

**Acceptance Criteria:**

**Scenario 1 – Block an Account**

- Given an account is not blocked,
- When a support employee blocks it,
- Then the account is marked as blocked and the action is written to the audit log.

**Scenario 2 – Payment from a Blocked Account**

- Given an account is blocked,
- When a payment is initiated from it,
- Then the payment changes to Rejected with a blocked-account reason, no funds are held, and the biller is not called.

**Scenario 3 – Unblock an Account**

- Given support has blocked an account,
- When a support employee unblocks it and no other block applies,
- Then later payments are no longer rejected because of that block, and the action is audited.

**Scenario 4 – Unauthorised User**

- Given a user is not a support employee,
- When the user attempts to block or unblock an account,
- Then the action is denied and the account is unchanged.

**Note:** The effect on payments already in progress, the relation to velocity blocks, and which account types can be blocked are open (Q-31).

---

## FR-22 – Completion and Failure Notifications

**Original Requirement:** A customer receives an SMS and a push message on completion and on failure.

**Priority:** Must

**User Story:**

As a customer, I want to receive an SMS and a push message when my payment completes or fails, so that I know the result and what happened to my money.

**Acceptance Criteria:**

**Scenario 1 – Completed Payment**

- Given a payment is being processed,
- When it changes to Completed,
- Then one SMS notification and one push notification are created for the customer.

**Scenario 2 – Failed Payment**

- Given a payment is being processed,
- When it changes to Failed,
- Then one SMS notification and one push notification are created with a clear failure reason.

**Scenario 3 – No Premature Result**

- Given a payment is in Unknown,
- When the customer is informed of its status,
- Then the message says that it is being processed and does not report success or failure.

**Scenario 4 – Provider Outage**

- Given the SMS provider is unavailable,
- When a payment completes,
- Then the payment remains Completed, its financial records are kept, and the SMS follows the retry rule in FR-23.

**Scenario 5 – Duplicate Result**

- Given the result notifications for a payment have been created,
- When a duplicate callback or biller response is received,
- Then no second result notification is created.

**Note:** Whether a Rejected payment counts as a "failure" for notifications is open (Q-32).

---

## FR-23 – Notification Retry and Undelivered Status

**Original Requirement:** Failed notifications are retried 3 times then marked undelivered.

**Priority:** Should

**User Story:**

As a customer, I want PayLink to retry a notification that could not be sent, so that a temporary provider problem is less likely to stop me from receiving my payment result.

**Acceptance Criteria:**

**Scenario 1 – Retry a Failed Message**

- Given the first attempt to send an SMS or email fails,
- When the retry process runs,
- Then the system retries the same notification.

**Scenario 2 – Successful Retry**

- Given an earlier attempt failed,
- When one of the retries succeeds,
- Then no further attempts are made and the notification is not marked undelivered.

**Scenario 3 – All Retries Fail**

- Given the first attempt and all 3 retries fail (4 attempts in total, see Q-33),
- When the third retry fails,
- Then the notification is marked undelivered and no further automatic attempts are made.

**Scenario 4 – Payment Unaffected**

- Given a notification is being retried or is undelivered,
- When the related payment is viewed,
- Then its state, wallet balances and ledger entries have not changed because of the notification failure.

**Note:** Retry intervals and push retry behaviour are not defined (Q-33).

---

## FR-24 – Edit Fee and Limit Values Without Redeploying

**Original Requirement:** An admin can edit fee and limit values without redeploying.

**Priority:** Should

**User Story:**

As an administrator, I want to change fee and limit values while the system is running, so that business changes can be applied without redeploying PayLink.

**Acceptance Criteria:**

**Scenario 1 – Change a Fee**

- Given PayLink is running,
- When an administrator changes the fixed electricity fee and saves it,
- Then fee calculations made after the change takes effect use the new value without a redeployment.

**Scenario 2 – Change a Limit**

- Given PayLink is running,
- When an administrator changes a daily or single-payment limit,
- Then limit checks made after the change takes effect use the new value without a redeployment.

**Scenario 3 – Existing Payments Unchanged**

- Given a payment already has a recorded fee and financial entries,
- When an administrator changes a fee value,
- Then that payment's recorded fee and ledger entries remain unchanged.

**Scenario 4 – Unauthorised User**

- Given a user is not an administrator,
- When the user attempts to change a fee or limit,
- Then the change is denied and the old value remains.

**Scenario 5 – Audit the Change**

- Given an administrator changes a value,
- When the change is saved,
- Then the action is written to the audit log.

**Note:** Input validation, promotion editing, when changes take effect, and a fee change between inquiry and confirmation are open (Q-34).

---

## FR-25 – Audit Log

**Original Requirement:** Every money movement and admin action is written to an audit log.

**Priority:** Must

**User Story:**

As a support employee, I want every money movement and administrative action to be recorded with who did it, when and why, so that investigations have a reliable trail.

**Acceptance Criteria:**

**Scenario 1 – Money Movements**

- Given a top-up, hold, final charge, hold release, fee-income entry, commission credit or approved refund occurs,
- When the movement is saved,
- Then an audit record states who initiated it, when it happened and why.

**Scenario 2 – Administrative Actions**

- Given an administrator adds, edits or disables a biller or service, or changes a fee or limit,
- When the action succeeds,
- Then an audit record states who performed it, when and why.

**Scenario 3 – System-Initiated Movement**

- Given a movement is triggered by a callback, re-query or reconciliation,
- When it is audited,
- Then the record identifies the system process or external source that caused it.

**Scenario 4 – No Unaudited Money Movement**

- Given the audit record cannot be written,
- When a money movement is attempted,
- Then the movement is not committed without it.

**Scenario 5 – No Duplicate Movement Record**

- Given a duplicate request or callback is ignored,
- When the audit log is checked,
- Then it shows no additional money movement.

**Note:** Support blocking and unblocking are also proposed for auditing (see FR-21). Retention, access and tamper protection are open (Q-35). Scenario 4 is a proposed way to guarantee the brief's 100% auditability target.

---

## FR-26 – Daily Reconciliation Report

**Original Requirement:** The system produces a daily reconciliation report from a settlement file.

**Priority:** Should

**User Story:**

As a support employee, I want a daily report that compares a biller's settlement file with PayLink's records, so that I can find and investigate differences.

**Acceptance Criteria:**

**Scenario 1 – Produce the Report**

- Given a biller's daily settlement file is available,
- When nightly reconciliation runs,
- Then PayLink compares it with its payment records and produces a report that lists every difference found.

**Scenario 2 – Unknown Payment Found in the File**

- Given a payment is in Unknown and the file confirms that the biller received it,
- When the file is reconciled,
- Then the payment changes to Completed and its completion financial movements happen once.

**Scenario 3 – Unknown Payment Not Received**

- Given a payment is in Unknown and reconciliation of the complete, relevant settlement file establishes that the biller did not receive it,
- When the result is applied,
- Then the payment changes to Failed, its hold is released, and it changes to Refunded (see Q-36).

**Scenario 4 – File Lists a Failed Payment**

- Given the file lists a payment that PayLink recorded as Failed (including one that has since become Refunded after release, see Q-37),
- When reconciliation runs,
- Then the difference is flagged for support review, and the payment state and wallet are not changed automatically.

**Scenario 5 – Matching Record**

- Given a Completed payment matches its settlement record,
- When reconciliation runs,
- Then it is not flagged as a difference.

**Scenario 6 – Same File Processed Again**

- Given a settlement file has already been processed,
- When it is processed again,
- Then no payment transition or financial movement is duplicated.

**Note:** Other difference types, such as amount mismatches and unmatched references, are proposed in Q-38.

---

## FR-27 – Refund Request for a Completed Payment

**Original Requirement:** A customer can request a refund of a completed payment; support approves it.

**Priority:** Could

**User Story:**

As a customer, I want to request a refund for a completed payment and have support review it, so that an eligible charge can be returned to my wallet.

**Acceptance Criteria:**

**Scenario 1 – Submit a Request**

- Given a customer has a Completed payment,
- When the customer requests a refund for it,
- Then a refund request is recorded for support review, and no money moves yet.

**Scenario 2 – Payment Not Completed**

- Given a payment is not in Completed,
- When the customer tries to request this type of refund,
- Then the request is refused.

**Scenario 3 – Support Approval**

- Given a refund request is awaiting review,
- When a support employee approves it,
- Then the agreed refund amount is returned to the customer's wallet with ledger and audit records.

**Scenario 4 – No Refund Without Approval**

- Given a request has not been approved,
- When the wallet is checked,
- Then no money has been returned because of the request.

**Scenario 5 – No Double Refund**

- Given an approved refund has been paid,
- When the approval is repeated,
- Then no second wallet credit is made.

**Design conflict – team decision required:** Section 2.5 makes Completed final, and its only route to Refunded is from Failed. This document therefore recommends that the payment **stays Completed** and that the refund is tracked on a separate refund request with its own ledger entries. The brief does not confirm this (Q-39). Refund amount, fee, commission and rejection handling are also open (Q-40).

---

## FR-28 – Admin Daily Totals

**Original Requirement:** An admin can view daily totals: payments, fees earned, commissions paid, failures per biller.

**Priority:** Could

**User Story:**

As an administrator, I want to view daily totals for payments, fees, commissions and failures per biller, so that I can monitor business activity and spot problem billers.

**Acceptance Criteria:**

**Scenario 1 – View Daily Totals**

- Given payments exist for a selected day,
- When an administrator requests that day's totals,
- Then the system shows payments, fees earned, commissions paid and failures per biller.

**Scenario 2 – Totals Match the Records**

- Given a prepared test day with known payments and ledger entries,
- When the totals are calculated,
- Then fees and commissions equal the sums of the corresponding ledger entries exactly.

**Scenario 3 – Failures After Refund**

- Given a payment entered Failed and then changed to Refunded,
- When failures per biller are counted,
- Then it is still counted once as a failure, based on its state history.

**Scenario 4 – Day With No Activity**

- Given no payments exist for the selected day,
- When the totals are requested,
- Then all totals are shown as zero.

**Scenario 5 – Unauthorised User**

- Given a user is not an administrator,
- When the user requests the daily totals,
- Then access is denied.

**Note:** The meaning of the "payments" total (count, value or both), the day boundary and the effect of FR-27 refunds are open (Q-41).

---

# 4. Non-Functional Requirements

NFR-1 to NFR-6 use the six qualities and headline targets in section 3.3 of the brief. The brief says that **tests or reports must show the number**. NFR-7 is derived from the business rules in section 2.6. Test sizes, latency thresholds and environment details marked **(proposed)** are this team's recommendations, not brief requirements. These are targets: none has been measured yet.

| ID | Quality | Requirement and measurable target | How it is measured | Pass condition |
|---|---|---|---|---|
| NFR-1 | Correctness | **0** double charges and **0** negative balances in the duplicate and concurrency tests. | Automated tests **(proposed sizes)**: (a) 100 simultaneous requests with one idempotency key; (b) 100 simultaneous payments with different keys on a wallet that funds exactly one, with the velocity rule isolated so that the wallet protection is what is tested; (c) a TopUpNet success callback delivered twice. Repeat (a) and (b) 20 times. | (a) 1 payment and 1 charge. (b) 1 payment obtains the hold, 99 are Rejected. (c) 1 completion. In every run, neither available nor held balance is ever below 0.00. |
| NFR-2 | Performance | Sustain **100 payments per second for 1 minute** against the mock billers (6,000 payments). | Load test on a recorded machine setup **(proposed)**. Use at least 1,200 funded accounts with enough daily allowance, because each account may make only 5 payments in 60 seconds. | At least 6,000 distinct payments accepted within the 60-second window, at 100 per second. **(Proposed)** unexpected errors = 0, every payment reaches its expected mock outcome after the test, and NFR-1 holds. Report throughput, p95 latency and error count. See Q-42. |
| NFR-3 | Resilience | An outage of one biller **does not stop payments to other billers**. | Take each of ElectroCo, AquaCo and TopUpNet down in turn (refused connections, then no response for more than 10 seconds) while sending payments to all three. **(Proposed)** 5 minutes per case with the same load as a healthy baseline run. | **(Proposed)** 100% of valid payments to healthy billers reach their expected result, and their p95 latency is at most 1.2 times the baseline. Payments to the unavailable biller never move money without a definite outcome: timed-out requests stay held in Unknown (see Q-43). |
| NFR-4 | Modifiability | Adding a biller changes **only the Biller Integration module and configuration**. | Add a fourth mock biller on a branch and inspect the changed files with `git diff --name-only`. Its tests may be added with the integration. | **0** changed production files in other modules, and all existing tests still pass. |
| NFR-5 | Auditability | **100%** of money movements have an audit record with **who, when and why**. | After the integration and hard-case tests, run a query that matches every money movement to its audit record. | Movements without an audit record = **0**. Audit records with an empty actor, time or reason = **0**. |
| NFR-6 | Testability | At least **70% line coverage on domain logic**, measured in CI. | The CI coverage tool reports domain-logic packages separately. The list of included packages is stored in the repository. | Pipeline fails below the threshold. **(Proposed)** set the gate **above 70%**, because the Phase 2 deliverables say "above 70%" while section 3.3 says "at least 70%". |
| NFR-7 | Monetary precision | All money uses **exact decimal types, never floating point**. | Review of the schema and code, plus tests of fee boundaries and ledger sums. | **0** floating-point money fields or calculations. Expected and actual amounts differ by **0.00 EGP**. |

## 4.1 NFR Traceability

| NFR | Related requirements | Related hard cases (section 2.7) |
|---|---|---|
| NFR-1 | FR-5, FR-10, FR-12, FR-14 | 1, 4, 6 |
| NFR-2 | FR-9, FR-19 | – |
| NFR-3 | FR-13, FR-15 | 2 (timeout behaviour) |
| NFR-4 | FR-15 | 8 |
| NFR-5 | FR-5, FR-25 | – |
| NFR-6 | All domain logic | All 8 hard cases need automated tests |
| NFR-7 | FR-5, FR-8, FR-16, FR-17 | – |

---

# 5. Priority Summary and Priority Review

## 5.1 All Functional Requirements

| Requirement ID | Requirement Name | Original Priority |
|---|---|---|
| FR-1 | Customer Registration and Basic Verification | Must |
| FR-2 | Upgrade Customer Verification | Should |
| FR-3 | View Wallet Balance and Transaction History | Must |
| FR-4 | Wallet Top-Up | Must |
| FR-5 | Ledger Entries for Every Balance Change | Must |
| FR-6 | Admin Management of Billers and Services | Must |
| FR-7 | View Available Billers and Required Input Fields | Must |
| FR-8 | Bill Inquiry and Fee Display | Must |
| FR-9 | Pay a Bill Using the Wallet | Must |
| FR-10 | Idempotency for Repeated Payment Requests | Must |
| FR-11 | Payment Life Cycle and Valid State Transitions | Must |
| FR-12 | Hold Funds Before Calling the Biller and Release Them After Failure | Must |
| FR-13 | Unknown Payment State and Retry Rules | Must |
| FR-14 | TopUpNet Asynchronous Callbacks | Must |
| FR-15 | Support Billers with Different Formats | Must |
| FR-16 | Service Fee Rules and Promotion | Must |
| FR-17 | Agent Payment and Commission | Should |
| FR-18 | Single-Payment and Daily Limits | Must |
| FR-19 | Payment Velocity Block | Should |
| FR-20 | Search a Payment by Reference | Must |
| FR-21 | Block and Unblock an Account | Should |
| FR-22 | Completion and Failure Notifications | Must |
| FR-23 | Notification Retry and Undelivered Status | Should |
| FR-24 | Edit Fee and Limit Values Without Redeploying | Should |
| FR-25 | Audit Log | Must |
| FR-26 | Daily Reconciliation Report | Should |
| FR-27 | Refund Request for a Completed Payment | Could |
| FR-28 | Admin Daily Totals | Could |

## 5.2 Priority Distribution

| Priority | FR-1 to FR-13 | FR-14 to FR-28 | Total |
|---|---:|---:|---:|
| Must | 12 | 7 | 19 |
| Should | 1 | 6 | 7 |
| Could | 0 | 2 | 2 |
| **Total** | **13** | **15** | **28** |

## 5.3 Review Against the Brief

All 28 priorities were compared with section 3.2 of the brief. They match, and **no priority was changed**. The 28 stories exceed the minimum of 25.

## 5.4 Delivery Risks Found During the Review

Some "Should" items are needed by other mandatory parts of the brief. Their official labels stay the same, but the team **should not drop or postpone them**.

| Item | Why it matters | Recommendation for planning |
|---|---|---|
| FR-23 (Should) | Hard case 5 requires SMS retries and an undelivered status, and each hard case needs an automated test. | Plan it together with FR-22. |
| FR-26 (Should) | Hard case 7 requires a reconciliation report. Settlement results can also resolve Unknown payments (FR-11, FR-13), and Phase 2 requires evolving Reconciliation. The module list marks Reconciliation as "extra". | Treat it as required for the final delivery. |
| FR-24 (Should) | Section 2.6 already requires business-rule numbers to be in configuration, not in code. FR-24 adds editing them without redeploying. | Externalise the values from the start. |
| FR-17 (Should) | The payment walkthrough includes commission when an agent is involved, and FR-4 (Must) includes agent cash. | Include agents in the initial design even if agent payment is built later. |
| FR-19 and FR-21 (Should) | The Must flow in FR-11 includes fraud checks, and section 2.2 lists velocity and blocked-account checks. | Design the fraud checks so that all three rules fit from the start. |

## 5.5 Hard Case Coverage

| Hard case (section 2.7) | Covered by |
|---|---|
| 1 – Same payment sent twice | FR-10, NFR-1 |
| 2 – ElectroCo answers after 12 seconds | FR-11, FR-13, FR-22 |
| 3 – AquaCo refuses with an error code | FR-12, FR-15, FR-22 |
| 4 – Two payments, balance covers one | FR-12, NFR-1 |
| 5 – SMS provider is down | FR-22, FR-23 |
| 6 – Duplicate TopUpNet callback | FR-14, NFR-1 |
| 7 – Settlement file lists a Failed payment | FR-26 |
| 8 – New biller added | FR-15, NFR-4 |

---

# 6. Open Questions, Ambiguities, and Proposed Decisions

The following points are not fully specified in the project brief. They should be discussed by the team before implementation.

The proposed decisions below are recommendations, not confirmed project requirements.

| ID | Related Requirement | Ambiguity / Missing Detail | Question for the Team | Proposed Decision / Recommendation | Status |
|---|---|---|---|---|---|
| Q-01 | FR-1 | The required customer registration fields are not listed. | What information must a customer provide during registration? | Agree on a minimal set of required registration fields before implementation. | Needs team approval |
| Q-02 | FR-1 / FR-2 | The process used to verify customers and upgrade their accounts is not described. | How does a customer move from Basic to Verified? Is approval manual or automatic? | Define a clear verification process and the exact condition for granting Verified status. | Needs team approval |
| Q-03 | FR-2 / Section 2.6 | The brief defines daily limits but does not explain precisely how the daily total is calculated. | Are rejected, failed, pending, or Unknown payments included in the daily payment total? | Define which payment states count toward the daily limit and document the rule consistently. | Needs team approval |
| Q-04 | FR-3 | The exact fields displayed in transaction history are not specified. | Should the history show the payment reference, date, amount, fee, and payment state? | Agree on the minimum transaction information needed by customers. | Needs team approval |
| Q-05 | FR-4 | Top-up limits and failure behavior are not specified. | Are there minimum or maximum top-up amounts? What happens when a simulated card top-up fails? | Define top-up validation and failure handling separately from bill-payment limits. | Needs team approval |
| Q-06 | FR-4 | The agent cash top-up workflow is not fully described. | Does the agent initiate the top-up, and how is the cash transaction confirmed? | Document the exact steps and the role responsible for confirming the cash top-up. | Needs team approval |
| Q-07 | FR-5 | The exact ledger entry structure is not provided. | Which information must each ledger entry contain? | Agree on the minimum information needed to identify and explain each money movement. | Needs team approval |
| Q-08 | FR-5 / FR-12 | The detailed accounting representation of a hold, successful payment, and released hold is not specified. | How should the ledger represent movement between available and held balances? | Define separate, traceable ledger movements for reserving, finalizing, and releasing funds. Ensure that the implementation never overwrites balances without corresponding ledger entries. | Needs team approval |
| Q-09 | FR-6 | The required biller and service configuration fields are not fully listed. | Which fields are required when an administrator creates or edits a biller or service? | Use the information required by the biller contracts and agree on a consistent catalog structure. | Needs team approval |
| Q-10 | FR-6 / FR-7 | The customer-visible behavior of disabled billers and services is not explicitly described. | Should disabled billers and services be hidden from customers or displayed as unavailable? | Define one consistent behavior for disabled catalog items. | Needs team approval |
| Q-11 | FR-7 | The full list of required input fields for every service is not provided in the requirements table. | What exact input fields are required by each supported service? | Derive the fields from the biller contracts and document them in the catalog. | Partially specified; needs team review |
| Q-12 | FR-8 | The brief does not specify how long a bill inquiry result remains valid. | Can a customer pay using an old inquiry result, or must the bill be queried again? | Agree on an inquiry validity rule and whether the biller must be queried again before payment. | Needs team approval |
| Q-13 | FR-8 | The rounding policy for displaying and calculating monetary values is not fully specified. | How many decimal places should be displayed, and how should calculated fees be rounded? | Use exact decimal types as required by the brief and agree on a consistent rounding and display policy. | Partially specified; needs team approval |
| Q-14 | FR-9 | The daily payment limit calculation and reset time are not described in detail. | At what time does the daily limit reset, and which payment states count toward it? | Define the business-day boundary and daily total calculation before implementation. | Needs team approval |
| Q-15 | FR-10 | The scope and lifetime of an idempotency key are not defined. | Is the key unique per customer, per payment endpoint, or across the entire system? How long is it retained? | Define the uniqueness scope and retention policy to ensure consistent duplicate-request handling. | Needs team approval |
| Q-16 | FR-10 | The brief does not explain what happens when the same idempotency key is reused with different payment data. | Should the system reject a request when its key matches an earlier request but its content differs? | Treat this as a separate validation case and agree on the expected response. | Needs team approval |
| Q-17 | FR-11 | The brief defines valid payment transitions but does not explain how duplicate or out-of-order external responses are handled. | What should happen if the system receives a repeated or delayed response after a payment has already reached a final state? | Ensure that only valid state transitions are accepted and that repeated events cannot create duplicate financial movements. | Needs team approval |
| Q-18 | FR-12 | The exact moment at which a payment is considered successfully charged is not detailed beyond biller confirmation. | Which ledger movements are required when a biller confirms a payment? | Agree on the accounting entries while preserving the rule that held funds are finalized only after successful confirmation. | Needs team approval |
| Q-19 | FR-13 | The phrase "re-queried" does not specify whether the system checks payment status or resends the original payment request. | Does a retry mean checking the payment status or submitting the payment again? | Prefer a status inquiry using the original unique payment reference. Do not resend a charge request unless the biller contract guarantees safe duplicate handling. | Needs team approval |
| Q-20 | FR-13 | The retry schedule is specified as after 1, 5, and 15 minutes, but the exact time reference is not explained. | Are these times measured from the original timeout or from the preceding retry? | Agree on the timer reference and document the schedule precisely. | Needs team approval |
| Q-21 | FR-13 | The brief does not describe what happens if a payment remains Unknown for a long time and no reconciliation result becomes available. | How should unresolved payments be handled if reconciliation cannot determine their result? | Define an operational escalation process without automatically refunding an unresolved payment. | Needs team approval |
| Q-22 | FR-14 | Callback authentication is not described, and neither is a callback with an unknown reference. | How does PayLink know a callback really comes from TopUpNet? What if no payment matches? | Verify the source using a mechanism agreed with the biller contract. Log unknown references without moving money. | Needs team approval |
| Q-23 | FR-14 | A later callback may contradict the first one, for example "failed" followed by "success". | What happens if a contradicting callback arrives after the result was applied? | Never change state or money automatically. Log it and flag it for support. | Needs team approval |
| Q-24 | FR-13 / FR-14 | The brief does not say how the 10-second timeout applies after TopUpNet replies "accepted". | Does the payment stay SentToBiller while waiting for the callback, and for how long? When does it become Unknown? | Apply the 10 seconds to the "accepted" reply. Then keep SentToBiller during a configured callback window, and move to Unknown and start re-queries if the window expires. This extends the meaning of "timeout", so confirm it with the instructor. | Needs team approval |
| Q-25 | FR-8 / FR-15 | NetCo has no live inquiry and answers the next morning, but FR-8 expects an inquiry and the live timeout does not apply. Mobile top-up also has no stated "bill" to inquire about. | How are the amount and states handled for NetCo and for mobile top-up? | Defer NetCo (optional). For top-up, let the customer enter the amount and show amount, fee and total before confirmation. | Needs team approval |
| Q-26 | FR-16 | Promotion boundaries and the moment of eligibility are not defined. | Are start and end dates inclusive, in which time zone, and is eligibility fixed at inquiry or at confirmation? | Inclusive dates in Africa/Cairo time. Fix the fee shown to the customer for the confirmed payment while the inquiry is valid (see Q-12). | Needs team approval |
| Q-27 | FR-17 | The agent payment flow is not described. | Is the customer's wallet or the agent's wallet debited (for example when the customer pays cash)? How does the customer consent? Whose limits and velocity count? | For this version, debit the customer's wallet (cash can first be added through FR-4), require customer confirmation and apply the customer's limits. | Needs team approval; blocks agent design |
| Q-28 | FR-18 | Simultaneous payments could each pass the daily limit but exceed it together. | Must the limit check count payments still in progress? | Yes. Reserve daily allowance atomically with the check, for every state that Q-03 decides to count. | Needs team approval |
| Q-29 | FR-19 | "More than 5 payments in 60 seconds" does not define what is counted or what happens to the 6th. | Do Rejected attempts count? Is the 6th rejected? Does the block stop payments only? | Count every new payment created, reject the 6th and block payments only. Attempts made during a block do not extend it. | Needs team approval |
| Q-30 | FR-20 | "Full history" is not defined. | Which records must support see? | State changes, ledger entries, re-queries, callbacks, notification results and refund requests. | Needs team approval |
| Q-31 | FR-19 / FR-21 | Manual blocking is not fully described. | Can agents be blocked? Is a reason required? Can support lift a velocity block? What happens to payments in progress? | Require a reason, allow support to lift either block, and let payments already past fraud checks follow the normal life cycle. Decide on agent blocking together with Q-27. | Needs team approval |
| Q-32 | FR-22 | The brief does not say whether Rejected is a "failure", which differs from the Failed state. It also does not name a channel for the "being processed" message. | Are SMS and push sent for Rejected? How is the Unknown message delivered? | Return the reason in the app or API response for Rejected. Show "being processed" in the response and send a push message. Send SMS and push for Failed. | Needs team approval |
| Q-33 | FR-23 | Retry count wording, intervals, push and email use are unclear. FR-23 says "failed notifications", section 2.6 names SMS and email, and FR-22 names SMS and push. | Is it 1 attempt plus 3 retries? What are the intervals? Is push retried? When is email sent? | 1 attempt plus 3 retries, configurable intervals, and the same rule for push. Do not add email events until agreed. | Needs team approval |
| Q-34 | FR-24 | Validation and timing of configuration changes are not defined. | When do changes take effect? What values are invalid? What if a fee changes between inquiry and confirmation? | Reject negative values and a minimum above its maximum. Apply changes immediately to new inquiries. If the shown total is no longer valid, ask the customer to confirm again. | Needs team approval |
| Q-35 | FR-25 | Audit retention, access rights and protection are not defined. | Who can read audit records, can they be changed, and how long are they kept? | Append-only records with restricted read access. Agree a retention period. | Needs team approval |
| Q-36 | FR-26 | A payment missing from one file might belong to a later settlement day, for example near midnight. | When is absence from a file enough proof that the biller did not receive the payment? | Treat it as proof only when the file is complete and covers the payment's settlement period. Otherwise keep it Unknown. | Needs team approval; money risk |
| Q-37 | FR-26 | Hard case 7 refers to a payment "PayLink has as Failed", but Failed normally becomes Refunded when the hold is released. | Must reconciliation also flag Refunded payments that appear in the file? How is the money corrected after review? | Flag both. The money may already be back in the wallet while the biller has recorded a payment. The correction process needs an explicit decision and must not add a new state transition. | Needs team approval |
| Q-38 | FR-26 | Only some kinds of difference are described. | Which other differences must be reported? | Also report amount mismatches, unknown references, duplicate lines and Completed payments missing from a complete file. | Needs team approval |
| Q-39 | FR-27 / FR-11 | Completed is final in section 2.5, but FR-27 allows refunding a completed payment. | What is the payment state after an approved refund? | Keep the payment Completed. Record the refund as a separate request with its own status and ledger entries. | Needs team approval; confirm with instructor |
| Q-40 | FR-27 | Refund terms are not defined. | Full or partial? Is the fee returned? Is agent commission reversed? Can support reject? Is the biller contacted? Is there a time limit? | Full bill amount only, at most one paid refund per payment, support may reject with a reason. Decide fee, commission and biller recovery before building FR-27. | Needs team approval |
| Q-41 | FR-28 | The totals are not precisely defined. | Count or value of payments? Which day and time zone? How are FR-27 refunds shown? | Show count and value of Completed payments by completion date in Africa/Cairo time, and show refunds separately. Count failures by the date they entered Failed. | Needs team approval |
| Q-42 | NFR-2 | The brief does not define the test machine, the biller mix or what a processed "payment" is when AquaCo takes 2 to 4 seconds and TopUpNet answers minutes later. | What mix and hardware are used, and when is a payment counted? | Record the hardware and mix. Count a payment once it is accepted and durably processing, then verify all final outcomes afterwards using short mock callback delays. | Needs team approval |
| Q-43 | FR-13 / NFR-3 | During an outage, a request that never reached the biller differs from one that timed out. The life cycle has no direct FundsHeld to Failed transition. | What should happen when PayLink already knows the biller is unavailable? | Prefer rejecting before the hold, while still Initiated. "Biller unavailable" is not one of the brief's reasons for Rejected, so confirm this. Never invent a new transition. | Needs team approval |
| Q-44 | FR-9 / FR-18 | The brief does not say whether the single-payment and daily limits apply to the bill amount or to the total with the fee. | Which amount is compared with the limits? | Use the bill amount, so that the fee or a promotion does not change whether a bill is within the limits. | Needs team approval; blocks FR-18 boundary tests |

## 6.1 Confirmed Rules That Must Not Be Changed

The following points are explicitly defined in the project brief and should not be treated as open design decisions:

| Topic | Confirmed Rule |
|---|---|
| Basic Daily Limit | 5,000 EGP |
| Verified Daily Limit | 30,000 EGP |
| Single Payment Minimum | 5 EGP |
| Single Payment Maximum | 10,000 EGP |
| Electricity Fee | Fixed 2.50 EGP |
| Water Fee | Fixed 2.50 EGP |
| Mobile Top-Up Fee | 1.5% of the amount, minimum 1 EGP |
| Internet Fee | 2 EGP up to 200 EGP; 4 EGP above 200 EGP |
| Promotion | Zero fee for one chosen biller during a configured promotion period |
| Payment Timeout | 10 seconds for live billers |
| Unknown Retry Schedule | Up to three re-queries after 1, 5, and 15 minutes |
| Velocity Rule | More than 5 payments in 60 seconds from one account: blocked for 10 minutes |
| Agent Commission | 40% of the service fee, credited to the agent's wallet when the payment completes |
| Notification Retry | A failed SMS or email is retried 3 times, then marked undelivered |
| Ledger | Every balance change creates a ledger entry; balances are computed from ledger entries |
| Unknown Refund Rule | Unknown payments must never be refunded automatically |
| Final Payment States | Completed, Rejected, and Refunded |
| Payment Amount Representation | Exact decimal types must be used; floating-point types must not be used for money |

---

# 7. Handover Notes

## 7.1 Design Consistency

- `use-case.puml` and `domain-class.puml` follow the terminology of this document.
- All diagrams must use the eight payment states and the transitions listed under FR-11.
- Funds are held before the biller is called. Unknown payments keep their hold.
- No diagram may add a Completed to Refunded transition. FR-27 is a separate refund request (Q-39).
- The ER diagram and the domain class diagram should be compared name by name before tagging `phase-1`.

## 7.2 Development, Testing and DevOps

- Turn each of the 8 hard cases in Section 5.5 into at least one automated test.
- Keep fees, limits, timeout, retry times and commission rate in configuration.
- Plan the NFR measurements in Section 4. The CI pipeline must report domain-logic coverage (NFR-6).

## 7.3 Decisions to Make First

These affect money handling or the design: Q-03, Q-14, Q-24, Q-27, Q-36, Q-37, Q-39, Q-40 and Q-44. Every "Needs team approval" entry still has to be accepted or changed by the team, because the Phase 1 pack must show the **decisions made**.

---

# 8. Final Quality Checklist

| Quality Check | Result | Notes |
|---|---|---|
| Problem summary and stakeholders | Passed | Regulators reclassified as Explicit (brief section 2.1). |
| FR-1 to FR-28 included | Passed | 28 user stories; the minimum is 25. |
| Every story has Given / When / Then criteria | Passed | |
| Priorities match the brief | Passed | 19 Must, 7 Should, 2 Could. None changed. |
| At least 6 measurable NFRs | Passed | 7 NFRs. Targets are defined but not yet measured. |
| Payment life cycle preserved | Passed | No added states or transitions. |
| All 8 hard cases traced | Passed | See Section 5.5. |
| Ambiguities documented | Passed | Q-01 to Q-44. |
| Team decisions recorded | **Needs review** | Recommendations are not yet approved decisions. |
| Acceptance criteria fully testable | **Needs review** | Some depend on open questions, mainly limits, agent payments and FR-27. |

**Overall Status: Ready for Team Review – Not Yet Approved.**
