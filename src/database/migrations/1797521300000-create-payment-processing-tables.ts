import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Payment Processing tables (ADR-003: owned by Payment Processing, except
 * ACCOUNT_BLOCK which the fraud chain writes through its own data port).
 *
 * Deviations from docs/design/database-erd.md, recorded in docs/payment-processing.md:
 *  - payment.customer_inputs (jsonb) replaces the PAYMENT_INPUT_VALUE table.
 *  - IDEMPOTENCY_RECORD has no stored_result column: a repeated request returns the
 *    payment's current state, which is always at least as fresh as a stored copy.
 *  - Limit and rule values come from configuration (environment), not from
 *    PAYMENT_LIMIT_CONFIG / PAYMENT_RULE_CONFIG tables.
 */
export class CreatePaymentProcessingTables1797521300000 implements MigrationInterface {
  name = 'CreatePaymentProcessingTables1797521300000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "idempotency_record" (
        "idempotency_record_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "principal_user_id" uuid NOT NULL,
        "operation_scope" character varying(50) NOT NULL,
        "idempotency_key" character varying(255) NOT NULL,
        "request_fingerprint" character varying(128) NOT NULL,
        "record_status" character varying(20) NOT NULL DEFAULT 'BOUND',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "bound_at" TIMESTAMP,
        CONSTRAINT "PK_idempotency_record" PRIMARY KEY ("idempotency_record_id"),
        CONSTRAINT "UQ_idempotency_principal_scope_key"
          UNIQUE ("principal_user_id", "operation_scope", "idempotency_key"),
        CONSTRAINT "FK_idempotency_principal"
          FOREIGN KEY ("principal_user_id") REFERENCES "user_account"("user_id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "payment"
        ADD COLUMN "idempotency_record_id" uuid,
        ADD COLUMN "customer_inputs" jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD CONSTRAINT "UQ_payment_idempotency_record" UNIQUE ("idempotency_record_id"),
        ADD CONSTRAINT "FK_payment_idempotency_record"
          FOREIGN KEY ("idempotency_record_id")
          REFERENCES "idempotency_record"("idempotency_record_id"),
        ADD CONSTRAINT "CHK_payment_state" CHECK ("payment_state" IN (
          'INITIATED','FUNDS_HELD','SENT_TO_BILLER','COMPLETED',
          'FAILED','UNKNOWN','REJECTED','REFUNDED'))
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_payment_customer_created"
      ON "payment" ("customer_user_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE TABLE "payment_state_history" (
        "state_history_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_id" uuid NOT NULL,
        "previous_state" character varying(30),
        "new_state" character varying(30) NOT NULL,
        "triggering_event" character varying(60) NOT NULL,
        "event_source" character varying(60) NOT NULL,
        "changed_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_payment_state_history" PRIMARY KEY ("state_history_id"),
        CONSTRAINT "FK_state_history_payment" FOREIGN KEY ("payment_id")
          REFERENCES "payment"("payment_id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_state_history_payment" ON "payment_state_history" ("payment_id", "changed_at")
    `);
    await queryRunner.query(`
      CREATE TABLE "requery_attempt" (
        "requery_attempt_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_id" uuid NOT NULL,
        "attempt_number" integer NOT NULL,
        "scheduled_for" TIMESTAMP NOT NULL,
        "attempted_at" TIMESTAMP,
        "result_status" character varying(30),
        "response_code" character varying(60),
        CONSTRAINT "PK_requery_attempt" PRIMARY KEY ("requery_attempt_id"),
        CONSTRAINT "UQ_requery_payment_attempt" UNIQUE ("payment_id", "attempt_number"),
        CONSTRAINT "CHK_requery_attempt_number" CHECK ("attempt_number" BETWEEN 1 AND 3),
        CONSTRAINT "FK_requery_payment" FOREIGN KEY ("payment_id")
          REFERENCES "payment"("payment_id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_requery_due" ON "requery_attempt" ("scheduled_for")
      WHERE "attempted_at" IS NULL
    `);
    await queryRunner.query(`
      CREATE TABLE "biller_callback" (
        "callback_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_id" uuid,
        "payment_id" uuid,
        "external_payment_reference" character varying(255),
        "external_event_id" character varying(255),
        "dedupe_fingerprint" character varying(128) NOT NULL,
        "event_type" character varying(30) NOT NULL,
        "payload_hash" character varying(128) NOT NULL,
        "payload_snapshot" text NOT NULL,
        "received_at" TIMESTAMP NOT NULL DEFAULT now(),
        "processed_at" TIMESTAMP,
        "processing_result" character varying(40),
        CONSTRAINT "PK_biller_callback" PRIMARY KEY ("callback_id"),
        CONSTRAINT "UQ_biller_callback_dedupe" UNIQUE ("dedupe_fingerprint"),
        CONSTRAINT "FK_callback_biller" FOREIGN KEY ("biller_id")
          REFERENCES "biller"("biller_id"),
        CONSTRAINT "FK_callback_payment" FOREIGN KEY ("payment_id")
          REFERENCES "payment"("payment_id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "account_block" (
        "account_block_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_id" uuid NOT NULL,
        "created_by_user_id" uuid,
        "lifted_by_user_id" uuid,
        "block_source" character varying(30) NOT NULL,
        "reason" character varying(500) NOT NULL,
        "blocked_at" TIMESTAMP NOT NULL DEFAULT now(),
        "blocked_until" TIMESTAMP,
        "lifted_at" TIMESTAMP,
        CONSTRAINT "PK_account_block" PRIMARY KEY ("account_block_id"),
        CONSTRAINT "CHK_account_block_source" CHECK ("block_source" IN ('VELOCITY_RULE', 'SUPPORT')),
        CONSTRAINT "FK_account_block_account" FOREIGN KEY ("account_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_account_block_created_by" FOREIGN KEY ("created_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_account_block_lifted_by" FOREIGN KEY ("lifted_by_user_id")
          REFERENCES "user_account"("user_id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_account_block_active" ON "account_block" ("account_id")
      WHERE "lifted_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "account_block"`);
    await queryRunner.query(`DROP TABLE "biller_callback"`);
    await queryRunner.query(`DROP TABLE "requery_attempt"`);
    await queryRunner.query(`DROP TABLE "payment_state_history"`);
    await queryRunner.query(`DROP INDEX "IDX_payment_customer_created"`);
    await queryRunner.query(`
      ALTER TABLE "payment"
        DROP CONSTRAINT "CHK_payment_state",
        DROP CONSTRAINT "FK_payment_idempotency_record",
        DROP CONSTRAINT "UQ_payment_idempotency_record",
        DROP COLUMN "customer_inputs",
        DROP COLUMN "idempotency_record_id"
    `);
    await queryRunner.query(`DROP TABLE "idempotency_record"`);
  }
}
