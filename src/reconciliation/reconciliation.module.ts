import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationHandler } from './reconciliation.handler';
import { ReconciliationService } from './reconciliation.service';
import { NightlyScheduler } from './nightly-scheduler.service';

@Module({
  imports: [EventsModule],
  controllers: [ReconciliationController],
  providers: [ReconciliationService, ReconciliationHandler, NightlyScheduler],
  exports: [ReconciliationHandler, ReconciliationService, NightlyScheduler],
})
export class ReconciliationModule {}
