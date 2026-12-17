import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFeeConfigurationTables1797521000000
  implements MigrationInterface
{
  name = 'CreateFeeConfigurationTables1797521000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const [existingPayments] = (await queryRunner.query(`
      SELECT COUNT(*)::int AS "payment_count"
      FROM "payment"
    `)) as [{ payment_count: number }];
    if (existingPayments.payment_count > 0) {
      throw new Error(
        'Cannot add required fee references to existing payments without mapping each payment to a biller service and fee rule',
      );
    }

    await queryRunner.query(`
      CREATE TABLE "biller" (
        "biller_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_name" character varying(255) NOT NULL,
        "protocol" character varying(50) NOT NULL,
        "message_format" character varying(50) NOT NULL,
        "integration_version" character varying(50) NOT NULL,
        "biller_status" character varying(30) NOT NULL,
        CONSTRAINT "PK_biller" PRIMARY KEY ("biller_id"),
        CONSTRAINT "UQ_biller_name" UNIQUE ("biller_name")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "service" (
        "service_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "service_name" character varying(255) NOT NULL,
        "service_type" character varying(50) NOT NULL,
        "service_status" character varying(30) NOT NULL,
        CONSTRAINT "PK_service" PRIMARY KEY ("service_id"),
        CONSTRAINT "UQ_service_type" UNIQUE ("service_type")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "biller_service" (
        "biller_service_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_id" uuid NOT NULL,
        "service_id" uuid NOT NULL,
        "external_service_code" character varying(255) NOT NULL,
        "supports_inquiry" boolean NOT NULL DEFAULT false,
        "minimum_amount" numeric(18,2) NOT NULL,
        "maximum_amount" numeric(18,2) NOT NULL,
        "service_status" character varying(30) NOT NULL,
        CONSTRAINT "PK_biller_service" PRIMARY KEY ("biller_service_id"),
        CONSTRAINT "FK_biller_service_biller"
          FOREIGN KEY ("biller_id") REFERENCES "biller"("biller_id"),
        CONSTRAINT "FK_biller_service_service"
          FOREIGN KEY ("service_id") REFERENCES "service"("service_id"),
        CONSTRAINT "UQ_biller_service_pair" UNIQUE ("biller_id", "service_id"),
        CONSTRAINT "CHK_biller_service_amount_range"
          CHECK (
            "minimum_amount" >= 0
            AND "maximum_amount" > 0
            AND "maximum_amount" >= "minimum_amount"
          )
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "fee_rule" (
        "fee_rule_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_service_id" uuid NOT NULL,
        "calculation_type" character varying(30) NOT NULL,
        "fixed_fee" numeric(18,2),
        "percentage_rate" numeric(7,4),
        "minimum_fee" numeric(18,2),
        "tier_threshold" numeric(18,2),
        "fee_at_or_below_threshold" numeric(18,2),
        "fee_above_threshold" numeric(18,2),
        "effective_from" TIMESTAMP NOT NULL,
        "effective_to" TIMESTAMP,
        "is_active" boolean NOT NULL DEFAULT true,
        "updated_by_user_id" uuid,
        CONSTRAINT "PK_fee_rule" PRIMARY KEY ("fee_rule_id"),
        CONSTRAINT "FK_fee_rule_biller_service"
          FOREIGN KEY ("biller_service_id")
          REFERENCES "biller_service"("biller_service_id"),
        CONSTRAINT "FK_fee_rule_updated_by"
          FOREIGN KEY ("updated_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "CHK_fee_rule_calculation_type"
          CHECK ("calculation_type" IN ('FIXED', 'PERCENTAGE', 'TIERED')),
        CONSTRAINT "CHK_fee_rule_parameters_nonnegative"
          CHECK (
            ("fixed_fee" IS NULL OR "fixed_fee" >= 0)
            AND ("percentage_rate" IS NULL OR "percentage_rate" >= 0)
            AND ("minimum_fee" IS NULL OR "minimum_fee" >= 0)
            AND ("tier_threshold" IS NULL OR "tier_threshold" >= 0)
            AND (
              "fee_at_or_below_threshold" IS NULL
              OR "fee_at_or_below_threshold" >= 0
            )
            AND ("fee_above_threshold" IS NULL OR "fee_above_threshold" >= 0)
          ),
        CONSTRAINT "CHK_fee_rule_effective_range"
          CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
        CONSTRAINT "CHK_fee_rule_required_parameters"
          CHECK (
            ("calculation_type" = 'FIXED' AND "fixed_fee" IS NOT NULL)
            OR (
              "calculation_type" = 'PERCENTAGE'
              AND "percentage_rate" IS NOT NULL
            )
            OR (
              "calculation_type" = 'TIERED'
              AND "tier_threshold" IS NOT NULL
              AND "fee_at_or_below_threshold" IS NOT NULL
              AND "fee_above_threshold" IS NOT NULL
            )
          )
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_fee_rule_service_effective"
      ON "fee_rule" ("biller_service_id", "effective_from" DESC)
      WHERE "is_active" = true
    `);
    await queryRunner.query(`
      CREATE TABLE "promotion" (
        "promotion_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_id" uuid NOT NULL,
        "promotion_name" character varying(255) NOT NULL,
        "starts_at" TIMESTAMP NOT NULL,
        "ends_at" TIMESTAMP NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "configured_by_user_id" uuid,
        CONSTRAINT "PK_promotion" PRIMARY KEY ("promotion_id"),
        CONSTRAINT "FK_promotion_biller"
          FOREIGN KEY ("biller_id") REFERENCES "biller"("biller_id"),
        CONSTRAINT "FK_promotion_configured_by"
          FOREIGN KEY ("configured_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "CHK_promotion_window" CHECK ("ends_at" >= "starts_at")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_promotion_biller_window"
      ON "promotion" ("biller_id", "starts_at", "ends_at")
      WHERE "is_active" = true
    `);

    await queryRunner.query(`
      ALTER TABLE "payment"
      ADD COLUMN "biller_service_id" uuid NOT NULL,
      ADD COLUMN "fee_rule_id" uuid NOT NULL,
      ADD COLUMN "promotion_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "payment"
      ADD CONSTRAINT "FK_payment_biller_service"
        FOREIGN KEY ("biller_service_id")
        REFERENCES "biller_service"("biller_service_id"),
      ADD CONSTRAINT "FK_payment_fee_rule"
        FOREIGN KEY ("fee_rule_id") REFERENCES "fee_rule"("fee_rule_id"),
      ADD CONSTRAINT "FK_payment_promotion"
        FOREIGN KEY ("promotion_id") REFERENCES "promotion"("promotion_id")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [existingPayments] = (await queryRunner.query(`
      SELECT COUNT(*)::int AS "payment_count"
      FROM "payment"
    `)) as [{ payment_count: number }];
    const [existingConfiguration] = (await queryRunner.query(`
      SELECT
        EXISTS (SELECT 1 FROM "biller") AS "has_billers",
        EXISTS (SELECT 1 FROM "service") AS "has_services",
        EXISTS (SELECT 1 FROM "biller_service") AS "has_biller_services",
        EXISTS (SELECT 1 FROM "fee_rule") AS "has_fee_rules",
        EXISTS (SELECT 1 FROM "promotion") AS "has_promotions"
    `)) as [
      {
        has_billers: boolean;
        has_services: boolean;
        has_biller_services: boolean;
        has_fee_rules: boolean;
        has_promotions: boolean;
      },
    ];
    if (
      existingPayments.payment_count > 0 ||
      existingConfiguration.has_billers ||
      existingConfiguration.has_services ||
      existingConfiguration.has_biller_services ||
      existingConfiguration.has_fee_rules ||
      existingConfiguration.has_promotions
    ) {
      throw new Error(
        'Cannot remove fee configuration while payments or biller/service configuration records exist',
      );
    }

    await queryRunner.query(`
      ALTER TABLE "payment"
      DROP CONSTRAINT "FK_payment_promotion",
      DROP CONSTRAINT "FK_payment_fee_rule",
      DROP CONSTRAINT "FK_payment_biller_service",
      DROP COLUMN "promotion_id",
      DROP COLUMN "fee_rule_id",
      DROP COLUMN "biller_service_id"
    `);
    await queryRunner.query('DROP INDEX "IDX_promotion_biller_window"');
    await queryRunner.query('DROP TABLE "promotion"');
    await queryRunner.query('DROP INDEX "IDX_fee_rule_service_effective"');
    await queryRunner.query('DROP TABLE "fee_rule"');
    await queryRunner.query('DROP TABLE "biller_service"');
    await queryRunner.query('DROP TABLE "service"');
    await queryRunner.query('DROP TABLE "biller"');
  }
}
