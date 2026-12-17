import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWalletIdempotencyAndClearingAccounts1734451200000
  implements MigrationInterface
{
  name = 'AddWalletIdempotencyAndClearingAccounts1734451200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "clearing_account" (
        "clearing_account_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "account_name" character varying(100) NOT NULL,
        "account_type" character varying(30) NOT NULL,
        "currency_code" character varying(3) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_clearing_account" PRIMARY KEY ("clearing_account_id"),
        CONSTRAINT "UQ_clearing_account_name" UNIQUE ("account_name"),
        CONSTRAINT "UQ_clearing_account_type_currency" UNIQUE ("account_type", "currency_code"),
        CONSTRAINT "CHK_clearing_account_type"
          CHECK ("account_type" IN ('TOP_UP_FUNDING', 'BILLER_PAYABLE', 'REFUND_SOURCE'))
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      ADD COLUMN "clearing_account_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      ADD CONSTRAINT "FK_ledger_entry_clearing_account"
      FOREIGN KEY ("clearing_account_id")
      REFERENCES "clearing_account"("clearing_account_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      DROP CONSTRAINT IF EXISTS "CHK_ledger_entry_single_owner"
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      ADD CONSTRAINT "CHK_ledger_entry_exactly_one_owner"
      CHECK (
        (("wallet_id" IS NOT NULL)::int
        + ("revenue_account_id" IS NOT NULL)::int
        + ("clearing_account_id" IS NOT NULL)::int) = 1
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_wallet_transaction_operation_key"
      ON "wallet_transaction" ("operation_key")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [existingClearingEntries] = (await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1 FROM "ledger_entry"
        WHERE "clearing_account_id" IS NOT NULL
      ) AS "has_entries"
    `)) as [{ has_entries: boolean }];
    if (existingClearingEntries.has_entries) {
      throw new Error(
        'Cannot remove clearing accounts while ledger entries reference them',
      );
    }

    await queryRunner.query(
      'DROP INDEX "UQ_wallet_transaction_operation_key"',
    );
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      DROP CONSTRAINT "CHK_ledger_entry_exactly_one_owner"
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      ADD CONSTRAINT "CHK_ledger_entry_single_owner"
      CHECK (
        ("wallet_id" IS NOT NULL AND "revenue_account_id" IS NULL)
        OR ("wallet_id" IS NULL AND "revenue_account_id" IS NOT NULL)
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      DROP CONSTRAINT "FK_ledger_entry_clearing_account"
    `);
    await queryRunner.query(`
      ALTER TABLE "ledger_entry"
      DROP COLUMN "clearing_account_id"
    `);
    await queryRunner.query('DROP TABLE "clearing_account"');
  }
}
