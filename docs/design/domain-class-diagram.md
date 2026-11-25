# Domain Class Diagram

*> Source: Mermaid. GitHub renders the diagram below. Draft for team review.*

```mermaid
---
title: PayLink - Domain Class Diagram (Draft for team review)
---
classDiagram
direction LR

namespace Accounts_and_Wallet {
  class User {
    <<abstract>>
    accountStatus
  }
  class WalletOwner {
    <<abstract>>
  }
  class Customer {
    verificationLevel: VerificationLevel
    upgradeToVerified()
  }
  class Agent
  class Administrator
  class SupportEmployee
  class Wallet {
    /availableBalance: Money
    /heldBalance: Money
  }
  class WalletTransaction {
    type: WalletTransactionType
    occurredAt: DateTime
  }
  class LedgerEntry {
    amount: Money
    bucket: BalanceBucket
  }
  class TopUp {
    amount: Money
    method: TopUpMethod
  }
  class Hold {
    amount: Money
    status: HoldStatus
  }
  class Money {
    <<value object>>
    amount: Decimal
    currency = EGP
  }
  class VerificationLevel {
    <<enumeration>>
    Basic
    Verified
  }
  class WalletTransactionType {
    <<enumeration>>
    TopUp
    Hold
    Charge
    Release
    FeeIncome
    Commission
    CompletedPaymentRefund
  }
  class BalanceBucket {
    <<enumeration>>
    Available
    Held
  }
  class TopUpMethod {
    <<enumeration>>
    SimulatedCard
    AgentCash
  }
  class HoldStatus {
    <<enumeration>>
    Active
    Captured
    Released
  }
}

namespace Biller_Catalog {
  class Biller {
    name
    active
  }
  class Service {
    name
  }
  class BillerService {
    minAmount: Money [0..1]
    maxAmount: Money [0..1]
    active
  }
  class ServiceInputField {
    name
    label
    required
  }
}

namespace Payment_Processing_and_Integration {
  class BillInquiry {
    inputValues
    billAmount: Money
    serviceFee: Money
    total: Money
    inquiredAt: DateTime
  }
  class Payment {
    reference unique
    inputValues
    billAmount: Money
    serviceFee: Money
    total: Money
    state: PaymentState
    createdAt: DateTime
    transitionTo(newState)
  }
  class IdempotencyRecord {
    key
    originalResult
  }
  class PaymentStateChange {
    fromState: PaymentState [0..1]
    toState: PaymentState
    changedAt: DateTime
    reason [0..1]
  }
  class RequeryAttempt {
    attemptNumber: 1..3
    attemptedAt: DateTime
    outcome
  }
  class BillerCallback {
    result
    receivedAt: DateTime
    processingOutcome
  }
  class PaymentState {
    <<enumeration>>
    Initiated
    FundsHeld
    SentToBiller
    Completed
    Failed
    Unknown
    Rejected
    Refunded
  }
}

namespace Fees_and_Commissions {
  class FeeRule {
    calculate(amount: Money): Money
  }
  class FixedFeeRule {
    fee: Money
  }
  class PercentageFeeRule {
    rate: Decimal
    minimumFee: Money
  }
  class TieredFeeRule
  class FeeTier {
    upToAmount: Money [0..1]
    fee: Money
  }
  class Promotion {
    startDate
    endDate
    appliesOn(date): Boolean
  }
  class CommissionPolicy {
    rate: Decimal
  }
  class Commission {
    amount: Money
    creditedAt: DateTime
  }
}

namespace Fraud_Checks {
  class PaymentLimitPolicy {
    minimumSingle: Money
    maximumSingle: Money
  }
  class DailyLimit {
    level: VerificationLevel
    amount: Money
  }
  class VelocityPolicy {
    maxPayments: Integer
    windowSeconds: Integer
    blockMinutes: Integer
  }
  class AccountBlock {
    source: BlockSource
    reason
    startedAt: DateTime
    expiresAt: DateTime [0..1]
    liftedAt: DateTime [0..1]
  }
  class BlockSource {
    <<enumeration>>
    Support
    VelocityRule
  }
}

namespace Notifications {
  class Notification {
    channel: Channel
    message
    status: NotificationStatus
  }
  class NotificationAttempt {
    attemptedAt: DateTime
    result
  }
  class Channel {
    <<enumeration>>
    SMS
    Email
    Push
  }
  class NotificationStatus {
    <<enumeration>>
    Pending
    Sent
    Undelivered
  }
}

namespace Reconciliation_and_Refunds {
  class SettlementFile {
    settlementDate
    receivedAt: DateTime
  }
  class SettlementRecord {
    paymentReference
    amount: Money
  }
  class ReconciliationReport {
    producedAt: DateTime
  }
  class Discrepancy {
    description
    reviewStatus
  }
  class RefundRequest {
    requestedAt: DateTime
    status
    decidedAt: DateTime [0..1]
  }
}

namespace Audit {
  class AuditRecord {
    actor
    occurredAt: DateTime
    action
    reason
  }
}

User <|-- WalletOwner
User <|-- Administrator
User <|-- SupportEmployee
WalletOwner <|-- Customer
WalletOwner <|-- Agent
WalletOwner "1" *-- "1" Wallet
Wallet "0..1" -- "0..*" LedgerEntry
WalletTransaction "1" *-- "1..*" LedgerEntry
TopUp "1" --> "0..1" WalletTransaction : recorded by
TopUp "0..*" --> "1" Wallet : credits
TopUp "0..*" --> "0..1" Agent : cash taken by
Wallet "1" -- "0..*" Hold
Hold "1" --> "1..2" WalletTransaction : created / settled by

Biller "1" *-- "0..*" BillerService : offers
Service "1" -- "0..*" BillerService : offered as
BillerService "1" *-- "1..*" ServiceInputField

BillInquiry "0..*" --> "1" BillerService
Customer "1" -- "0..*" BillInquiry : requests
Customer "1" -- "0..*" Payment : for
Agent "0..1" -- "0..*" Payment : performs
Payment "0..*" --> "1" BillerService
Payment "0..1" --> "0..1" BillInquiry : based on
Payment "0..*" --> "1" Wallet : funded from
Payment "1" -- "0..1" Hold
Payment "1" *-- "1" IdempotencyRecord
Payment "1" *-- "1..*" PaymentStateChange
Payment "1" *-- "0..3" RequeryAttempt
Payment "1" -- "0..*" BillerCallback
Payment "1" -- "0..*" WalletTransaction : causes

BillerService "0..*" --> "1" FeeRule
FeeRule <|-- FixedFeeRule
FeeRule <|-- PercentageFeeRule
FeeRule <|-- TieredFeeRule
TieredFeeRule "1" *-- "2..*" FeeTier
Promotion "0..*" --> "1" Biller : applies to
Payment "1" -- "0..1" Commission
Agent "1" -- "0..*" Commission : earns
Commission "0..*" --> "1" CommissionPolicy
Commission "1" --> "0..1" WalletTransaction : credited by

PaymentLimitPolicy "1" *-- "2" DailyLimit
WalletOwner "1" -- "0..*" AccountBlock
SupportEmployee "0..1" -- "0..*" AccountBlock : creates / lifts
AccountBlock "0..*" ..> "0..1" VelocityPolicy : triggered by

Customer "1" -- "0..*" Notification : receives
Payment "1" -- "0..*" Notification
Notification "1" *-- "1..4" NotificationAttempt

Biller "1" -- "0..*" SettlementFile : sends
SettlementFile "1" *-- "0..*" SettlementRecord
SettlementRecord "0..*" --> "0..1" Payment : matches
SettlementFile "1" -- "0..*" ReconciliationReport
ReconciliationReport "1" *-- "0..*" Discrepancy
Discrepancy "0..*" --> "0..1" Payment
Discrepancy "0..*" --> "0..1" SettlementRecord
Payment "1" -- "0..*" RefundRequest : only if Completed
SupportEmployee "0..1" -- "0..*" RefundRequest : decides
RefundRequest "1" --> "0..1" WalletTransaction

User "0..1" -- "0..*" AuditRecord : initiates
WalletTransaction "1" -- "1..*" AuditRecord : audited by

%% Design assumptions pending team approval:
%% - One wallet per customer and per agent. Balances are derived from LedgerEntry.
%% - The wallet used for agent payments requires team confirmation.
%% - NotificationAttempt 1..4 assumes one attempt plus three retries.
%% - RefundRequest does not change Payment.state. Completed stays final.
%% - Allowed PaymentState transitions follow section 2.5.
%% - A LedgerEntry without a Wallet represents PayLink fee income.
%% - The fee-income account and exact ledger accounting structure need team review.
%% - AuditRecord.actor can also represent system processes.
```
