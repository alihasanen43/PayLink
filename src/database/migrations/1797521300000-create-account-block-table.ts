import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAccountBlockTable1797521300000
  implements MigrationInterface
{
  name = 'CreateAccountBlockTable1797521300000';

  async up(queryRunner: QueryRunner): Promise<void> {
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
        CONSTRAINT "CHK_account_block_source"
          CHECK ("block_source" IN ('VELOCITY_RULE', 'SUPPORT')),
        CONSTRAINT "FK_account_block_account" FOREIGN KEY ("account_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_account_block_created_by" FOREIGN KEY ("created_by_user_id")
          REFERENCES "user_account"("user_id"),
        CONSTRAINT "FK_account_block_lifted_by" FOREIGN KEY ("lifted_by_user_id")
          REFERENCES "user_account"("user_id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_account_block_active_account"
      ON "account_block" ("account_id")
      WHERE "lifted_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [existingRecords] = (await queryRunner.query(`
      SELECT EXISTS (SELECT 1 FROM "account_block") AS "has_records"
    `)) as [{ has_records: boolean }];

    if (existingRecords.has_records) {
      throw new Error(
        'Cannot remove account block history while it contains records',
      );
    }

    await queryRunner.query('DROP INDEX "UQ_account_block_active_account"');
    await queryRunner.query('DROP TABLE "account_block"');
  }
}