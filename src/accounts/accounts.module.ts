import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { AdminApiKeyGuard } from './admin-api-key.guard';

@Module({
  controllers: [AccountsController],
  providers: [AccountsService, AdminApiKeyGuard],
  exports: [AccountsService],
})
export class AccountsModule {}
