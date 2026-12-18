# ADR-003: Who Owns Which Data?

- **Status:** Proposed — pending team review
- **Date:** 2026-12-18
- **Decision owners:** PayLink development team
- **Related decisions:** ADR-001, ADR-002

## Context

PayLink uses one PostgreSQL database. Different modules need to work with the same overall data, but that doesn't mean every module should be able to change every table.

We need to agree which module is responsible for each part of the data. This is **logical ownership**: it does not mean every module has its own database. we may use postgreSQL schemas to group tables by module inside the same database, but the exact schema setup still needs team agreement.

## Options we considered

| Option | What it means | Main trade-off |
|---|---|---|
| **Shared access** | Any module can read and change any table. | Easy at first, but business rules can be bypassed and ownership becomes unclear. |
| **Separate database per module** | Each module has its own database. | Strong separation, but adds complexity to transactions and communication. (microservice approach) |
| **One database with module ownership** | Keep one database, but assign each module responsibility for its own data. | Keeps setup simple while making ownership clear. Modules use each other's public interfaces. |

## Decision

We choose **one shared PostgreSQL database with data ownership assigned by module**.

Each module is responsible for the data it owns. other modules should use the owner's public service or query interface rather than changing its tables directly.

## Proposed ownership

The table below is based on the current ERD. we will compare it with the final ERD, entities and migrations before treating it as final.

| Module | Data it owns | Responsibility |
|---|---|---|
| Accounts | `USER_ACCOUNT`, `VERIFICATION_LEVEL`, `ACCOUNT_BLOCK` | User accounts, verification and account blocking. |
| Wallet | `WALLET`, `PAYLINK_REVENUE_ACCOUNT`, `WALLET_HOLD`, `WALLET_TRANSACTION`, `LEDGER_ENTRY`, `TOP_UP` | Wallet funds, holds, top-ups and ledger movements. |
| Biller Catalog | `BILLER`, `SERVICE`, `BILLER_SERVICE`, `SERVICE_INPUT_FIELD` | Billers, services, required customer fields and amount limits. |
| Biller Integration | `BILLER_CALLBACK` and integration code | Biller communication and callback receipt/deduplication. It does not own catalogue records or payment states. |
| Payment Processing | `BILL_INQUIRY`, `BILL_INQUIRY_INPUT_VALUE`, `PAYMENT`, `PAYMENT_INPUT_VALUE`, `PAYMENT_STATE_HISTORY`, `IDEMPOTENCY_RECORD`, `REQUERY_ATTEMPT`, `PAYMENT_LIMIT_CONFIG`, `PAYMENT_RULE_CONFIG`, `REFUND_REQUEST` | Inquiries, payments, payment states, idempotency, re-query attempts, limits and refund requests. |
| Fees and Commissions | `FEE_RULE`, `COMMISSION_RULE`, `PROMOTION`, `COMMISSION` | Fee rules, promotions and commission records. |
| Notifications | `NOTIFICATION_TEMPLATE`, `NOTIFICATION`, `NOTIFICATION_ATTEMPT` | Notification content, delivery status and retries. |
| Reconciliation | `RECONCILIATION_RUN`, `SETTLEMENT_FILE`, `SETTLEMENT_RECORD`, `RECONCILIATION_DISCREPANCY` | Settlement files, reconciliation results and discrepancies. |
| Audit | `AUDIT_LOG` | Audit records for financial and administrative actions. |
| Database | TypeORM `DataSource` and migration infrastructure | Database connection and migrations, not business data. |

## Rules we will follow

- A module can use its own repositories to manage its data.
- A module should not directly update another module's tables.
- Cross-module requests should go through the owning module's public service or query interface.
- A foreign key to another module's record does not give permission to change that record.
- Payment Processing owns payment states; Wallet owns holds and ledger movements.
- Biller Catalog owns biller and service records; Biller Integration handles provider communication.
- Reconciliation can flag a discrepancy, but it should not directly change a payment's state.

## Still to confirm

- Confirm the ownership map against the final ERD and actual entities/migrations.
- Decide whether to create separate PostgreSQL schemas for modules or keep the tables in the default schema with ownership enforced in code.
- Review cross-module foreign keys if Notifications or Reconciliation move into separate services later.
