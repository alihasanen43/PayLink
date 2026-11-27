# Pay a Bill - Sequence Diagram

> Source: Mermaid. GitHub renders the diagram below. Drafted by Youssef; pending team review.

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant PayLink
    participant Wallet
    participant Fraud as Fraud Checks
    participant FeeCalc as Fee Calculator
    participant Processor as Payment Processor
    participant Biller as External Biller
    participant Ledger
    participant Notify as Notification Service
    Note over Customer,PayLink: Customer is authenticated. PayLink has the customer account and verification context.
    Note over PayLink,Biller: NetCo is an optional daily batch CSV integration with no live inquiry. Its batch workflow is outside this live payment sequence.
    rect rgb(245, 248, 255)
        Note over Customer,FeeCalc: A. Bill inquiry and fee calculation
        Customer->>PayLink: Select biller and submit required input values
        alt Selected service supports live bill inquiry
            PayLink->>Biller: Inquire bill(meter number or service identifier)
            Biller-->>PayLink: Return outstanding bill amount and bill details
        else TopUpNet mobile top-up
            Customer->>PayLink: Provide phone number and top-up amount
            Note over PayLink,Biller: TopUpNet top-up amount is supplied by the customer. No live bill inquiry is assumed.
        end
        PayLink->>FeeCalc: Calculate fee(service type, bill amount, promotion eligibility)
        Note over FeeCalc: Electricity and water: 2.50 EGP<br/>Mobile top-up: 1.5 percent, minimum 1 EGP<br/>Internet: 2 EGP up to 200 EGP, 4 EGP above 200 EGP<br/>Eligible configured promotion: zero fee
        FeeCalc-->>PayLink: Return service fee and total amount
        Note over PayLink,FeeCalc: Total wallet payment = bill amount + service fee. All monetary calculations use exact decimal types.
        PayLink-->>Customer: Display bill amount, service fee, and total payment amount
        Customer->>PayLink: Confirm payment and submit idempotency key
    end
    rect rgb(245, 255, 247)
        Note over PayLink,Processor: B. Idempotency, payment creation, fraud validation, and funds reservation
        PayLink->>PayLink: Atomically claim idempotency key and compare request fingerprint
        Note over PayLink: Key uniqueness scope and retention are pending Q-15. Reusing a key with different request data is pending Q-16.
        alt Same key and same request data already processed
            PayLink-->>Customer: Return original payment reference and stored result
            Note over PayLink,Processor: Do not create another payment, reserve funds again, call the biller again, or create another notification.
        else Same key but different request data
            PayLink-->>Customer: Return idempotency conflict
            Note over PayLink: Conflict response is the proposed Q-16 behavior and requires team approval. No payment or financial movement is created.
        else New idempotency key
            PayLink->>Processor: Start payment(bill amount, fee, total, payer context, key)
            Processor->>Processor: Create payment in Initiated and record initial state history
            Processor->>Fraud: Validate account status, payment limits, and payment velocity
            Note over Fraud: Basic daily limit: 5,000 EGP<br/>Verified daily limit: 30,000 EGP<br/>Single payment: 5 to 10,000 EGP<br/>More than 5 payments in 60 seconds: block for 10 minutes<br/>Amount basis is pending Q-44. Daily counting states and reset boundary are pending Q-03 and Q-14.
            Fraud-->>Processor: Return validation result and reason
            alt Fraud or payment policy check fails
                Processor->>Processor: Initiated to Rejected
                Processor-->>PayLink: Payment rejected with reason
                PayLink-->>Customer: Return Rejected status and reason
                Note over Wallet,Ledger: No funds are held and no hold ledger entry is created. SMS and push behavior for Rejected is pending Q-32.
            else Fraud and payment policy checks pass
                Note over Processor,Wallet: Payer wallet ownership for agent-assisted payments is pending Q-27.
                Processor->>Wallet: Reserve total payment amount(payment reference, total)
                Wallet->>Wallet: Atomically verify available funds and claim the payment hold
                alt Insufficient available funds
                    Wallet-->>Processor: Reservation refused(insufficient funds)
                    Processor->>Processor: Initiated to Rejected
                    Processor-->>PayLink: Payment rejected due to insufficient funds
                    PayLink-->>Customer: Return Rejected status and reason
                    Note over Wallet,Ledger: No funds are moved and no hold ledger entry is created. Rejected notification policy remains pending Q-32.
                else Sufficient available funds
                    Wallet->>Ledger: Commit hold entries and audit metadata(available decreases, held increases)
                    Ledger-->>Wallet: Hold ledger entries and audit record committed
                    Wallet-->>Processor: Reservation successful(total amount held)
                    Processor->>Processor: Initiated to FundsHeld
                    Note over Processor,Ledger: The hold posting, audit record, hold status, and FundsHeld state update must be committed as one atomic business operation.
                    Note over Wallet,Ledger: Available balance decreases by the total. Held balance increases by the same total. Balances are derived from ledger entries.
                    Note over Processor,Biller: C. Submit payment only after the hold has been committed
                    Processor->>Biller: Submit bill payment(bill amount only, unique payment reference)
                    Processor->>Processor: FundsHeld to SentToBiller and append state history
                    Note over Processor,Biller: The biller receives the bill amount only. PayLink retains the service fee amount from the customer's total hold.
                    alt Synchronous live biller
                        Note over Processor,Biller: Start the 10-second live-biller response timeout after dispatch. AquaCo normally responds in 2 to 4 seconds and this delay is not itself a timeout.
                        alt Biller confirms success within 10 seconds
                            Biller-->>Processor: Definitive payment confirmation(success, payment reference)
                            Processor->>Processor: Record definitive success result for this payment reference
                        else Biller explicitly refuses within 10 seconds
                            Biller-->>Processor: Definitive refusal(error code and reason)
                            Processor->>Processor: Record definitive failure result and reason
                        else No definitive response within 10 seconds
                            Processor->>Processor: SentToBiller to Unknown and append state history
                            Processor-->>PayLink: Payment status is Unknown
                            Note over Wallet,Ledger: Keep the original hold. Do not release funds while the payment is Unknown.
                        end
                    else TopUpNet asynchronous biller
                        Note over Processor,Biller: Q-24 is unresolved. The acknowledgement timeout and the allowed callback waiting window require team and instructor approval.
                        alt TopUpNet returns accepted within the agreed acknowledgement timeout
                            Biller-->>Processor: accepted acknowledgement(payment reference)
                            Note over Processor: accepted is not a PaymentState. The payment remains SentToBiller and the hold remains active.
                            opt Final callback arrives while payment is SentToBiller
                                Biller->>PayLink: POST callback(payment reference, success or failed, event identifier)
                                PayLink->>Processor: Validate callback authenticity, reference, event identity, and current state
                                Note over PayLink,Processor: Callback authentication mechanism is pending Q-22 and must follow the biller integration contract.
                                Processor->>Processor: Atomically deduplicate event and claim at most one definitive outcome per payment reference
                                alt Authenticated success callback and first valid event
                                    Processor->>Processor: Record definitive success result once
                                else Authenticated failed callback and first valid event
                                    Processor->>Processor: Record definitive failure result and reason once
                                else Duplicate, unknown-reference, or invalid callback
                                    Processor->>Processor: Ignore or quarantine callback and record processing outcome
                                    Note over Processor,Ledger: No payment-state change, wallet movement, fee posting, commission, or second notification is created.
                                end
                            end
                            opt Agreed callback waiting window expires with no definitive result
                                Note over Processor: Callback-window duration and its starting point are pending Q-24. Only if no definitive callback result has been recorded and the payment remains SentToBiller, transition to Unknown.
                                Processor->>Processor: SentToBiller to Unknown and append state history
                                Processor-->>PayLink: Payment status is Unknown
                            end
                        else No accepted acknowledgement within the agreed acknowledgement timeout
                            Note over Processor: Applying the 10-second timeout to the accepted acknowledgement is the team's proposed Q-24 interpretation and requires approval.
                            Processor->>Processor: SentToBiller to Unknown and append state history
                            Processor-->>PayLink: Payment status is Unknown
                        end
                    end
                    opt Payment is Unknown and a late callback arrives
                        Biller->>PayLink: POST callback(payment reference, success or failed, event identifier)
                        PayLink->>Processor: Validate callback authenticity, reference, event identity, and current state
                        Note over PayLink,Processor: Callback authentication mechanism is pending Q-22 and must follow the biller integration contract.
                        Processor->>Processor: Atomically deduplicate event and claim at most one definitive outcome per payment reference
                        alt Authenticated success callback and first valid event
                            Processor->>Processor: Record definitive success result once
                        else Authenticated failed callback and first valid event
                            Processor->>Processor: Record definitive failure result and reason once
                        else Duplicate, unknown-reference, or invalid callback
                            Processor->>Processor: Ignore or quarantine callback and record processing outcome
                            Note over Processor,Ledger: No state change or financial movement is made for an ignored callback.
                        end
                    end
                    opt Payment remains Unknown and no definitive callback has been applied
                        loop Up to 3 status re-queries while payment remains Unknown and no definitive result is recorded
                            Note over Processor,Biller: Scheduled offsets are after 1, 5, and 15 minutes. Whether offsets are measured from the original timeout or previous attempt is pending Q-20.
                            Processor->>Biller: Query status using original payment reference
                            alt Biller confirms payment received
                                Biller-->>Processor: Status = paid
                                Processor->>Processor: Record definitive success result once and stop re-querying
                            else Biller confirms refusal or non-receipt
                                Biller-->>Processor: Status = refused or not received
                                Processor->>Processor: Record definitive failure result and stop re-querying
                            else Biller result remains pending or unavailable
                                Biller-->>Processor: Status = pending or unavailable
                                Note over Processor,Wallet: Remain Unknown. Retain the original hold and continue only at the next scheduled attempt.
                            end
                        end
                    end
                    opt Payment is still Unknown after all 3 re-queries and no definitive result is recorded
                        Biller-->>PayLink: Deliver settlement file covering the relevant payment period
                        PayLink->>Processor: Match settlement file against original payment reference
                        alt Complete relevant settlement evidence confirms payment received
                            PayLink->>Processor: Apply confirmed settlement success(payment reference)
                            Processor->>Processor: Record definitive success result once
                        else Complete relevant settlement evidence establishes non-receipt
                            PayLink->>Processor: Apply confirmed non-payment result(payment reference)
                            Processor->>Processor: Record definitive failure result and reason once
                        else File is incomplete, period is not covered, or result is inconclusive
                            Note over PayLink,Wallet: Keep payment Unknown and funds held. Absence from an incomplete or irrelevant file is not proof of non-payment. Q-36 requires team approval.
                        end
                    end
                    Note over Processor,Ledger: D. All definitive outcomes converge on one idempotent result-application operation. A direct response, callback, status query, or reconciliation result must not perform separate duplicate postings.
                    alt Definitive success result is available
                        Processor->>Wallet: Finalize original hold(payment reference, bill amount, service fee)
                        Wallet->>Ledger: Commit settlement entries and audit metadata(clear hold and record biller payment)
                        Ledger-->>Wallet: Settlement ledger entries and audit record committed
                        Wallet-->>Processor: Original hold finalized
                        Processor->>Processor: Transition SentToBiller or Unknown to Completed and append state history
                        PayLink->>Ledger: Credit PayLink revenue account with service-fee income and audit metadata(fee amount, actor, time, reason)
                        Ledger-->>PayLink: Fee income posting and audit record committed
                        opt Agent was involved
                            Note over PayLink,Wallet: Commission is 40 percent of the service fee and is credited only after Completed. The payer wallet for agent-assisted payments is pending Q-27.
                            Processor->>Processor: Create the payment's Commission record once(40 percent of service fee)
                            PayLink->>Wallet: Credit agent wallet with commission amount
                            Wallet->>Ledger: Commit agent-wallet credit and matching PayLink revenue-account debit with audit metadata(actor, time, reason)
                            Ledger-->>Wallet: Both commission ledger postings and audit record committed
                            Wallet-->>PayLink: Agent commission credited once
                        end
                        Note over Processor,Ledger: Hold finalization, Completed state, fee income, eligible commission, and audit records must be idempotent and committed consistently as one completion operation.
                        PayLink->>Notify: Create completion SMS and push notifications once
                        Notify-->>Customer: Deliver successful-payment notifications
                        PayLink-->>Customer: Return Completed status and receipt
                    else Definitive refusal or confirmed non-payment result is available
                        Processor->>Processor: Transition SentToBiller or Unknown to Failed and append state history
                        Processor-->>PayLink: PaymentFailed(payment reference, reason)
                        PayLink->>Notify: Create failure SMS and push notifications once
                        Notify-->>Customer: Deliver failure notifications with reason
                        PayLink-->>Customer: Return Failed status and reason
                        Note over PayLink,Wallet: The original hold remains active until the separate Refund a Failed Payment sequence releases it and transitions Failed to Refunded.
                    else No definitive result is available
                        Note over Processor,Wallet: Payment remains Unknown. The original hold remains active. Do not release or refund funds automatically.
                        PayLink-->>Customer: Inform customer that the payment is still being processed
                        Note over PayLink,Notify: The channel used for the Unknown status message is pending Q-32. It must not report success or failure.
                    end
                end
            end
        end
    end
    opt Settlement file later lists a payment already recorded as Failed or Refunded
        PayLink->>Processor: Report settlement discrepancy(payment reference, settlement record)
        Processor->>Processor: Compare payment state history and existing release ledger entries
        Processor->>PayLink: Flag discrepancy for support review
        Note over Processor,Ledger: Do not automatically change the Failed or Refunded state or alter wallet balances. Any recovery requires a separate approved procedure under Q-37.
    end
    opt Duplicate or contradictory callback arrives after a definitive result
        Biller->>PayLink: POST repeated callback(payment reference, result, event identifier)
        PayLink->>Processor: Validate and process repeated callback
        Processor->>Processor: Detect duplicate event or conflict with already applied result
        Note over Processor,Ledger: Ignore duplicate events. Log and flag contradictory results for support review under pending Q-23. Do not change a final state or create further ledger movements, fee income, commission, or result notifications.
    end
    Note over Notify,Customer: Notification delivery failure must not reverse or change the payment result. The official rule allows 3 retries for failed SMS or email. Push retry behavior is pending Q-33.

```
