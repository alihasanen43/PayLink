# Payment State Diagram

> Source: Mermaid. GitHub renders the diagram below. Drafted by Youssef; pending team review.

```mermaid
---
config:
  theme: base
---
stateDiagram-v2
    direction LR

    [*] --> Initiated

    Initiated --> FundsHeld : Fraud checks pass and wallet has sufficient funds
    Initiated --> Rejected : Fraud check fails or funds are insufficient
    FundsHeld --> SentToBiller : Payment request is sent to the biller
    SentToBiller --> Completed : Biller confirms payment
    SentToBiller --> Failed : Biller refuses payment
    SentToBiller --> Unknown : No response within the live-biller timeout
    Unknown --> Completed : Biller later confirms through callback, retry, or settlement file
    Unknown --> Failed : Biller later refuses or reconciliation confirms no payment
    Failed --> Refunded : Held funds are released to the wallet

    Completed --> [*]
    Rejected --> [*]
    Refunded --> [*]

    note right of Unknown
        Unknown is not a final state.
        Held funds remain reserved while the result is uncertain.
        Re-query up to three times after 1, 5, and 15 minutes.
        If still unresolved, wait for reconciliation.
        Never refund automatically while Unknown.
    end note

    note right of Failed
        Failed is not a final state.
        Release held funds before transitioning to Refunded.
    end note

    note right of Completed
        Completed is a final state.
        FR-27 completed-payment refund requests are a separate
        workflow and do not add a transition here.
    end note

```
