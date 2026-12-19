
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationHandler } from '../notifications/notification.handler';
import { ReconciliationHandler } from '../reconciliation/reconciliation.handler';

interface Job {
  job_id: string;
  event_key: string;
  handler: string;
  payload: Record<string, unknown>;
  attempts: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalize common database result formats:
 * - PostgreSQL rows: [{ job_id, ... }]
 * - Nested driver results: [[{ job_id, ... }], metadata]
 * - Structured results: { records: [...] }
 * - Array-mode rows: [[job_id, event_key, handler, payload, attempts]]
 */
function extractRows(result: unknown): unknown[] {
  if (Array.isArray(result)) {
    if (result.length === 0) return [];

    const first = result[0];

    // Handle a nested rows/metadata response.
    if (
      Array.isArray(first) &&
      (
        first.length === 0 ||
        isRecord(first[0]) ||
        Array.isArray(first[0])
      )
    ) {
      return first;
    }

    return result;
  }

  if (isRecord(result)) {
    if (Array.isArray(result.records)) return result.records;
    if (Array.isArray(result.rows)) return result.rows;
  }

  return [];
}

function normalizeJob(value: unknown): Job | undefined {
  let row: Record<string, unknown>;

  if (isRecord(value)) {
    row = value;
  } else if (Array.isArray(value) && value.length >= 5) {
    const [jobId, eventKey, handler, payload, attempts] = value;

    row = {
      job_id: jobId,
      event_key: eventKey,
      handler,
      payload,
      attempts,
    };
  } else {
    return undefined;
  }

  const jobId = row.job_id ?? row.jobId;
  const eventKey = row.event_key ?? row.eventKey;
  const handler = row.handler;
  const attempts = Number(row.attempts);

  let payload: unknown = row.payload;

  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return undefined;
    }
  }

  if (
    typeof jobId !== 'string' ||
    !jobId ||
    typeof eventKey !== 'string' ||
    !eventKey ||
    typeof handler !== 'string' ||
    !handler ||
    !Number.isInteger(attempts) ||
    attempts < 1 ||
    !isRecord(payload)
  ) {
    return undefined;
  }

  return {
    job_id: jobId,
    event_key: eventKey,
    handler,
    payload,
    attempts,
  };
}

@Injectable()
export class EventWorker {
  private readonly logger = new Logger(EventWorker.name);
  private busy = false;

  constructor(
    private readonly db: DataSource,
    private readonly notifications: NotificationHandler,
    private readonly reconciliation: ReconciliationHandler,
  ) {}

  async tick(): Promise<boolean> {
    if (this.busy) return false;

    this.busy = true;

    try {
      const result: unknown = await this.db.query(`
        WITH next AS (
          SELECT job_id
          FROM event_job
          WHERE (status = 'pending' AND available_at <= now())
             OR (status = 'processing' AND lease_until < now())
          ORDER BY available_at, job_id
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        UPDATE event_job j
        SET status = 'processing',
            attempts = j.attempts + 1,
            lease_until = now() + interval '2 minutes'
        FROM next
        WHERE j.job_id = next.job_id
        RETURNING
          j.job_id,
          j.event_key,
          j.handler,
          j.payload,
          j.attempts
      `);

      const rows = extractRows(result);

      if (rows.length === 0) {
        return false;
      }

      const job = normalizeJob(rows[0]);

      if (!job) {
        this.logger.error(
          `Database returned an invalid event job row: ${JSON.stringify(rows[0])}`,
        );
        return false;
      }

      try {
        switch (job.handler) {
          case 'notifications.payment':
            await this.notifications.handle(
              job.event_key,
              job.payload,
              job.attempts,
            );
            break;

          case 'reconciliation.payment':
          case 'reconciliation.run':
            await this.reconciliation.handle(
              job.handler,
              job.event_key,
              job.payload,
            );
            break;

          default:
            throw new Error(
              `Unknown event handler: ${job.handler}`,
            );
        }

        await this.db.query(
          `UPDATE event_job
           SET status = 'done', lease_until = NULL, last_error = NULL
           WHERE job_id = $1 AND attempts = $2`,
          [job.job_id, job.attempts],
        );
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Handler failed';

        await this.db.query(
          `UPDATE event_job
           SET status = CASE
                 WHEN attempts >= 4 THEN 'failed'
                 ELSE 'pending'
               END,
               available_at = now() + (interval '30 seconds' * attempts),
               lease_until = NULL,
               last_error = $3
           WHERE job_id = $1 AND attempts = $2`,
          [job.job_id, job.attempts, message.slice(0, 500)],
        );

        this.logger.warn(
          `Job ${job.job_id} failed on attempt ${job.attempts}: ${message}`,
        );
      }

      return true;
    } finally {
      this.busy = false;
    }
  }
}
