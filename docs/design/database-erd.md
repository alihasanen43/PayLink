# Database ER Diagram

> Source: Mermaid. GitHub renders the diagram below. Drafted by Youssef; pending team review.

```mermaid
erDiagram
    %% ACCOUNTS AND VERIFICATION
    USER_ACCOUNT {
        int user_id PK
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
        int account_block_id PK
        int account_id FK
        int blocked_by_user_id FK
        varchar block_source
        varchar reason
        datetime blocked_at
        datetime blocked_until
        datetime unblocked_at
    }

    %% WALLET AND LEDGER
    WALLET {
        int wallet_id PK
        int owner_user_id FK
        varchar currency_code
        datetime created_at
    }

    WALLET_HOLD {
        int hold_id PK
        int payment_id FK
        int wallet_id FK
        decimal amount
        varchar hold_status
        datetime created_at
        datetime released_at
    }

    PAYLINK_REVENUE_ACCOUNT {
        int revenue_account_id PK
        varchar account_name UK
        varchar currency_code
    }

    WALLET_TRANSACTION {
        int wallet_transaction_id PK
        int wallet_id FK
        int revenue_account_id FK
        int payment_id FK
        int hold_id FK
        int top_up_id FK
        int commission_id FK
        int refund_request_id FK
        varchar operation_type
        decimal amount
        varchar operation_key UK
        datetime created_at
    }

    LEDGER_ENTRY {
        int ledger_entry_id PK
        int wallet_transaction_id FK
        varchar balance_bucket
        varchar direction
        decimal amount
        datetime created_at
        varchar description
    }

    TOP_UP {
        int top_up_id PK
        int wallet_id FK
        int initiated_by_user_id FK
        varchar top_up_method
        decimal amount
        varchar top_up_status
        varchar external_reference
        datetime created_at
    }

    %% BILLER CATALOG AND INQUIRIES
    BILLER {
        int biller_id PK
        varchar biller_name UK
        varchar protocol
        varchar message_format
        varchar integration_version
        varchar biller_status
    }

    SERVICE {
        int service_id PK
        varchar service_name
        varchar service_type UK
        varchar service_status
    }

    BILLER_SERVICE {
        int biller_service_id PK
        int biller_id FK
        int service_id FK
        varchar external_service_code
        boolean supports_inquiry
        decimal minimum_amount
        decimal maximum_amount
        varchar service_status
    }

    SERVICE_INPUT_FIELD {
        int input_field_id PK
        int biller_service_id FK
        varchar field_key
        varchar field_label
        varchar data_type
        boolean is_required
        varchar validation_rule
        int display_order
    }

    BILL_INQUIRY {
        int inquiry_id PK
        int customer_user_id FK
        int biller_service_id FK
        varchar inquiry_reference UK
        text customer_input_data
        decimal bill_amount
        varchar inquiry_status
        varchar biller_response_code
        datetime queried_at
    }

    %% PAYMENT PROCESSING
    PAYMENT {
        int payment_id PK
        int customer_user_id FK
        int agent_user_id FK
        int wallet_id FK
        int biller_service_id FK
        int inquiry_id FK
        varchar payment_reference UK
        varchar external_payment_reference
        decimal bill_amount
        decimal service_fee
        decimal total_amount
        varchar payment_state
        datetime created_at
        datetime updated_at
        datetime completed_at
    }

    PAYMENT_STATE_HISTORY {
        int state_history_id PK
        int payment_id FK
        varchar previous_state
        varchar new_state
        varchar triggering_event
        varchar event_source
        datetime changed_at
    }

    IDEMPOTENCY_RECORD {
        int idempotency_record_id PK
        int user_id FK
        int payment_id FK
        varchar idempotency_key
        varchar request_fingerprint
        text stored_response
        datetime created_at
    }

    PAYMENT_RETRY_ATTEMPT {
        int retry_attempt_id PK
        int payment_id FK
        int attempt_number
        datetime scheduled_for
        datetime attempted_at
        varchar result_status
        varchar response_code
    }

    BILLER_CALLBACK {
        int callback_id PK
        int biller_id FK
        int payment_id FK
        varchar external_event_id
        varchar event_type
        varchar payload_hash
        datetime received_at
        datetime processed_at
        varchar processing_result
    }

    %% FEES, PROMOTIONS, LIMITS AND COMMISSIONS
    PAYMENT_LIMIT_CONFIG {
        int limit_config_id PK
        int verification_level_id FK
        decimal daily_limit
        decimal minimum_payment
        decimal maximum_payment
        datetime effective_from
        datetime effective_to
        int updated_by_user_id FK
    }

    PAYMENT_RULE_CONFIG {
        int payment_rule_config_id PK
        decimal minimum_payment
        decimal maximum_payment
        int velocity_payment_threshold
        int velocity_window_seconds
        int block_duration_minutes
        datetime effective_from
        datetime effective_to
        int updated_by_user_id FK
    }

    FEE_RULE {
        int fee_rule_id PK
        int biller_service_id FK
        varchar calculation_type
        decimal fixed_fee
        decimal percentage_rate
        decimal minimum_fee
        decimal tier_threshold
        decimal fee_at_or_below_threshold
        decimal fee_above_threshold
        datetime effective_from
        datetime effective_to
        boolean is_active
        int updated_by_user_id FK
    }

    PROMOTION {
        int promotion_id PK
        int biller_id FK
        varchar promotion_name
        datetime starts_at
        datetime ends_at
        boolean is_active
        int configured_by_user_id FK
    }

    COMMISSION {
        int commission_id PK
        int payment_id FK
        int agent_user_id FK
        int agent_wallet_id FK
        decimal service_fee_amount
        decimal commission_rate
        decimal commission_amount
        varchar commission_status
        datetime credited_at
    }

    %% NOTIFICATIONS AND AUDIT
    NOTIFICATION_TEMPLATE {
        int template_id PK
        varchar template_key UK
        varchar channel
        text template_content
        boolean is_active
    }

    NOTIFICATION {
        int notification_id PK
        int recipient_user_id FK
        int payment_id FK
        int template_id FK
        varchar channel
        text content_snapshot
        varchar delivery_status
        datetime created_at
        datetime completed_at
    }

    NOTIFICATION_ATTEMPT {
        int notification_attempt_id PK
        int notification_id FK
        int attempt_number
        datetime attempted_at
        varchar delivery_result
        varchar provider_response
    }

    AUDIT_LOG {
        int audit_log_id PK
        int actor_user_id FK
        int wallet_transaction_id FK
        varchar action_type
        varchar target_type
        varchar target_id
        varchar reason
        datetime occurred_at
    }

    %% REFUND REQUESTS FOR COMPLETED PAYMENTS
    REFUND_REQUEST {
        int refund_request_id PK
        int payment_id FK
        int customer_user_id FK
        int reviewed_by_user_id FK
        decimal requested_amount
        varchar reason
        varchar request_status
        datetime requested_at
        datetime reviewed_at
    }

    %% SETTLEMENT AND RECONCILIATION
    RECONCILIATION_RUN {
        int reconciliation_run_id PK
        int biller_id FK
        date reconciliation_date
        datetime started_at
        datetime completed_at
        varchar run_status
    }

    SETTLEMENT_FILE {
        int settlement_file_id PK
        int reconciliation_run_id FK
        varchar file_name
        varchar file_checksum
        datetime received_at
        varchar processing_status
    }

    SETTLEMENT_RECORD {
        int settlement_record_id PK
        int settlement_file_id FK
        int matched_payment_id FK
        varchar external_payment_reference
        decimal settlement_amount
        varchar biller_result
    }

    RECONCILIATION_DISCREPANCY {
        int discrepancy_id PK
        int reconciliation_run_id FK
        int settlement_record_id FK
        int payment_id FK
        int reviewed_by_user_id FK
        varchar discrepancy_type
        text discrepancy_details
        varchar review_status
        datetime reviewed_at
    }

    %% RELATIONSHIPS
    VERIFICATION_LEVEL o|--o{ USER_ACCOUNT : assigns
    USER_ACCOUNT ||--o| WALLET : owns
    USER_ACCOUNT ||--o{ ACCOUNT_BLOCK : is_subject_of
    USER_ACCOUNT o|--o{ ACCOUNT_BLOCK : initiates

    WALLET ||--o{ WALLET_HOLD : contains
    PAYMENT ||--o| WALLET_HOLD : reserves
    WALLET o|--o{ WALLET_TRANSACTION : records
    PAYLINK_REVENUE_ACCOUNT o|--o{ WALLET_TRANSACTION : receives
    WALLET_HOLD o|--o{ WALLET_TRANSACTION : relates_to
    PAYMENT o|--o{ WALLET_TRANSACTION : generates
    TOP_UP o|--o{ WALLET_TRANSACTION : generates
    COMMISSION o|--o{ WALLET_TRANSACTION : credits
    REFUND_REQUEST o|--o{ WALLET_TRANSACTION : may_generate
    WALLET_TRANSACTION ||--|{ LEDGER_ENTRY : posts

    WALLET ||--o{ TOP_UP : receives
    USER_ACCOUNT ||--o{ TOP_UP : initiates

    BILLER ||--o{ BILLER_SERVICE : offers
    SERVICE ||--o{ BILLER_SERVICE : is_offered_as
    BILLER_SERVICE ||--o{ SERVICE_INPUT_FIELD : requires
    USER_ACCOUNT ||--o{ BILL_INQUIRY : requests
    BILLER_SERVICE ||--o{ BILL_INQUIRY : answers

    USER_ACCOUNT ||--o{ PAYMENT : customer_submits
    USER_ACCOUNT o|--o{ PAYMENT : agent_assists
    WALLET ||--o{ PAYMENT : funds
    BILLER_SERVICE ||--o{ PAYMENT : receives
    BILL_INQUIRY o|--o| PAYMENT : may_be_used_for
    PAYMENT ||--o{ PAYMENT_STATE_HISTORY : records
    PAYMENT ||--o{ PAYMENT_RETRY_ATTEMPT : schedules
    USER_ACCOUNT ||--o{ IDEMPOTENCY_RECORD : owns
    PAYMENT ||--o| IDEMPOTENCY_RECORD : is_result_for
    BILLER ||--o{ BILLER_CALLBACK : sends
    PAYMENT ||--o{ BILLER_CALLBACK : receives

    VERIFICATION_LEVEL ||--o{ PAYMENT_LIMIT_CONFIG : configures
    USER_ACCOUNT o|--o{ PAYMENT_RULE_CONFIG : updates
    USER_ACCOUNT o|--o{ PAYMENT_LIMIT_CONFIG : updates
    USER_ACCOUNT o|--o{ FEE_RULE : updates
    USER_ACCOUNT o|--o{ PROMOTION : configures
    BILLER_SERVICE ||--o{ FEE_RULE : uses
    BILLER ||--o{ PROMOTION : may_run
    PAYMENT ||--o| COMMISSION : may_earn
    USER_ACCOUNT ||--o{ COMMISSION : agent_earns
    WALLET ||--o{ COMMISSION : receives_credit

    USER_ACCOUNT ||--o{ NOTIFICATION : receives
    PAYMENT o|--o{ NOTIFICATION : may_trigger
    NOTIFICATION_TEMPLATE o|--o{ NOTIFICATION : formats
    NOTIFICATION ||--o{ NOTIFICATION_ATTEMPT : has_attempts
    USER_ACCOUNT o|--o{ AUDIT_LOG : performs
    WALLET_TRANSACTION o|--o{ AUDIT_LOG : is_audited_by

    PAYMENT ||--o{ REFUND_REQUEST : may_be_subject_of
    USER_ACCOUNT ||--o{ REFUND_REQUEST : customer_requests
    USER_ACCOUNT o|--o{ REFUND_REQUEST : support_reviews

    BILLER ||--o{ RECONCILIATION_RUN : has_runs
    RECONCILIATION_RUN ||--o{ SETTLEMENT_FILE : processes
    SETTLEMENT_FILE ||--o{ SETTLEMENT_RECORD : contains
    PAYMENT o|--o{ SETTLEMENT_RECORD : may_match
    RECONCILIATION_RUN ||--o{ RECONCILIATION_DISCREPANCY : identifies
    SETTLEMENT_RECORD o|--o{ RECONCILIATION_DISCREPANCY : may_cause
    PAYMENT o|--o{ RECONCILIATION_DISCREPANCY : may_be_flagged
    USER_ACCOUNT o|--o{ RECONCILIATION_DISCREPANCY : reviews

```
