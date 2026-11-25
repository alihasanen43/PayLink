# Use Case Diagram

*> Source: Mermaid. GitHub renders the diagram below. Draft for team review.*

```mermaid
---
title: PayLink - Use Case Diagram (Draft for team review)
---
flowchart LR
  %% Actors
  C[Customer]
  AG[Agent]
  AD[Administrator]
  SE[Support Employee]
  BI[External Biller]
  TU[TopUpNet]
  NP["Notification Provider<br/>(inferred)"]
  TM["Scheduler / Time<br/>(inferred)"]

  subgraph PayLink
    direction TB
    U_Register([Register account])
    U_Verify([Verify account])
    U_Upgrade([Upgrade to verified])
    U_Balance([View wallet balance])
    U_History([View transaction history])
    U_TopUp([Top up wallet])
    U_Pay([Pay bill])
    U_Inquiry([Inquire about bill])
    U_Fee([Calculate service fee])
    U_Fraud([Check fraud rules and limits])
    U_Hold([Hold wallet funds])
    U_Process([Process payment with biller])
    U_Status([Check payment status])
    U_Callback([Receive biller callback])
    U_Requery([Re-query unknown payment])
    U_Reconcile([Reconcile settlement])
    U_Notification([Receive notifications])
    U_Catalog([Manage billers and services])
    U_Fees([Manage fees and promotions])
    U_Limits([Manage payment limits])
    U_Blocks([Manage account blocks])
    U_Refund([Review completed-payment refund request])
    U_Discrepancy([Review reconciliation discrepancies])
    U_Audit([View audit records])
    U_AgentTopUp([Top up by agent cash])
    U_AgentPay([Perform payment for customer])
  end

  %% Actor associations
  C --- U_Register
  C --- U_Verify
  C --- U_Upgrade
  C --- U_Balance
  C --- U_History
  C --- U_TopUp
  C --- U_Pay
  C --- U_Status
  C --- U_Refund
  C --- U_Notification

  AG --- U_AgentTopUp
  AG --- U_AgentPay
  AG --- U_History

  AD --- U_Catalog
  AD --- U_Fees
  AD --- U_Limits
  AD --- U_Audit

  SE --- U_Blocks
  SE --- U_Refund
  SE --- U_Discrepancy
  SE --- U_Audit

  BI --- U_Inquiry
  BI --- U_Process
  BI --- U_Status
  BI --- U_Callback
  TU --- U_Process
  NP --- U_Notification
  TM --- U_Requery
  TM --- U_Reconcile

  %% Include relationships
  U_Pay -.->|include| U_Inquiry
  U_Pay -.->|include| U_Fee
  U_Pay -.->|include| U_Fraud
  U_Pay -.->|include| U_Hold
  U_Pay -.->|include| U_Process
  U_AgentPay -.->|include| U_Pay
  U_AgentTopUp -.->|include| U_TopUp
  U_Requery -.->|include| U_Status
  U_Reconcile -.->|include| U_Status

  %% Notes and modelling assumptions
  N1["Notification Provider is an inferred external actor. Confirm provider boundary with the team."]
  N2["Scheduler / Time is an inferred actor for retries and reconciliation. Confirm this boundary."]
  N3["FR-27 completed-payment refund is separate from automatic release of funds after a failed payment."]

  NP -.-> N1
  TM -.-> N2
  U_Refund -.-> N3
```
