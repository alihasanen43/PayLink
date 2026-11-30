# Use Case Diagram

*> Source: Mermaid. GitHub renders the diagram below. Draft for team review.*

```mermaid
usecase-beta
direction LR

%% ============================================================
%% EXTERNAL ACTORS
%% ============================================================
actor Customer("Customer")
actor Agent("Agent")
actor Administrator("Administrator")
actor SupportEmployee("Support Employee")
actor ExternalBiller("External Biller")
actor TopUpNet("TopUpNet")
actor NotificationProvider("Notification Provider")

%% ============================================================
%% PAYLINK SYSTEM BOUNDARY
%% ============================================================
systemBoundary PayLink["PayLink System"]
    %% Customer accounts, catalogue, and wallet
    RegisterAccount("Register account")
    RequestVerificationUpgrade("Request verification upgrade")
    BrowseBillerServices("View billers and required input fields")
    ViewWalletBalance("View available and held wallet balances")
    ViewTransactionHistory("View own transaction history")
    ViewAssistedPaymentInformation("View assisted-payment information")
    TopUpWallet("Top up wallet")
    AgentCashTopUp("Top up wallet using agent cash")

    %% Inquiry and payment
    InquireAboutBill("Inquire about bill")
    PayBill("Pay bill")
    AgentPayBill("Perform payment for customer")
    CalculateFeeAndTotal("Calculate service fee and payment total")
    ValidatePayment("Validate payment and fraud rules")
    CheckIdempotency("Check idempotency and preserve original result")
    ReserveWalletFunds("Reserve wallet funds")
    SubmitPaymentRequest("Submit payment request to biller")
    ReceiveBillerPaymentResult("Receive biller payment confirmation or refusal")
    ProcessBillerResult("Process biller result and update payment state")
    TrackPaymentStatus("Track payment status")

    %% Biller callbacks, retries, and reconciliation
    AcknowledgeTopUpRequest("Acknowledge asynchronous top-up request")
    ProcessTopUpNetCallback("Receive TopUpNet success or failure callback")
    RequeryUnknownPayment("Re-query an Unknown payment")
    RequestBillerStatus("Request payment status from biller")
    ReceiveSettlementFile("Receive biller settlement file")
    ReconcilePayments("Reconcile settlement data with PayLink payments")

    %% Notifications
    NotifyCustomerOfOutcome("Notify customer of Completed, Failed, or Unknown outcome")
    DeliverNotification("Deliver notification through provider")
    ReceivePaymentNotification("Receive payment notification")

    %% Failed-payment release and completed-payment refund request
    ReleaseFailedPaymentHold("Release hold after definitive payment failure")
    RequestCompletedPaymentRefund("Request refund for a Completed payment")
    ReviewCompletedPaymentRefund("Review and decide completed-payment refund request")
    ExecuteApprovedRefund("Execute approved completed-payment refund")

    %% Administration
    ManageBillersAndServices("Add, edit, and disable billers and services")
    ManageFeesAndPromotions("Manage fee rules and promotions")
    ManagePaymentLimits("Manage payment limits")
    ViewDailyTotals("View daily payment and financial totals")
    ViewAdministrativeAuditRecords("View administrative audit records")

    %% Support
    SearchPaymentByReference("Search payment by unique reference")
    ViewPaymentHistory("View complete payment history")
    ViewRelatedFinancialRecords("View related financial records")
    BlockAccount("Block account")
    UnblockAccount("Unblock account")
    ReviewReconciliationDiscrepancy("Review reconciliation discrepancy")
    ViewSupportAuditRecords("View relevant audit records")
end

%% ============================================================
%% ACTOR ASSOCIATIONS
%% ============================================================
Customer --> RegisterAccount
Customer --> RequestVerificationUpgrade
Customer --> BrowseBillerServices
Customer --> ViewWalletBalance
Customer --> ViewTransactionHistory
Customer --> TopUpWallet
Customer --> InquireAboutBill
Customer --> PayBill
Customer --> TrackPaymentStatus
Customer --> RequestCompletedPaymentRefund
Customer --> ReceivePaymentNotification

Agent --> AgentPayBill
Agent --> AgentCashTopUp
Agent --> ViewAssistedPaymentInformation

Administrator --> ManageBillersAndServices
Administrator --> ManageFeesAndPromotions
Administrator --> ManagePaymentLimits
Administrator --> ViewDailyTotals
Administrator --> ViewAdministrativeAuditRecords

SupportEmployee --> SearchPaymentByReference
SupportEmployee --> ViewPaymentHistory
SupportEmployee --> ViewRelatedFinancialRecords
SupportEmployee --> BlockAccount
SupportEmployee --> UnblockAccount
SupportEmployee --> ReviewCompletedPaymentRefund
SupportEmployee --> ReviewReconciliationDiscrepancy
SupportEmployee --> ViewSupportAuditRecords

%% External biller interactions
ExternalBiller --> InquireAboutBill
ExternalBiller --> SubmitPaymentRequest
ExternalBiller --> ReceiveBillerPaymentResult
ExternalBiller --> RequestBillerStatus
ExternalBiller --> ReceiveSettlementFile

%% TopUpNet-specific asynchronous contract
TopUpNet --> SubmitPaymentRequest
TopUpNet --> AcknowledgeTopUpRequest
TopUpNet --> ProcessTopUpNetCallback

%% External notification delivery
NotificationProvider --> DeliverNotification

%% ============================================================
%% INCLUDE RELATIONSHIPS: REQUIRED SHARED BEHAVIOR
%% ============================================================
PayBill ..> : include CalculateFeeAndTotal
InquireAboutBill ..> : include CalculateFeeAndTotal
PayBill ..> : include ValidatePayment
PayBill ..> : include ReserveWalletFunds
PayBill ..> : include SubmitPaymentRequest
PayBill ..> : include ReceiveBillerPaymentResult
ReceiveBillerPaymentResult ..> : include ProcessBillerResult
ValidatePayment ..> : include CheckIdempotency
ProcessBillerResult ..> : include NotifyCustomerOfOutcome
NotifyCustomerOfOutcome ..> : include DeliverNotification
RequeryUnknownPayment ..> : include RequestBillerStatus
ProcessTopUpNetCallback ..> : include ProcessBillerResult

%% Support search is distinct from the customer's own transaction history.
SearchPaymentByReference ..> : include ViewPaymentHistory

%% A received settlement file is processed through reconciliation.
ReceiveSettlementFile ..> : include ReconcilePayments

%% ============================================================
%% EXTEND RELATIONSHIPS: CONDITIONAL BEHAVIOR
%% ============================================================
ReleaseFailedPaymentHold ..> : extend ProcessBillerResult
ExecuteApprovedRefund ..> : extend ReviewCompletedPaymentRefund

%% ============================================================
%% USE-CASE GENERALIZATION: SHARED PAYMENT/TOP-UP BEHAVIOR
%% ============================================================
AgentPayBill --|> PayBill
AgentCashTopUp --|> TopUpWallet

%% ============================================================
%% DOMAIN NOTES / UNRESOLVED ASSUMPTIONS
%% ============================================================
note for InquireAboutBill "Available only for services whose BillerService supports live inquiry. It is not mandatory for PayBill. TopUpNet accepts a directly supplied phone number and amount. NetCo has no live inquiry."
note for AgentPayBill "Q-27 remains unresolved: do not assume whether the customer's or agent's wallet funds an agent-assisted payment. Customer authorization details are also not confirmed."
note for ProcessTopUpNetCallback "TopUpNet's accepted acknowledgement is not a PaymentState. Its later success or failed callback supplies the final result. Duplicate callbacks must not repeat state or financial effects."
note for RequeryUnknownPayment "Unknown payments are re-queried up to three times after 1, 5, and 15 minutes. Held funds must not be released while the result remains Unknown. Scheduling is internal, so no external Scheduler actor is assumed."
note for ReleaseFailedPaymentHold "Only after a definitive Failed result. Release the original hold, record the ledger movement, then apply Failed to Refunded. This is not the FR-27 completed-payment refund request."
note for RequestCompletedPaymentRefund "FR-27 is separate from failed-payment release. The proposed Q-39 interpretation keeps the original Payment Completed while a separate RefundRequest and its financial movements are processed. This interpretation is pending team approval. Refund amount, fee treatment, commission reversal, and biller recovery are pending Q-40."
note for ReconcilePayments "A missing payment reference proves non-payment only when the settlement file has complete and relevant coverage. A file listing a previously Failed or Refunded payment is flagged for support review, not automatically applied to wallet funds."

note for RequestBillerStatus "Q-19 remains pending. Use a status inquiry only where the biller contract supports it. Do not resend the original charge or assume every biller, including TopUpNet, exposes a status endpoint."
note for ViewRelatedFinancialRecords "The proposed scope of support-visible related records follows Q-30 and remains pending team approval."
note for ViewAdministrativeAuditRecords "Audit access permissions and retention are pending Q-35. This use case does not itself define read privileges."
note for ViewSupportAuditRecords "Audit access permissions and retention are pending Q-35. This use case does not itself define read privileges."

```
