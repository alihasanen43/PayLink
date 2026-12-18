import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DatabaseModule } from './database/database.module';
import { EventsModule } from './events/events.module';
import { EventWorker } from './events/event-worker.service';
import { NotificationsModule } from './notifications/notifications.module';
import { ReconciliationModule } from './reconciliation/reconciliation.module';
import { NightlyScheduler } from './reconciliation/nightly-scheduler.service';
import { writeFile } from 'fs/promises';

@Module({
  imports: [DatabaseModule, EventsModule, NotificationsModule, ReconciliationModule],
  providers: [EventWorker],
})
class WorkerModule {}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  const worker = app.get(EventWorker);
  const scheduler = app.get(NightlyScheduler);
  let lastSchedule = 0;
  let stopping = false;
  const loop = async (): Promise<void> => {
    if (stopping) return;
    try {
      if (Date.now() - lastSchedule >= 60000) {
        await scheduler.schedule();
        lastSchedule = Date.now();
      }
      const worked = await worker.tick();
      await writeFile('/tmp/paylink-worker-heartbeat', String(Date.now()));
      setTimeout(() => void loop(), worked ? 0 : 1000);
    } catch {
      setTimeout(() => void loop(), 5000);
    }
  };
  process.once('SIGTERM', () => { stopping = true; });
  process.once('SIGINT', () => { stopping = true; });
  await loop();
}

void bootstrap();
