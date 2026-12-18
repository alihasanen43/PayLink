import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { EventBus } from '../events/event-bus.service';

@Injectable()
export class NightlyScheduler {
  constructor(private readonly db: DataSource, private readonly events: EventBus) {}

  async schedule(): Promise<void> {
    await this.db.transaction(async manager => {
      const files: { file_id: string }[] = await manager.query(`
        SELECT f.file_id FROM settlement_file f
        WHERE f.settlement_date < (now() AT TIME ZONE 'Africa/Cairo')::date
          AND (now() AT TIME ZONE 'Africa/Cairo')::time >= time '00:15'
          AND NOT EXISTS (SELECT 1 FROM reconciliation_schedule s WHERE s.file_id = f.file_id)
      `);
      for (const file of files) {
        const claimed: unknown[] = await manager.query(
          `INSERT INTO reconciliation_schedule (file_id) VALUES ($1)
           ON CONFLICT DO NOTHING RETURNING file_id`, [file.file_id],
        );
        if (!claimed.length) continue;
        const runKey = randomUUID();
        await this.events.publish('settlement.received', `settlement:${runKey}`,
          { fileId: file.file_id, runKey }, manager);
      }
    });
  }
}
