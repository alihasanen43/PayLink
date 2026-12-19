import { Module } from '@nestjs/common';
import { AdminApiKeyGuard } from '../accounts/admin-api-key.guard';
import { AuditModule } from '../audit/audit.module';
import { FeesModule } from '../fees/fees.module';
import { LedgerService } from './ledger.service';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  imports: [AuditModule, FeesModule],
  controllers: [WalletController],
  providers: [AdminApiKeyGuard, LedgerService, WalletService],
  exports: [LedgerService, WalletService],
})
export class WalletModule {}
