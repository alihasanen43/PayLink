import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedFinancialConfiguration1797521200000
  implements MigrationInterface
{
  name = 'SeedFinancialConfiguration1797521200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "payment_limit_config" (
        "limit_config_id" uuid NOT NULL,
        "verification_level_id" integer NOT NULL,
        "daily_limit" numeric(18,2) NOT NULL,
        "minimum_payment" numeric(18,2) NOT NULL,
        "maximum_payment" numeric(18,2) NOT NULL,
        "effective_from" TIMESTAMP NOT NULL,
        "effective_to" TIMESTAMP,
        "updated_by_user_id" uuid,
        CONSTRAINT "PK_payment_limit_config"
          PRIMARY KEY ("limit_config_id"),
        CONSTRAINT "FK_payment_limit_config_level"
          FOREIGN KEY ("verification_level_id")
          REFERENCES "verification_level"("verification_level_id"),
        CONSTRAINT "FK_payment_limit_config_updated_by"
          FOREIGN KEY ("updated_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "CHK_payment_limit_config_amounts"
          CHECK (
            "minimum_payment" > 0
            AND "maximum_payment" >= "minimum_payment"
            AND "daily_limit" > 0
          ),
        CONSTRAINT "CHK_payment_limit_config_effective_range"
          CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_payment_limit_config_level_effective"
      ON "payment_limit_config" (
        "verification_level_id",
        "effective_from" DESC
      )
    `);
    await queryRunner.query(`
      INSERT INTO "payment_limit_config" (
        "limit_config_id",
        "verification_level_id",
        "daily_limit",
        "minimum_payment",
        "maximum_payment",
        "effective_from"
      )
      SELECT
        '00000000-0000-4000-8000-000000000005'::uuid,
        "verification_level_id",
        5000.00,
        5.00,
        10000.00,
        TIMESTAMP '2000-01-01 00:00:00'
      FROM "verification_level"
      WHERE "level_name" = 'BASIC'
    `);
    await queryRunner.query(`
      INSERT INTO "payment_limit_config" (
        "limit_config_id",
        "verification_level_id",
        "daily_limit",
        "minimum_payment",
        "maximum_payment",
        "effective_from"
      )
      SELECT
        '00000000-0000-4000-8000-000000000030'::uuid,
        "verification_level_id",
        30000.00,
        5.00,
        10000.00,
        TIMESTAMP '2000-01-01 00:00:00'
      FROM "verification_level"
      WHERE "level_name" = 'VERIFIED'
    `);
    const [seededLimits] = (await queryRunner.query(`
      SELECT COUNT(*)::int AS "count"
      FROM "payment_limit_config"
      WHERE "limit_config_id" IN (
        '00000000-0000-4000-8000-000000000005'::uuid,
        '00000000-0000-4000-8000-000000000030'::uuid
      )
    `)) as [{ count: number }];
    if (seededLimits.count !== 2) {
      throw new Error(
        'Cannot seed payment limits without BASIC and VERIFIED verification levels',
      );
    }

    await queryRunner.query(`
      INSERT INTO "commission_rule" (
        "commission_rule_id",
        "commission_rate",
        "effective_from",
        "is_active"
      )
      VALUES (
        '00000000-0000-4000-8000-000000000040'::uuid,
        40.0000,
        TIMESTAMP '2000-01-01 00:00:00',
        TRUE
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "commission_rule"
      WHERE "commission_rule_id" = '00000000-0000-4000-8000-000000000040'::uuid
    `);
    await queryRunner.query(
      'DROP INDEX "IDX_payment_limit_config_level_effective"',
    );
    await queryRunner.query('DROP TABLE "payment_limit_config"');
  }
}
