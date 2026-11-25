# Refund a Failed Payment - Sequence Diagram

> Source: Mermaid. GitHub renders the diagram below. Drafted by Youssef; pending team review.

```mermaid
sequenceDiagram
    autonumber
    participant C as Customer
    participant B as External Biller
    participant PL as PayLink
    participant PP as Payment Processor
    participant W as Wallet
    participant L as Ledger
    participant N as Notification Service

    Note over PL,B: The payment request was already sent to the biller with a unique payment reference.
    Note over PP,W: Initial condition: payment is SentToBiller and its total amount is held in the wallet.

    alt Biller explicitly refuses the payment
        B-->>PL: Payment refused (paymentReference, failureReason)
        PL->>PP: Handle biller refusal (paymentReference, failureReason)
        PP->>PP: Find payment by reference and validate current state
        PP->>PP: Transition SentToBiller to Failed
        PP-->>PL: PaymentFailed (paymentReference, failureReason, heldAmount)
    else No response within the 10-second live-biller timeout
        Note over PL,B: No definitive biller response arrived before the timeout.
        PL->>PP: Report biller timeout (paymentReference)
        PP->>PP: Transition SentToBiller to Unknown
        PP-->>PL: PaymentUnknown (paymentReference)
        Note over PL,W: Keep the funds held. Do not release or refund while the result is Unknown.

        loop While status is Unknown, re-query up to 3 times (after 1, 5, and 15 minutes)
            PL->>B: Re-query payment result (paymentReference)
            alt Biller later confirms refusal
                B-->>PL: Refused (paymentReference, failureReason)
                PL->>PP: Apply late refusal (paymentReference, failureReason)
                PP->>PP: Transition Unknown to Failed
                PP-->>PL: PaymentFailed (paymentReference, failureReason, heldAmount)
            else Biller later confirms payment was received
                B-->>PL: Payment confirmed (paymentReference)
                PL->>PP: Apply late confirmation (paymentReference)
                PP->>PP: Transition Unknown to Completed
                PP-->>PL: PaymentCompleted (paymentReference)
            else Biller cannot yet determine the result
                B-->>PL: Pending / no definitive result
                Note over PL,W: Remain Unknown and keep the held funds reserved.
            end
        end

        opt Payment is still Unknown after the 3 re-queries
            PL->>PL: Wait for settlement reconciliation
            Note over PL,W: Funds remain held while reconciliation is pending.
            alt Settlement confirms the biller did not receive the payment
                PL->>PP: Apply reconciliation result: payment not received (paymentReference)
                PP->>PP: Transition Unknown to Failed
                PP-->>PL: PaymentFailed (paymentReference, reconciliation result)
            else Settlement confirms the biller received the payment
                PL->>PP: Apply reconciliation result: payment received (paymentReference)
                PP->>PP: Transition Unknown to Completed
                PP-->>PL: PaymentCompleted (paymentReference)
            else Reconciliation is inconclusive
                Note over PL,PP: Payment remains Unknown. Do not release the held funds.
            end
        end
    end

    alt Payment is Failed and its corresponding hold is still present
        PL->>W: Release held funds (paymentReference, heldAmount)
        W->>W: Locate the hold for this payment reference
        W->>L: Record release of held funds (paymentReference, heldAmount)
        L-->>W: Release ledger entry/entries recorded
        Note over W,L: Wallet balances are derived from ledger entries. The release moves value from held to available.
        W-->>PL: Funds released (available balance increased, held balance decreased)
        PL->>PP: Confirm fund release (paymentReference)
        PP->>PP: Transition Failed to Refunded
        PP-->>PL: PaymentRefunded (paymentReference)
        PL->>N: Notify customer of failure and returned funds (paymentReference, failureReason, heldAmount)
        N-->>C: SMS notification: Payment failed. Held funds returned to wallet.
        N-->>C: Push notification: Payment failed. Held funds returned to wallet.
        opt SMS delivery fails
            loop Up to 3 SMS delivery retries
                N->>N: Retry SMS delivery
            end
            Note over N: If SMS delivery still fails after 3 retries, mark it undelivered.
        end
    else Payment remains Unknown
        Note over PL,W: No fund release, no refund transition, and no return of the held amount.
    else Payment is Completed
        Note over PL,W: Do not release the hold as a failed-payment refund. The biller confirmed receipt.
    end

    opt A duplicate refusal or callback arrives after the payment is Refunded
        B-->>PL: Duplicate refusal / callback (paymentReference)
        PL->>PP: Process repeated biller response (paymentReference)
        PP->>PP: Detect that the payment is already Refunded
        PP-->>PL: Ignore duplicate response. No state change.
        Note over PL,L: Do not release funds again or create duplicate ledger movements.
    end

```
