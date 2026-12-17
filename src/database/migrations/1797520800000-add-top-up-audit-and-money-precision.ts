import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTopUpAuditAndMoneyPrecision1797520800000
  implements MigrationInterface
{
  name = 'AddTopUpAuditAndMoneyPrecision1797520800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['wallet_hold', 'wallet_transaction', 'ledger_entry']) {
      const [result] = (await queryRunner.query(`
        SELECT COUNT(*)::int AS "invalid_count"
        FROM "${table}"
        WHERE "amount" <> trunc("amount", 2)
           OR abs("amount") >= 10000000000000000
      `)) as [{ invalid_count: number }];
      if (result.invalid_count > 0) {
        throw new Error(
          `Cannot convert ${table}.amount to numeric(18,2): values would lose precision or overflow`,
        );
      }
      await queryRunner.query(`
        ALTER TABLE "${table}"
        ALTER COLUMN "amount" TYPE numeric(18,2)
        USING "amount"::numeric(18,2)
      `);
    }

    await queryRunner.query(`
      ALTER TABLE "wallet_hold"
      ADD CONSTRAINT "CHK_wallet_hold_amount_positive" CHECK ("amount" > 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "wallet_transaction"
      ADD CONSTRAINT "CHK_wallet_transaction_amount_positive" CHECK ("amount" > 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      ADD CONSTRAINT "CHK_ledger_entry_amount_positive" CHECK ("amount" > 0)
    `);

    await queryRunner.query(`
      CREATE TABLE "top_up" (
        "top_up_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "wallet_id" uuid NOT NULL,
        "initiated_by_user_id" uuid NOT NULL,
        "top_up_method" character varying(30) NOT NULL,
        "amount" numeric(18,2) NOT NULL,
        "top_up_status" character varying(20) NOT NULL,
        "external_reference" character varying(255),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "completed_at" TIMESTAMP,
        CONSTRAINT "PK_top_up" PRIMARY KEY ("top_up_id"),
        CONSTRAINT "FK_top_up_wallet" FOREIGN KEY ("wallet_id")
          REFERENCES "wallet"("wallet_id"),
        CONSTRAINT "FK_top_up_initiator" FOREIGN KEY ("initiated_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "CHK_top_up_amount_positive" CHECK ("amount" > 0),
        CONSTRAINT "CHK_top_up_method"
          CHECK ("top_up_method" IN ('CARD_SIMULATED', 'AGENT_CASH')),
        CONSTRAINT "CHK_top_up_status"
          CHECK ("top_up_status" IN ('PENDING', 'SUCCEEDED', 'FAILED'))
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "wallet_transaction"
      ADD CONSTRAINT "FK_wallet_transaction_top_up"
      FOREIGN KEY ("top_up_id") REFERENCES "top_up"("top_up_id")
    `);

    await queryRunner.query(`
      CREATE TABLE "audit_log" (
        "audit_log_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "actor_user_id" uuid,
        "wallet_transaction_id" uuid,
        "actor_type" character varying(30) NOT NULL,
        "actor_identifier" character varying(255) NOT NULL,
        "action_type" character varying(100) NOT NULL,
        "target_type" character varying(50) NOT NULL,
        "target_id" character varying(255) NOT NULL,
        "reason" character varying(500) NOT NULL,
        "occurred_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audit_log" PRIMARY KEY ("audit_log_id"),
        CONSTRAINT "FK_audit_log_actor" FOREIGN KEY ("actor_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_audit_log_wallet_transaction"
          FOREIGN KEY ("wallet_transaction_id")
          REFERENCES "wallet_transaction"("wallet_transaction_id")
      )
    `);

    await queryRunner.query(`
      INSERT INTO "clearing_account" ("account_name", "account_type", "currency_code")
      VALUES
        ('PayLink top-up funding - EGP', 'TOP_UP_FUNDING', 'EGP'),
        ('PayLink biller payable - EGP', 'BILLER_PAYABLE', 'EGP'),
        ('PayLink refund source - EGP', 'REFUND_SOURCE', 'EGP')
      ON CONFLICT DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "paylink_revenue_account" ("account_name", "currency_code")
      SELECT 'PayLink service-fee revenue - EGP', 'EGP'
      WHERE NOT EXISTS (
        SELECT 1 FROM "paylink_revenue_account" WHERE "currency_code" = 'EGP'
      )
      ON CONFLICT DO NOTHING
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [existingRecords] = (await queryRunner.query(`
      SELECT
        EXISTS (SELECT 1 FROM "audit_log") AS "has_audit",
        EXISTS (SELECT 1 FROM "top_up") AS "has_top_ups"
    `)) as [{ has_audit: boolean; has_top_ups: boolean }];
    if (existingRecords.has_audit || existingRecords.has_top_ups) {
      throw new Error(
        'Cannot remove top-up and audit tables while they contain financial records',
      );
    }

    await queryRunner.query('DROP TABLE "audit_log"');
    await queryRunner.query(`
      ALTER TABLE "wallet_transaction"
      DROP CONSTRAINT "FK_wallet_transaction_top_up"
    `);
    await queryRunner.query('DROP TABLE "top_up"');
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      DROP CONSTRAINT "CHK_ledger_entry_amount_positive"
    `);
    await queryRunner.query(`
      ALTER TABLE "wallet_transaction"
      DROP CONSTRAINT "CHK_wallet_transaction_amount_positive"
    `);
    await queryRunner.query(`
      ALTER TABLE "wallet_hold"
      DROP CONSTRAINT "CHK_wallet_hold_amount_positive"
    `);
    for (const table of ['ledger_entry', 'wallet_transaction', 'wallet_hold']) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
        ALTER COLUMN "amount" TYPE numeric
        USING "amount"::numeric
      `);
    }
  }
}
