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

    Note over Customer,PayLink: Customer is already authenticated. PayLink has the customer's account and verification context.

    rect rgb(245, 248, 255)
        Note over Customer,FeeCalc: A. Bill inquiry and fee calculation
        Customer->>PayLink: Select biller and submit meter number / phone number
        Note over PayLink,Biller: Live bill-inquiry path. Optional NetCo uses a daily batch CSV with no live inquiry and is outside this synchronous sequence.
        PayLink->>Biller: Inquire bill(account identifier)
        Biller-->>PayLink: Return outstanding bill amount and bill details
        PayLink->>FeeCalc: Calculate fee(biller type, bill amount, promotion dates)
        Note over FeeCalc: Electricity / water: 2.50 EGP<br/>Mobile: 1.5% of amount, minimum 1 EGP<br/>Internet: 2 EGP up to 200 EGP, 4 EGP above 200 EGP<br/>Promotion for the configured biller during configured dates: fee is 0 EGP
        FeeCalc-->>PayLink: Return service fee and total = bill amount + fee
        Note over FeeCalc,Ledger: All monetary values use exact decimal types. Never use floating-point arithmetic for money.
        PayLink-->>Customer: Display bill amount, service fee, and total payment amount
        Customer->>PayLink: Confirm payment(total amount, idempotency key)
    end

    rect rgb(245, 255, 247)
        Note over PayLink,Processor: B. Idempotency, payment creation, validation, and funds hold
        PayLink->>PayLink: Atomically look up / claim idempotency key
        alt Idempotency key already processed
            PayLink-->>Customer: Return the original payment result and current stored state
            Note over PayLink,Processor: Do not create another payment, reserve funds again, or repeat a biller request.
        else New idempotency key
            PayLink->>Processor: Start payment(bill amount, fee, total, account, key)
            Processor->>Processor: Create payment in Initiated state
            Processor->>Fraud: Evaluate account status, limits, and payment velocity
            Note over Fraud: Basic daily limit: 5,000 EGP<br/>Verified daily limit: 30,000 EGP<br/>More than 5 payments in 60 seconds: block account for 10 minutes<br/>Also enforce the 5 EGP to 10,000 EGP single-payment bounds<br/>Team must confirm whether the single-payment bound applies to bill amount or total including fee.
            Fraud-->>Processor: Return validation result and failure reason, if any

            alt Fraud / payment-policy checks fail
                Processor->>Processor: Initiated to Rejected
                Processor-->>PayLink: Payment rejected(reason)
                PayLink->>Notify: Send payment-failure SMS and push notification
                Notify-->>Customer: Deliver failure notification
                PayLink-->>Customer: Return Rejected status and reason
                Note over Wallet,Ledger: No reservation or ledger hold entry is created.
            else Fraud / payment-policy checks pass
                Processor->>Wallet: Reserve total payment amount(payment reference, total)
                Wallet->>Wallet: Atomically check available balance
                alt Insufficient available funds
                    Wallet-->>Processor: Reservation refused(insufficient funds)
                    Processor->>Processor: Initiated to Rejected
                    Processor-->>PayLink: Payment rejected(insufficient funds)
                    PayLink->>Notify: Send payment-failure SMS and push notification
                    Notify-->>Customer: Deliver failure notification
                    PayLink-->>Customer: Return Rejected status(insufficient funds)
                    Note over Wallet,Ledger: No funds are moved and no hold ledger entry is created.
                else Sufficient available funds
                    Wallet->>Ledger: Append hold entry(available minus total, held plus total)
                    Ledger-->>Wallet: Hold entry recorded
                    Wallet-->>Processor: Reservation successful(total now held)
                    Processor->>Processor: Initiated to FundsHeld

                    Note over Wallet,Ledger: Available balance decreases by the total, and held balance increases by the same total. The ledger entry is authoritative. Balances are derived from ledger entries and never overwritten directly.

                    Note over Processor,Biller: C. Send payment to the biller only after FundsHeld is committed
                    Processor->>Biller: Submit bill payment(bill amount, unique payment reference)
                    Processor->>Processor: FundsHeld to SentToBiller
                    Note over Processor,Biller: Start the 10-second live-biller response timeout after dispatch.

                    alt Biller confirms payment within 10 seconds
                        Biller-->>Processor: Definitive payment confirmation(success, payment reference)
                        Processor->>Processor: SentToBiller to Completed
                        Processor->>Wallet: Finalize held amount(payment reference, bill amount, fee)
                        Wallet->>Ledger: Append settlement entries(clear held amount and record biller payment)
                        Ledger-->>Wallet: Settlement entries recorded
                        Wallet-->>Processor: Held amount finalized
                        Processor-->>PayLink: Completed(payment reference)
                        PayLink->>Ledger: Record PayLink service-fee income(fee)
                        opt Payment was made through an agent
                            PayLink->>Wallet: Credit agent wallet(40% of service fee)
                            Wallet->>Ledger: Record agent commission credit
                            Ledger-->>Wallet: Commission entry recorded
                            Wallet-->>PayLink: Agent commission credited
                        end
                        PayLink->>Notify: Send completion SMS and push receipt
                        Notify-->>Customer: Deliver successful-payment notifications
                        PayLink-->>Customer: Return Completed status and receipt

                    else Biller refuses payment within 10 seconds
                        Biller-->>Processor: Definitive refusal(error code and reason)
                        Processor->>Processor: SentToBiller to Failed
                        Processor-->>PayLink: Failed(payment reference, reason)
                        PayLink->>Notify: Send payment-failure SMS and push notification
                        Notify-->>Customer: Deliver failure notification with reason
                        PayLink-->>Customer: Return Failed status and reason
                        Note over Wallet,Ledger: The hold-release workflow is intentionally handled in the separate Refund a Failed Payment sequence. It is not performed here.

                    else No definitive biller response within 10 seconds
                        Processor->>Processor: SentToBiller to Unknown
                        Processor-->>PayLink: Unknown(payment reference)
                        PayLink-->>Customer: Payment is still being processed, and funds remain reserved
                        Note over Wallet,Ledger: Keep the full amount held. Never release or refund funds while the payment is Unknown.

                        opt A late asynchronous biller callback arrives while payment is Unknown
                            Biller->>Processor: Callback(payment reference, success or failed)
                            alt Callback confirms payment
                                Processor->>Processor: Unknown to Completed
                                Processor->>Wallet: Finalize original held amount once
                                Wallet->>Ledger: Record settlement and clear hold
                                Ledger-->>Wallet: Settlement recorded
                                Wallet-->>Processor: Hold finalized
                                Processor-->>PayLink: Completed(payment reference)
                                PayLink->>Ledger: Record PayLink service-fee income
                                opt Agent was involved
                                    PayLink->>Wallet: Credit agent wallet(40% of service fee)
                                    Wallet->>Ledger: Record agent commission credit
                                    Ledger-->>Wallet: Commission entry recorded
                                end
                                PayLink->>Notify: Send completion SMS and push receipt
                                Notify-->>Customer: Deliver successful-payment notifications
                            else Callback confirms refusal
                                Processor->>Processor: Unknown to Failed
                                Processor->>PayLink: Report Failed(payment reference, reason)
                                PayLink->>Notify: Send payment-failure SMS and push notification
                                Notify-->>Customer: Deliver failure notification
                                Note over Wallet,Ledger: Release is handled by the separate Refund a Failed Payment sequence.
                            end
                        end

                        loop Up to 3 status re-queries, scheduled after 1, 5, and 15 minutes, while state remains Unknown
                            Note over Processor,Biller: Wait until the next configured retry time.
                            Processor->>Biller: Query payment status(original payment reference, do not submit a new charge)
                            alt Biller confirms payment was received
                                Biller-->>Processor: Status = paid
                                Processor->>Processor: Unknown to Completed
                                Processor->>Wallet: Finalize original held amount once
                                Wallet->>Ledger: Record settlement and clear hold
                                Ledger-->>Wallet: Settlement recorded
                                Wallet-->>Processor: Hold finalized
                                Processor-->>PayLink: Completed(payment reference)
                                PayLink->>Ledger: Record PayLink service-fee income
                                opt Agent was involved
                                    PayLink->>Wallet: Credit agent wallet(40% of service fee)
                                    Wallet->>Ledger: Record agent commission credit
                                    Ledger-->>Wallet: Commission entry recorded
                                end
                                PayLink->>Notify: Send completion SMS and push receipt
                                Notify-->>Customer: Deliver successful-payment notifications
                            else Biller confirms refusal / non-receipt
                                Biller-->>Processor: Status = refused / not received
                                Processor->>Processor: Unknown to Failed
                                Processor->>PayLink: Report Failed(payment reference, reason)
                                PayLink->>Notify: Send payment-failure SMS and push notification
                                Notify-->>Customer: Deliver failure notification
                                Note over Wallet,Ledger: Do not release funds in this diagram. The separate failed-payment sequence performs the release after Failed is confirmed.
                            else Still no definitive result
                                Biller-->>Processor: Status pending / unavailable
                                Note over Processor,Wallet: Remain Unknown, retain the original hold, and continue to the next scheduled check.
                            end
                        end

                        opt Payment is still Unknown after all 3 re-queries
                            PayLink->>PayLink: Reconcile payment reference against the nightly settlement file
                            Biller-->>PayLink: Provide settlement-file result for the payment reference
                            alt Settlement confirms payment was received
                                PayLink->>Processor: Resolve payment as biller-confirmed success
                                Processor->>Processor: Unknown to Completed
                                Processor->>Wallet: Finalize original held amount once
                                Wallet->>Ledger: Record settlement and clear hold
                                Ledger-->>Wallet: Settlement recorded
                                Wallet-->>Processor: Hold finalized
                                PayLink->>Ledger: Record PayLink service-fee income
                                opt Agent was involved
                                    PayLink->>Wallet: Credit agent wallet(40% of service fee)
                                    Wallet->>Ledger: Record agent commission credit
                                    Ledger-->>Wallet: Commission entry recorded
                                end
                                PayLink->>Notify: Send completion SMS and push receipt
                                Notify-->>Customer: Deliver successful-payment notifications
                            else Reconciliation confirms biller did not receive payment
                                PayLink->>Processor: Resolve payment as confirmed non-payment
                                Processor->>Processor: Unknown to Failed
                                Processor-->>PayLink: Failed(payment reference)
                                PayLink->>Notify: Send payment-failure SMS and push notification
                                Notify-->>Customer: Deliver failure notification
                                Note over Wallet,Ledger: The hold is released only by the separate Refund a Failed Payment sequence after the state becomes Failed.
                            else Reconciliation is inconclusive
                                Note over PayLink,Wallet: Keep payment Unknown and funds held. Do not refund automatically. Escalation policy is a team decision.
                            end
                        end
                    end
                end
            end
        end
    end

    Note over Notify,Customer: A notification delivery failure must not reverse or change the payment result. SMS/email retry policy: retry up to 3 times, then mark undelivered.

```
