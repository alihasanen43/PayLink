import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { AdminApiKeyGuard } from './admin-api-key.guard';

@Module({
  imports: [AuditModule],
  controllers: [AccountsController],
  providers: [AccountsService, AdminApiKeyGuard],
  exports: [AccountsService],
})
export class AccountsModule {}
