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
      const jobs: Job[] = await this.db.query(`
        WITH next AS (
          SELECT job_id FROM event_job
          WHERE (status = 'pending' AND available_at <= now())
             OR (status = 'processing' AND lease_until < now())
          ORDER BY available_at, job_id FOR UPDATE SKIP LOCKED LIMIT 1
        )
        UPDATE event_job j SET status = 'processing', attempts = j.attempts + 1,
          lease_until = now() + interval '2 minutes'
        FROM next WHERE j.job_id = next.job_id
        RETURNING j.job_id, j.event_key, j.handler, j.payload, j.attempts
      `);
      if (!jobs.length) return false;
      const job = jobs[0];
      try {
        if (job.handler === 'notifications.payment') {
          await this.notifications.handle(job.event_key, job.payload, job.attempts);
        } else {
          await this.reconciliation.handle(job.handler, job.event_key, job.payload);
        }
        await this.db.query(
          "UPDATE event_job SET status = 'done', lease_until = NULL WHERE job_id = $1 AND attempts = $2",
          [job.job_id, job.attempts],
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Handler failed';
        await this.db.query(`
          UPDATE event_job SET status = CASE WHEN attempts >= 4 THEN 'failed' ELSE 'pending' END,
            available_at = now() + (interval '30 seconds' * attempts),
            lease_until = NULL, last_error = $3
          WHERE job_id = $1 AND attempts = $2
        `, [job.job_id, job.attempts, message.slice(0, 500)]);
        this.logger.warn(`Job ${job.job_id} failed on attempt ${job.attempts}`);
      }
      return true;
    } finally {
      this.busy = false;
    }
  }
}
