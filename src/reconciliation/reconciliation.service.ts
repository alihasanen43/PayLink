import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { EventBus } from '../events/event-bus.service';
import { SettlementDto } from './settlement.dto';

@Injectable()
export class ReconciliationService {
  constructor(private readonly db: DataSource, private readonly events: EventBus) {}

  async submit(input: SettlementDto): Promise<{ fileId: string }> {
    return this.db.transaction(async manager => {
      const id = randomUUID();
      const inserted: { file_id: string }[] = await manager.query(
        `INSERT INTO settlement_file (file_id, file_reference, biller_code, settlement_date, complete)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (biller_code, file_reference) DO NOTHING RETURNING file_id`,
        [id, input.fileReference, input.billerCode, input.settlementDate, input.complete],
      );
      if (!inserted.length) throw new ConflictException('Settlement file reference already exists for this biller');
      for (const [index, record] of input.records.entries()) {
        await manager.query(
          `INSERT INTO settlement_record (file_id, line_number, reference, amount, outcome)
           VALUES ($1,$2,$3,$4,$5)`, [id, index + 1, record.reference, record.amount, record.outcome],
        );
      }
      await this.events.publish('settlement.received', `settlement:${id}`, { fileId: id, runKey: id }, manager);
      return { fileId: id };
    });
  }

  async rerun(fileId: string): Promise<{ runKey: string }> {
    const files: unknown[] = await this.db.query('SELECT file_id FROM settlement_file WHERE file_id = $1', [fileId]);
    if (!files.length) throw new NotFoundException('Settlement file not found');
    const runKey = randomUUID();
    await this.events.publish('settlement.received', `settlement:${runKey}`, { fileId, runKey });
    return { runKey };
  }

  async report(runKey: string): Promise<unknown> {
    const runs: unknown[] = await this.db.query('SELECT * FROM reconciliation_run WHERE run_key = $1', [runKey]);
    if (!runs.length) throw new NotFoundException('Reconciliation run is not available yet');
    const differences: unknown[] = await this.db.query(
      'SELECT * FROM reconciliation_discrepancy WHERE run_key = $1 ORDER BY discrepancy_id', [runKey],
    );
    return { run: runs[0], differences };
  }

  async list(): Promise<unknown[]> {
    return this.db.query('SELECT * FROM reconciliation_run ORDER BY created_at DESC LIMIT 100');
  }
}
