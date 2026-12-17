import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWalletDatabaseFoundation1734451100000
  implements MigrationInterface
{
  name = 'CreateWalletDatabaseFoundation1734451100000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "verification_level" (
        "verification_level_id" SERIAL NOT NULL,
        "level_name" character varying(20) NOT NULL,
        CONSTRAINT "PK_verification_level" PRIMARY KEY ("verification_level_id"),
        CONSTRAINT "UQ_verification_level_name" UNIQUE ("level_name"),
        CONSTRAINT "CHK_verification_level_name"
          CHECK ("level_name" IN ('BASIC', 'VERIFIED'))
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "user_account" (
        "user_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "verification_level_id" integer NOT NULL,
        "role" character varying(20) NOT NULL,
        "full_name" character varying(255) NOT NULL,
        "email" character varying(320) NOT NULL,
        "phone" character varying(32) NOT NULL,
        "password_hash" character varying(255) NOT NULL,
        "account_status" character varying(20) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_account" PRIMARY KEY ("user_id"),
        CONSTRAINT "UQ_user_account_email" UNIQUE ("email"),
        CONSTRAINT "UQ_user_account_phone" UNIQUE ("phone"),
        CONSTRAINT "FK_user_account_verification_level"
          FOREIGN KEY ("verification_level_id")
          REFERENCES "verification_level"("verification_level_id"),
        CONSTRAINT "CHK_user_account_role"
          CHECK ("role" IN ('CUSTOMER', 'AGENT'))
      )
    `);
    await queryRunner.query(`
      INSERT INTO "verification_level" ("level_name")
      VALUES ('BASIC'), ('VERIFIED')
    `);
    await queryRunner.query(`
      CREATE TABLE "paylink_revenue_account" (
        "revenue_account_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_name" character varying(100) NOT NULL,
        "currency_code" character varying(3) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_paylink_revenue_account" PRIMARY KEY ("revenue_account_id"),
        CONSTRAINT "UQ_paylink_revenue_account_name" UNIQUE ("account_name")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "wallet" (
        "wallet_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "owner_user_id" uuid NOT NULL,
        "currency_code" character varying(3) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_wallet" PRIMARY KEY ("wallet_id"),
        CONSTRAINT "UQ_wallet_owner_user_id" UNIQUE ("owner_user_id"),
        CONSTRAINT "FK_wallet_owner_user"
          FOREIGN KEY ("owner_user_id") REFERENCES "user_account"("user_id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "payment" (
        "payment_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "customer_user_id" uuid NOT NULL,
        "agent_user_id" uuid,
        "funding_wallet_id" uuid NOT NULL,
        "payment_reference" character varying(255) NOT NULL,
        "external_payment_reference" character varying(255),
        "bill_amount" numeric(18,2) NOT NULL,
        "service_fee" numeric(18,2) NOT NULL,
        "total_amount" numeric(18,2) NOT NULL,
        "payment_state" character varying(30) NOT NULL,
        "rejection_reason" character varying(255),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "completed_at" TIMESTAMP,
        CONSTRAINT "PK_payment" PRIMARY KEY ("payment_id"),
        CONSTRAINT "UQ_payment_reference" UNIQUE ("payment_reference"),
        CONSTRAINT "FK_payment_customer" FOREIGN KEY ("customer_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_payment_agent" FOREIGN KEY ("agent_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_payment_funding_wallet" FOREIGN KEY ("funding_wallet_id")
          REFERENCES "wallet"("wallet_id"),
        CONSTRAINT "CHK_payment_amounts"
          CHECK ("bill_amount" > 0 AND "service_fee" >= 0 AND "total_amount" > 0),
        CONSTRAINT "CHK_payment_total"
          CHECK ("total_amount" = "bill_amount" + "service_fee")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "wallet_hold" (
        "hold_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_id" uuid NOT NULL,
        "wallet_id" uuid NOT NULL,
        "amount" numeric(18,2) NOT NULL,
        "hold_status" character varying(20) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "finalized_at" TIMESTAMP,
        "released_at" TIMESTAMP,
        CONSTRAINT "PK_wallet_hold" PRIMARY KEY ("hold_id"),
        CONSTRAINT "UQ_wallet_hold_payment_id" UNIQUE ("payment_id"),
        CONSTRAINT "FK_wallet_hold_payment" FOREIGN KEY ("payment_id")
          REFERENCES "payment"("payment_id"),
        CONSTRAINT "FK_wallet_hold_wallet" FOREIGN KEY ("wallet_id")
          REFERENCES "wallet"("wallet_id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "refund_request" (
        "refund_request_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_id" uuid NOT NULL,
        "customer_user_id" uuid NOT NULL,
        "reviewed_by_user_id" uuid,
        "credit_wallet_id" uuid,
        "requested_amount" numeric(18,2) NOT NULL,
        "approved_amount" numeric(18,2) NOT NULL DEFAULT 0,
        "reason" character varying(500) NOT NULL,
        "request_status" character varying(30) NOT NULL,
        "requested_at" TIMESTAMP NOT NULL DEFAULT now(),
        "reviewed_at" TIMESTAMP,
        "credited_at" TIMESTAMP,
        CONSTRAINT "PK_refund_request" PRIMARY KEY ("refund_request_id"),
        CONSTRAINT "FK_refund_request_payment" FOREIGN KEY ("payment_id")
          REFERENCES "payment"("payment_id"),
        CONSTRAINT "FK_refund_request_customer" FOREIGN KEY ("customer_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_refund_request_reviewer" FOREIGN KEY ("reviewed_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_refund_request_credit_wallet" FOREIGN KEY ("credit_wallet_id")
          REFERENCES "wallet"("wallet_id"),
        CONSTRAINT "CHK_refund_requested_amount_positive"
          CHECK ("requested_amount" > 0)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "wallet_transaction" (
        "wallet_transaction_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_id" uuid,
        "hold_id" uuid,
        "top_up_id" uuid,
        "commission_id" uuid,
        "refund_request_id" uuid,
        "operation_type" character varying(50) NOT NULL,
        "amount" numeric(18,2) NOT NULL,
        "operation_key" character varying(255) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_wallet_transaction" PRIMARY KEY ("wallet_transaction_id"),
        CONSTRAINT "UQ_wallet_transaction_top_up" UNIQUE ("top_up_id"),
        CONSTRAINT "UQ_wallet_transaction_commission" UNIQUE ("commission_id"),
        CONSTRAINT "UQ_wallet_transaction_refund" UNIQUE ("refund_request_id"),
        CONSTRAINT "FK_wallet_transaction_payment" FOREIGN KEY ("payment_id")
          REFERENCES "payment"("payment_id"),
        CONSTRAINT "FK_wallet_transaction_hold" FOREIGN KEY ("hold_id")
          REFERENCES "wallet_hold"("hold_id"),
        CONSTRAINT "FK_wallet_transaction_refund" FOREIGN KEY ("refund_request_id")
          REFERENCES "refund_request"("refund_request_id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "ledger_entry" (
        "ledger_entry_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "wallet_transaction_id" uuid NOT NULL,
        "wallet_id" uuid,
        "revenue_account_id" uuid,
        "balance_bucket" character varying(20) NOT NULL,
        "direction" character varying(10) NOT NULL,
        "amount" numeric(18,2) NOT NULL,
        "currency_code" character varying(3) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "description" character varying(255) NOT NULL,
        CONSTRAINT "PK_ledger_entry" PRIMARY KEY ("ledger_entry_id"),
        CONSTRAINT "FK_ledger_entry_transaction"
          FOREIGN KEY ("wallet_transaction_id")
          REFERENCES "wallet_transaction"("wallet_transaction_id"),
        CONSTRAINT "FK_ledger_entry_wallet"
          FOREIGN KEY ("wallet_id") REFERENCES "wallet"("wallet_id"),
        CONSTRAINT "FK_ledger_entry_revenue_account"
          FOREIGN KEY ("revenue_account_id")
          REFERENCES "paylink_revenue_account"("revenue_account_id"),
        CONSTRAINT "CHK_ledger_entry_single_owner"
          CHECK (
            ("wallet_id" IS NOT NULL AND "revenue_account_id" IS NULL)
            OR ("wallet_id" IS NULL AND "revenue_account_id" IS NOT NULL)
          ),
        CONSTRAINT "CHK_ledger_entry_direction"
          CHECK ("direction" IN ('DEBIT', 'CREDIT')),
        CONSTRAINT "CHK_ledger_entry_balance_bucket"
          CHECK ("balance_bucket" IN ('AVAILABLE', 'HELD'))
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "ledger_entry"');
    await queryRunner.query('DROP TABLE "wallet_transaction"');
    await queryRunner.query('DROP TABLE "refund_request"');
    await queryRunner.query('DROP TABLE "wallet_hold"');
    await queryRunner.query('DROP TABLE "payment"');
    await queryRunner.query('DROP TABLE "wallet"');
    await queryRunner.query('DROP TABLE "paylink_revenue_account"');
    await queryRunner.query('DROP TABLE "user_account"');
    await queryRunner.query('DROP TABLE "verification_level"');
  }
}
