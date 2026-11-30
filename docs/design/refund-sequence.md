# Refund a Failed Payment - Sequence Diagram

> Source: Mermaid. GitHub renders the diagram below. Drafted by Youssef; pending team review.

```mermaid
sequenceDiagram
    autonumber
    participant PayLink
    participant Processor as Payment Processor
    participant Wallet
    participant Ledger

    Note over PayLink,Processor: This sequence starts only after the Pay-Bill sequence has established Payment.state = Failed.
    Note over Processor,Wallet: First-time release requires the original hold to be Active and the full payment total to remain in Held balance. Duplicate requests may arrive after a prior release.
    Note over PayLink,Ledger: The failure SMS and push notifications are created when the payment enters Failed in the Pay-Bill sequence. This release sequence does not create duplicate failure notifications.

    PayLink->>Processor: Execute failed-payment release(payment reference, release operation identity)
    Processor->>Processor: Load payment and validate current state

    alt Payment is already Refunded
        Processor->>Processor: Retrieve original release result by payment reference
        Processor-->>PayLink: Return original Refunded result
        Note over Wallet,Ledger: No second release, balance change, ledger entry, audit movement, or payment-state transition.
    else Payment is Failed
        Processor->>Wallet: Check release operation identity(payment reference)
        Wallet-->>Processor: Return release-operation status
        alt Release operation was already committed
            Processor->>Processor: Verify original release posting and payment state history
            Processor->>Processor: Do not repeat the financial movement
            Processor-->>PayLink: Return previously recorded operation result or flag inconsistent history
            Note over Wallet,Ledger: Do not create another ledger entry, audit record, or wallet credit. If the recorded release and payment state disagree, flag the inconsistency for investigation.
        else New release operation or safe retry after rollback
            Processor->>Wallet: Find original active hold(payment reference)
            Wallet-->>Processor: Return hold status and original held amount
            alt Original hold exists, is Active, and amount matches payment total
                Processor->>Wallet: Release original hold exactly once(payment reference, amount)
                Wallet->>Wallet: Atomically claim release operation and revalidate hold status
                alt This request acquired the claim and the hold is still Active
                    Wallet->>Ledger: Commit held decrease, available increase, and audit metadata
                    Note over Wallet,Ledger: Record the release movement with actor or system process, timestamp, and reason. Wallet balances are derived from ledger entries.
                    alt Ledger entries and required audit record commit successfully
                        Ledger-->>Wallet: Release posting and audit record committed
                        Wallet-->>Processor: Funds released once(available increased, held decreased)
                        Processor->>Processor: Transition Failed to Refunded and append state history
                        Note over Processor,Ledger: The release posting, hold status, audit record, and Failed to Refunded transition must commit as one atomic business operation or an equivalent recoverable idempotent operation.
                        Processor-->>PayLink: PaymentRefunded(payment reference, released amount)
                    else Ledger or audit commit fails
                        Ledger-->>Wallet: Release posting rejected or rolled back
                        Wallet-->>Processor: Release not committed
                        Note over Processor,Wallet: Keep payment Failed and the original hold Active. Do not change balances or transition to Refunded. A later retry may safely repeat the same release operation.
                        Processor-->>PayLink: Release failed, no funds returned
                    end
                else Another request already owns the claim or the release was committed concurrently
                    Wallet-->>Processor: Return in-progress or original release-operation result
                    Note over Wallet,Ledger: The competing request must not create another release, ledger entry, audit record, or wallet credit.
                    Processor-->>PayLink: Return existing release-operation result
                end
            else Hold is missing, inactive, or amount does not match
                Wallet-->>Processor: Hold validation failed
                Processor->>Processor: Record discrepancy for investigation
                Note over Processor,Ledger: Do not create a new credit or infer that a release occurred. Reconcile existing hold and ledger history before corrective action.
                Processor-->>PayLink: Release not performed, discrepancy flagged
            end
        end
    else Payment is Unknown
        Processor-->>PayLink: Reject release because payment is unresolved
        Note over Processor,Wallet: Keep the original hold. Unknown must never be refunded automatically.
    else Payment is Completed, Rejected, or another non-Failed state
        Processor-->>PayLink: Reject failed-payment release for current state
        Note over Processor,Wallet: This workflow only releases a hold for a definitively Failed payment. Do not refund a Completed payment through this workflow.
    end

    Note over PayLink,Ledger: No Completed to Refunded transition is permitted. FR-27 completed-payment refunds are a separate RefundRequest workflow and are outside this failed-payment release sequence.

```
