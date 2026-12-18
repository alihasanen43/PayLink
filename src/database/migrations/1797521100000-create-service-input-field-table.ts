import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServiceInputFieldTable1797521100000
  implements MigrationInterface
{
  name = 'CreateServiceInputFieldTable1797521100000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "service_input_field" (
        "input_field_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "biller_service_id" uuid NOT NULL,
        "field_key" character varying(100) NOT NULL,
        "field_label" character varying(255) NOT NULL,
        "data_type" character varying(50) NOT NULL,
        "is_required" boolean NOT NULL,
        "validation_rule" text,
        "display_order" integer NOT NULL,

        CONSTRAINT "PK_service_input_field"
          PRIMARY KEY ("input_field_id"),

        CONSTRAINT "FK_service_input_field_biller_service"
          FOREIGN KEY ("biller_service_id")
          REFERENCES "biller_service"("biller_service_id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_service_input_field_biller_service_order"
      ON "service_input_field"
      ("biller_service_id", "display_order")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [records] = (await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1 FROM "service_input_field"
      ) AS "has_records"
    `)) as [{ has_records: boolean }];

    if (records.has_records) {
      throw new Error(
        'Cannot remove service input fields while catalog records exist',
      );
    }

    await queryRunner.query(`
      DROP INDEX "IDX_service_input_field_biller_service_order"
    `);

    await queryRunner.query(`
      DROP TABLE "service_input_field"
    `);
  }
}