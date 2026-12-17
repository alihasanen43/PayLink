# Database ER Diagram

> Source: Mermaid. GitHub renders the diagram below. Drafted by Youssef; pending team review.

```mermaid
erDiagram
    USER_ACCOUNT {
        uuid user_id PK
        int verification_level_id FK
        varchar role
        varchar full_name
        varchar email UK
        varchar phone UK
        varchar password_hash
        varchar account_status
        datetime created_at
    }
    VERIFICATION_LEVEL {
        int verification_level_id PK
        varchar level_name UK
    }
    ACCOUNT_BLOCK {
        uuid account_block_id PK
        uuid account_id FK
        uuid created_by_user_id FK "nullable for system block"
        uuid lifted_by_user_id FK "nullable until lifted"
        varchar block_source
        varchar reason
        datetime blocked_at
        datetime blocked_until "nullable for manual indefinite block"
        datetime lifted_at "nullable until lifted"
    }
    WALLET {
        uuid wallet_id PK
        uuid owner_user_id FK "unique"
        varchar currency_code
        datetime created_at
    }
    PAYLINK_REVENUE_ACCOUNT {
        uuid revenue_account_id PK
        varchar account_name UK
        varchar currency_code
        datetime created_at
    }
    WALLET_HOLD {
        uuid hold_id PK
        uuid payment_id FK "unique"
        uuid wallet_id FK
        decimal amount
        varchar hold_status
        datetime created_at
        datetime finalized_at
        datetime released_at
    }
    WALLET_TRANSACTION {
        uuid wallet_transaction_id PK
        uuid payment_id FK "nullable"
        uuid hold_id FK "nullable"
        uuid top_up_id FK "nullable unique"
        uuid commission_id FK "nullable unique"
        uuid refund_request_id FK "nullable unique"
        varchar operation_type
        decimal amount
        varchar operation_key UK
        datetime created_at
    }
    LEDGER_ENTRY {
        uuid ledger_entry_id PK
        uuid wallet_transaction_id FK
        uuid wallet_id FK "nullable"
        uuid revenue_account_id FK "nullable"
        varchar balance_bucket
        varchar direction
        decimal amount
        varchar currency_code
        datetime created_at
        varchar description
    }
    TOP_UP {
        uuid top_up_id PK
        uuid wallet_id FK
        uuid initiated_by_user_id FK
        varchar top_up_method
        decimal amount
        varchar top_up_status
        varchar external_reference
        datetime created_at
        datetime completed_at
    }
    BILLER {
        uuid biller_id PK
        varchar biller_name UK
        varchar protocol
        varchar message_format
        varchar integration_version
        varchar biller_status
    }
    SERVICE {
        uuid service_id PK
        varchar service_name
        varchar service_type UK
        varchar service_status
    }
    BILLER_SERVICE {
        uuid biller_service_id PK
        uuid biller_id FK
        uuid service_id FK
        varchar external_service_code
        boolean supports_inquiry
        decimal minimum_amount
        decimal maximum_amount
        varchar service_status
    }
    SERVICE_INPUT_FIELD {
        uuid input_field_id PK
        uuid biller_service_id FK
        varchar field_key
        varchar field_label
        varchar data_type
        boolean is_required
        varchar validation_rule
        int display_order
    }
    BILL_INQUIRY {
        uuid inquiry_id PK
        uuid customer_user_id FK
        uuid biller_service_id FK
        varchar inquiry_reference UK
        decimal bill_amount
        varchar inquiry_status
        varchar biller_response_code
        datetime queried_at
    }
    BILL_INQUIRY_INPUT_VALUE {
        uuid inquiry_input_value_id PK
        uuid inquiry_id FK
        uuid input_field_id FK "nullable if field retired"
        varchar field_key_snapshot
        text field_value
    }
    PAYMENT {
        uuid payment_id PK
        uuid idempotency_record_id FK "unique not null"
        uuid customer_user_id FK
        uuid agent_user_id FK "nullable"
        uuid funding_wallet_id FK
        uuid biller_service_id FK
        uuid inquiry_id FK "nullable"
        uuid fee_rule_id FK
        uuid promotion_id FK "nullable"
        uuid limit_config_id FK
        varchar payment_reference UK
        varchar external_payment_reference
        decimal bill_amount
        decimal service_fee
        decimal total_amount
        varchar payment_state
        varchar rejection_reason
        datetime created_at
        datetime updated_at
        datetime completed_at
    }
    PAYMENT_INPUT_VALUE {
        uuid payment_input_value_id PK
        uuid payment_id FK
        uuid input_field_id FK "nullable if field retired"
        varchar field_key_snapshot
        text field_value
    }
    PAYMENT_STATE_HISTORY {
        uuid state_history_id PK
        uuid payment_id FK
        varchar previous_state "nullable only for Initiated row"
        varchar new_state
        varchar triggering_event
        varchar event_source
        datetime changed_at
    }
    IDEMPOTENCY_RECORD {
        uuid idempotency_record_id PK
        uuid principal_user_id FK
        varchar operation_scope
        varchar idempotency_key
        varchar request_fingerprint
        varchar record_status
        text stored_result
        datetime created_at
        datetime bound_at
    }
    REQUERY_ATTEMPT {
        uuid requery_attempt_id PK
        uuid payment_id FK
        int attempt_number
        datetime scheduled_for
        datetime attempted_at
        varchar result_status
        varchar response_code
    }
    BILLER_CALLBACK {
        uuid callback_id PK
        uuid biller_id FK
        uuid payment_id FK "nullable for unknown reference"
        varchar external_payment_reference
        varchar external_event_id "nullable if contract omits it"
        varchar dedupe_fingerprint
        varchar event_type
        varchar payload_hash
        text payload_snapshot
        datetime received_at
        datetime processed_at
        varchar processing_result
    }
    PAYMENT_LIMIT_CONFIG {
        uuid limit_config_id PK
        int verification_level_id FK
        decimal daily_limit
        decimal minimum_payment
        decimal maximum_payment
        datetime effective_from
        datetime effective_to
        uuid updated_by_user_id FK "nullable for system configuration"
    }
    PAYMENT_RULE_CONFIG {
        uuid payment_rule_config_id PK
        int velocity_payment_threshold
        int velocity_window_seconds
        int block_duration_minutes
        datetime effective_from
        datetime effective_to
        uuid updated_by_user_id FK "nullable for system configuration"
    }
    FEE_RULE {
        uuid fee_rule_id PK
        uuid biller_service_id FK
        varchar calculation_type "FIXED, PERCENTAGE, TIERED"
        decimal fixed_fee "nullable unless FIXED"
        decimal percentage_rate "nullable unless PERCENTAGE"
        decimal minimum_fee "nullable"
        decimal tier_threshold "nullable unless TIERED"
        decimal fee_at_or_below_threshold "nullable unless TIERED"
        decimal fee_above_threshold "nullable unless TIERED"
        datetime effective_from
        datetime effective_to "nullable"
        boolean is_active
        uuid updated_by_user_id FK "nullable for system configuration"
    }
    COMMISSION_RULE {
        uuid commission_rule_id PK
        decimal commission_rate "percentage from 0 to 100"
        datetime effective_from
        datetime effective_to "nullable"
        boolean is_active
        uuid updated_by_user_id FK "nullable for system configuration"
        datetime created_at
    }
    PROMOTION {
        uuid promotion_id PK
        uuid biller_id FK
        varchar promotion_name
        datetime starts_at
        datetime ends_at
        boolean is_active
        uuid configured_by_user_id FK "nullable for system configuration"
    }
    COMMISSION {
        uuid commission_id PK
        uuid payment_id FK "unique"
        uuid commission_rule_id FK
        uuid agent_user_id FK
        uuid agent_wallet_id FK
        decimal service_fee_amount
        decimal commission_rate "applied percentage snapshot"
        decimal commission_amount
        varchar commission_status "CREDITED after immediate wallet posting"
        datetime created_at
        datetime credited_at
    }
    NOTIFICATION_TEMPLATE {
        uuid template_id PK
        varchar template_key UK
        varchar channel
        text template_content
        boolean is_active
    }
    NOTIFICATION {
        uuid notification_id PK
        uuid recipient_user_id FK
        uuid payment_id FK "nullable"
        uuid template_id FK "nullable"
        varchar channel
        text content_snapshot
        varchar delivery_status
        datetime created_at
        datetime completed_at
    }
    NOTIFICATION_ATTEMPT {
        uuid notification_attempt_id PK
        uuid notification_id FK
        int attempt_number
        datetime attempted_at
        varchar delivery_result
        varchar provider_response
    }
    REFUND_REQUEST {
        uuid refund_request_id PK
        uuid payment_id FK
        uuid customer_user_id FK
        uuid reviewed_by_user_id FK "nullable"
        uuid credit_wallet_id FK "nullable until approved"
        decimal requested_amount
        decimal approved_amount
        varchar reason
        varchar request_status
        datetime requested_at
        datetime reviewed_at
        datetime credited_at
    }
    RECONCILIATION_RUN {
        uuid reconciliation_run_id PK
        uuid biller_id FK
        date reconciliation_date
        varchar run_key UK
        datetime started_at
        datetime completed_at
        varchar run_status
    }
    SETTLEMENT_FILE {
        uuid settlement_file_id PK
        uuid reconciliation_run_id FK
        uuid biller_id FK
        varchar file_name
        varchar file_checksum
        datetime coverage_start
        datetime coverage_end
        boolean complete_coverage
        datetime received_at
        varchar processing_status
    }
    SETTLEMENT_RECORD {
        uuid settlement_record_id PK
        uuid settlement_file_id FK
        uuid matched_payment_id FK "nullable"
        int line_number
        varchar external_payment_reference
        decimal settlement_amount
        varchar biller_result
    }
    RECONCILIATION_DISCREPANCY {
        uuid discrepancy_id PK
        uuid reconciliation_run_id FK
        uuid settlement_record_id FK "nullable"
        uuid payment_id FK "nullable"
        uuid reviewed_by_user_id FK "nullable"
        varchar discrepancy_type
        text discrepancy_details
        varchar review_status
        datetime created_at
        datetime reviewed_at
    }
    AUDIT_LOG {
        uuid audit_log_id PK
        uuid actor_user_id FK "nullable for system or external actor"
        uuid wallet_transaction_id FK "nullable for admin actions"
        varchar actor_type
        varchar actor_identifier
        varchar action_type
        varchar target_type
        varchar target_id
        varchar reason
        datetime occurred_at
    }
    VERIFICATION_LEVEL ||--o{ USER_ACCOUNT : assigns
    USER_ACCOUNT ||--o| WALLET : owns
    USER_ACCOUNT ||--o{ ACCOUNT_BLOCK : is_subject_of
    USER_ACCOUNT o|--o{ ACCOUNT_BLOCK : creates
    USER_ACCOUNT o|--o{ ACCOUNT_BLOCK : lifts
    WALLET ||--o{ WALLET_HOLD : contains
    PAYMENT ||--o| WALLET_HOLD : reserves
    WALLET ||--o{ TOP_UP : receives
    USER_ACCOUNT ||--o{ TOP_UP : initiates
    WALLET_HOLD o|--|{ WALLET_TRANSACTION : reserve_plus_optional_terminal_posting
    WALLET_TRANSACTION ||--|{ LEDGER_ENTRY : posts
    WALLET o|--o{ LEDGER_ENTRY : wallet_bucket_postings
    PAYLINK_REVENUE_ACCOUNT o|--o{ LEDGER_ENTRY : income_postings
    PAYMENT o|--o{ WALLET_TRANSACTION : financial_effects
    TOP_UP o|--o| WALLET_TRANSACTION : successful_credit_only
    COMMISSION o|--o| WALLET_TRANSACTION : commission_credit_only
    REFUND_REQUEST o|--o| WALLET_TRANSACTION : approved_credit_only
    BILLER ||--o{ BILLER_SERVICE : offers
    SERVICE ||--o{ BILLER_SERVICE : classifies
    BILLER_SERVICE ||--o{ SERVICE_INPUT_FIELD : defines
    USER_ACCOUNT ||--o{ BILL_INQUIRY : requests
    BILLER_SERVICE ||--o{ BILL_INQUIRY : answers
    BILL_INQUIRY ||--|{ BILL_INQUIRY_INPUT_VALUE : captures
    SERVICE_INPUT_FIELD o|--o{ BILL_INQUIRY_INPUT_VALUE : describes
    USER_ACCOUNT ||--o{ PAYMENT : customer_submits
    USER_ACCOUNT o|--o{ PAYMENT : agent_assists
    WALLET ||--o{ PAYMENT : funding_wallet
    BILLER_SERVICE ||--o{ PAYMENT : receives
    BILL_INQUIRY o|--o| PAYMENT : optional_inquiry
    FEE_RULE ||--o{ PAYMENT : applied_rule_snapshot
    PROMOTION o|--o{ PAYMENT : applied_promotion
    PAYMENT ||--|{ PAYMENT_INPUT_VALUE : stores_submitted_inputs
    SERVICE_INPUT_FIELD o|--o{ PAYMENT_INPUT_VALUE : describes
    IDEMPOTENCY_RECORD ||--o| PAYMENT : identity_for
    USER_ACCOUNT ||--o{ IDEMPOTENCY_RECORD : submits
    PAYMENT ||--|{ PAYMENT_STATE_HISTORY : state_history
    PAYMENT ||--o{ REQUERY_ATTEMPT : status_requeries
    BILLER ||--o{ BILLER_CALLBACK : sends
    PAYMENT o|--o{ BILLER_CALLBACK : may_receive
    VERIFICATION_LEVEL ||--o{ PAYMENT_LIMIT_CONFIG : configures
    PAYMENT_LIMIT_CONFIG ||--o{ PAYMENT : applied_limit_snapshot
    USER_ACCOUNT o|--o{ PAYMENT_LIMIT_CONFIG : updates
    USER_ACCOUNT o|--o{ PAYMENT_RULE_CONFIG : updates
    USER_ACCOUNT o|--o{ FEE_RULE : updates
    USER_ACCOUNT o|--o{ COMMISSION_RULE : updates
    USER_ACCOUNT o|--o{ PROMOTION : configures
    BILLER_SERVICE ||--o{ FEE_RULE : has_effective_versions
    BILLER ||--o{ PROMOTION : may_run
    PAYMENT ||--o| COMMISSION : may_earn
    COMMISSION_RULE ||--o{ COMMISSION : snapshots_rate
    USER_ACCOUNT ||--o{ COMMISSION : agent_earns
    WALLET ||--o{ COMMISSION : receives_agent_credit
    USER_ACCOUNT ||--o{ NOTIFICATION : receives
    PAYMENT o|--o{ NOTIFICATION : may_trigger
    NOTIFICATION_TEMPLATE o|--o{ NOTIFICATION : formats
    NOTIFICATION ||--o{ NOTIFICATION_ATTEMPT : has_attempts
    PAYMENT ||--o{ REFUND_REQUEST : completed_payment_refund_requests
    USER_ACCOUNT ||--o{ REFUND_REQUEST : customer_requests
    USER_ACCOUNT o|--o{ REFUND_REQUEST : support_reviews
    WALLET o|--o{ REFUND_REQUEST : refund_destination
    BILLER ||--o{ RECONCILIATION_RUN : has_runs
    RECONCILIATION_RUN ||--o{ SETTLEMENT_FILE : processes
    SETTLEMENT_FILE ||--o{ SETTLEMENT_RECORD : contains
    PAYMENT o|--o{ SETTLEMENT_RECORD : may_match
    RECONCILIATION_RUN ||--o{ RECONCILIATION_DISCREPANCY : identifies
    SETTLEMENT_RECORD o|--o{ RECONCILIATION_DISCREPANCY : may_cause
    PAYMENT o|--o{ RECONCILIATION_DISCREPANCY : may_be_flagged
    USER_ACCOUNT o|--o{ RECONCILIATION_DISCREPANCY : reviews
    USER_ACCOUNT o|--o{ AUDIT_LOG : registered_actor
    WALLET_TRANSACTION o|--|{ AUDIT_LOG : required_audit_evidence

    %% Required relational constraints not fully expressible in Mermaid ER notation:
    %% Once Q-15 approves scope, enforce the corresponding unique principal/scope/key constraint on IDEMPOTENCY_RECORD.
    %% After Q-22 confirms the callback contract, enforce UNIQUE (biller_id, external_event_id) when external_event_id is not null.
    %% For contracts without external_event_id, define and enforce a deterministic UNIQUE (biller_id, dedupe_fingerprint) rule.
    %% UNIQUE (payment_id, attempt_number) on REQUERY_ATTEMPT; enforce attempt_number in 1..3.
    %% UNIQUE (notification_id, attempt_number) on NOTIFICATION_ATTEMPT.
    %% Q-40 must decide completed-refund scope, fee treatment, commission reversal and biller recovery;
    %% REFUND_REQUEST fields are structural and do not approve those business terms.
    %% CHECK exactly one of LEDGER_ENTRY.wallet_id and revenue_account_id is non-null.
    %% CHECK PAYMENT.total_amount = PAYMENT.bill_amount + PAYMENT.service_fee.
    %% CHECK WALLET_HOLD.amount = PAYMENT.total_amount for its referenced payment.
    %% CHECK PAYMENT.payment_state is one of the eight values defined in payment-state.mmd.
    %% Enforce legal state transitions in the Payment domain/application transaction, not by a CHECK alone.

```
