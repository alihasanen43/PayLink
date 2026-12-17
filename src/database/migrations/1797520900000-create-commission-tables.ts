import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCommissionTables1797520900000
  implements MigrationInterface
{
  name = 'CreateCommissionTables1797520900000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "commission_rule" (
        "commission_rule_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "commission_rate" numeric(7,4) NOT NULL,
        "effective_from" TIMESTAMP NOT NULL,
        "effective_to" TIMESTAMP,
        "is_active" boolean NOT NULL DEFAULT true,
        "updated_by_user_id" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_commission_rule" PRIMARY KEY ("commission_rule_id"),
        CONSTRAINT "FK_commission_rule_updated_by"
          FOREIGN KEY ("updated_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "CHK_commission_rule_rate_range"
          CHECK ("commission_rate" >= 0 AND "commission_rate" <= 100),
        CONSTRAINT "CHK_commission_rule_effective_range"
          CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_commission_rule_active_effective"
      ON "commission_rule" ("effective_from" DESC)
      WHERE "is_active" = true
    `);

    await queryRunner.query(`
      CREATE TABLE "commission" (
        "commission_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "payment_id" uuid NOT NULL,
        "commission_rule_id" uuid NOT NULL,
        "agent_user_id" uuid NOT NULL,
        "agent_wallet_id" uuid NOT NULL,
        "service_fee_amount" numeric(18,2) NOT NULL,
        "commission_rate" numeric(7,4) NOT NULL,
        "commission_amount" numeric(18,2) NOT NULL,
        "commission_status" character varying(20) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "credited_at" TIMESTAMP NOT NULL,
        CONSTRAINT "PK_commission" PRIMARY KEY ("commission_id"),
        CONSTRAINT "UQ_commission_payment_id" UNIQUE ("payment_id"),
        CONSTRAINT "FK_commission_payment"
          FOREIGN KEY ("payment_id") REFERENCES "payment"("payment_id"),
        CONSTRAINT "FK_commission_rule"
          FOREIGN KEY ("commission_rule_id")
          REFERENCES "commission_rule"("commission_rule_id"),
        CONSTRAINT "FK_commission_agent"
          FOREIGN KEY ("agent_user_id") REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_commission_agent_wallet"
          FOREIGN KEY ("agent_wallet_id") REFERENCES "wallet"("wallet_id"),
        CONSTRAINT "CHK_commission_service_fee_nonnegative"
          CHECK ("service_fee_amount" >= 0),
        CONSTRAINT "CHK_commission_rate_range"
          CHECK ("commission_rate" >= 0 AND "commission_rate" <= 100),
        CONSTRAINT "CHK_commission_amount_positive"
          CHECK (
            "commission_amount" > 0
            AND "commission_amount" <= "service_fee_amount"
          ),
        CONSTRAINT "CHK_commission_status"
          CHECK ("commission_status" IN ('CREDITED'))
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "wallet_transaction"
      ADD CONSTRAINT "FK_wallet_transaction_commission"
      FOREIGN KEY ("commission_id") REFERENCES "commission"("commission_id")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [records] = (await queryRunner.query(`
      SELECT
        EXISTS (SELECT 1 FROM "commission") AS "has_commissions",
        EXISTS (
          SELECT 1 FROM "wallet_transaction"
          WHERE "commission_id" IS NOT NULL
        ) AS "has_commission_transactions"
    `)) as [
      { has_commissions: boolean; has_commission_transactions: boolean },
    ];
    if (records.has_commissions || records.has_commission_transactions) {
      throw new Error(
        'Cannot remove commission tables while commission records exist',
      );
    }

    await queryRunner.query(`
      ALTER TABLE "wallet_transaction"
      DROP CONSTRAINT "FK_wallet_transaction_commission"
    `);
    await queryRunner.query('DROP TABLE "commission"');
    await queryRunner.query('DROP INDEX "IDX_commission_rule_active_effective"');
    await queryRunner.query('DROP TABLE "commission_rule"');
  }
}
