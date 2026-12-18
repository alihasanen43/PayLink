import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEventsNotificationsReconciliation1797521200000 implements MigrationInterface {
  name = 'CreateEventsNotificationsReconciliation1797521200000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE event_outbox (
        topic text NOT NULL, event_key text NOT NULL, payload jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (topic, event_key)
      );
      CREATE TABLE event_receipt (
        topic text NOT NULL, event_key text NOT NULL, consumer text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (topic, event_key, consumer),
        FOREIGN KEY (topic, event_key) REFERENCES event_outbox(topic, event_key)
      );
      CREATE TABLE event_job (
        job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_key text NOT NULL,
        handler text NOT NULL, payload jsonb NOT NULL,
        status text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0,
        available_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz,
        last_error text, UNIQUE (event_key, handler)
      );
      CREATE INDEX event_job_ready ON event_job (status, available_at);
      CREATE TABLE notification (
        notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        event_key text NOT NULL, customer_id text NOT NULL, channel text NOT NULL,
        message text NOT NULL, status text NOT NULL DEFAULT 'PENDING',
        attempts integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (event_key, channel)
      );
      CREATE TABLE notification_attempt (
        notification_id uuid NOT NULL REFERENCES notification(notification_id),
        attempt_number integer NOT NULL, delivered boolean NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (notification_id, attempt_number)
      );
      CREATE TABLE reconciliation_payment (
        payment_id text PRIMARY KEY, reference text NOT NULL, biller_code text NOT NULL,
        amount numeric(18,2) NOT NULL, settlement_date date NOT NULL,
        status text NOT NULL, version integer NOT NULL,
        UNIQUE (biller_code, reference)
      );
      CREATE TABLE settlement_file (
        file_id uuid PRIMARY KEY, file_reference text NOT NULL, biller_code text NOT NULL,
        settlement_date date NOT NULL, complete boolean NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (biller_code, file_reference)
      );
      CREATE TABLE settlement_record (
        file_id uuid NOT NULL REFERENCES settlement_file(file_id), line_number integer NOT NULL,
        reference text NOT NULL, amount numeric(18,2) NOT NULL, outcome text NOT NULL,
        PRIMARY KEY (file_id, line_number)
      );
      CREATE TABLE reconciliation_schedule (
        file_id uuid PRIMARY KEY REFERENCES settlement_file(file_id),
        scheduled_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE reconciliation_run (
        run_key uuid PRIMARY KEY, file_id uuid NOT NULL REFERENCES settlement_file(file_id),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE reconciliation_discrepancy (
        discrepancy_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        run_key uuid NOT NULL REFERENCES reconciliation_run(run_key),
        reference text NOT NULL, payment_id text, kind text NOT NULL
      );
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`
      DROP TABLE reconciliation_discrepancy, reconciliation_run, reconciliation_schedule, settlement_record,
        settlement_file, reconciliation_payment, notification_attempt, notification,
        event_job, event_receipt, event_outbox
    `);
  }
}
