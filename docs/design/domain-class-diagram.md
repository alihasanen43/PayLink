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
    operationKey: String
    occurredAt: DateTime
  }
  class LedgerEntry {
    amount: Money
    bucket: BalanceBucket
    direction: LedgerDirection
    currency: String
    description: String
  }
  class PayLinkRevenueAccount {
    accountName: String
    currency: String
  }
  class LedgerDirection {
    <<enumeration>>
    Debit
    Credit
  }
  class TopUp {
    amount: Money
    method: TopUpMethod
    status
    externalReference [0..1]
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
    Revenue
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
    protocol
    messageFormat
    integrationVersion
  }
  class Service {
    name
  }
  class BillerService {
    externalServiceCode
    minAmount: Money [0..1]
    maxAmount: Money [0..1]
    supportsInquiry: Boolean
    active
  }
  class ServiceInputField {
    name
    label
    dataType
    required
    validationRule [0..1]
    displayOrder
  }
}
namespace Payment_Processing_and_Integration {
  class BillInquiry {
    inquiryReference: String
    inputValues
    billAmount: Money
    serviceFee: Money
    total: Money
    inquiryStatus
    billerResponseCode [0..1]
    inquiredAt: DateTime
  }
  class Payment {
    reference: String
    inputValues
    billAmount: Money
    serviceFee: Money
    total: Money
    state: PaymentState
    createdAt: DateTime
    transitionTo(newState)
  }
  class IdempotencyRecord {
    principalUserId
    operationScope
    key
    requestFingerprint
    recordStatus
    storedResult
    createdAt: DateTime
    boundAt: DateTime [0..1]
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
    externalPaymentReference
    externalEventId [0..1]
    dedupeFingerprint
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
    effectiveFrom: DateTime
    effectiveTo: DateTime [0..1]
    active: Boolean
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
    serviceFeeAmount: Money
    rate: Decimal
    amount: Money
    status
    createdAt: DateTime
    creditedAt: DateTime [0..1]
  }
}
namespace Fraud_Checks {
  class PaymentLimitPolicy
  class DailyLimit {
    level: VerificationLevel
    dailyAmount: Money
    minimumPayment: Money
    maximumPayment: Money
    effectiveFrom: DateTime
    effectiveTo: DateTime [0..1]
  }
  class VelocityPolicy {
    maxPayments: Integer
    windowSeconds: Integer
    blockMinutes: Integer
    effectiveFrom: DateTime
    effectiveTo: DateTime [0..1]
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
  class NotificationTemplate {
    templateKey
    channel: Channel
    templateContent
    active: Boolean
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
    coverageStart: DateTime
    coverageEnd: DateTime
    completeCoverage: Boolean
    receivedAt: DateTime
  }
  class SettlementRecord {
    paymentReference
    amount: Money
  }
  class ReconciliationRun {
    runKey: String
    status
    startedAt: DateTime
    completedAt: DateTime [0..1]
    producedAt: DateTime [0..1]
  }
  class Discrepancy {
    description
    reviewStatus
  }
  class RefundRequest {
    requestedAmount: Money
    approvedAmount: Money [0..1]
    reason
    status
    requestedAt: DateTime
    decidedAt: DateTime [0..1]
    creditedAt: DateTime [0..1]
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
PayLinkRevenueAccount "0..1" -- "0..*" LedgerEntry : fee income postings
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
Payment "0..1" --> "1" IdempotencyRecord : uses
Payment "1" *-- "1..*" PaymentStateChange
Payment "1" *-- "0..3" RequeryAttempt
Payment "0..1" -- "0..*" BillerCallback
Payment "0..1" -- "0..*" WalletTransaction : causes
BillerService "1" --> "0..*" FeeRule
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
Payment "0..*" --> "1" DailyLimit : applied limit configuration
User "1" -- "0..*" AccountBlock
SupportEmployee "0..1" -- "0..*" AccountBlock : creates / lifts
AccountBlock "0..*" ..> "0..1" VelocityPolicy : triggered by
Customer "1" -- "0..*" Notification : receives
Payment "0..1" -- "0..*" Notification
NotificationTemplate "0..1" --> "0..*" Notification : formats
Notification "1" *-- "0..*" NotificationAttempt
Biller "1" -- "0..*" SettlementFile : sends
SettlementFile "1" *-- "0..*" SettlementRecord
SettlementRecord "0..*" --> "0..1" Payment : matches
Biller "1" -- "0..*" ReconciliationRun : has
ReconciliationRun "1" *-- "0..*" SettlementFile : processes
ReconciliationRun "1" *-- "0..*" Discrepancy : identifies
Discrepancy "0..*" --> "0..1" Payment
Discrepancy "0..*" --> "0..1" SettlementRecord
Payment "1" -- "0..*" RefundRequest : only if Completed
SupportEmployee "0..1" -- "0..*" RefundRequest : decides
RefundRequest "1" --> "0..1" WalletTransaction
User "0..1" -- "0..*" AuditRecord : initiates
WalletTransaction "0..1" -- "1..*" AuditRecord : audited by
%% Design assumptions pending team approval:
%% - One wallet per customer and per agent. Balances are derived from LedgerEntry.
%% - The wallet used for agent payments requires team confirmation.
%% - SMS/email use one initial attempt plus three retries. Push retry policy is pending Q-33.
%% - NotificationAttempt is modelled as 0..*; channel-specific limits are business rules.
%% - RefundRequest does not change Payment.state. Completed stays final.
%% - Allowed PaymentState transitions follow section 2.5.
%% - Each LedgerEntry must reference exactly one Wallet or PayLinkRevenueAccount.
%% - Fee-income postings use PayLinkRevenueAccount; the accounting breakdown still needs team review.
%% - AuditRecord.actor can also represent system processes.

%% Persistence constraints to implement in the relational schema:
%% - Once Q-15 approves the key scope, enforce a unique key over the approved principal/scope/key tuple.
%% - RequeryAttempt unique: (payment, attemptNumber), with at most three attempts per payment.
%% - NotificationAttempt unique: (notification, attemptNumber); retry count depends on channel.
%% - BillerCallback dedupe: unique (biller, externalEventId) when event ID exists;
%%   otherwise unique (biller, dedupeFingerprint).
%% - Payment.reference maps to PAYMENT.payment_reference (unique in the ERD).
%% - DailyLimit maps to PAYMENT_LIMIT_CONFIG; VelocityPolicy maps to PAYMENT_RULE_CONFIG.
%% - PayLinkRevenueAccount, NotificationTemplate, ReconciliationRun and AuditRecord map to their corresponding ERD entities.
%% - Refund amount, fee treatment, commission reversal and biller recovery remain pending Q-40.
%% - PaymentState values and allowed transitions are defined only by PaymentState and the state diagram.

```
