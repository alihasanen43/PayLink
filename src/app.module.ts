import { Module } from '@nestjs/common';
import { AccountsModule } from './accounts/accounts.module';
import { AuditModule } from './audit/audit.module';
import { DatabaseModule } from './database/database.module';
import { FeesModule } from './fees/fees.module';
import { HealthController } from './health.controller';
import { WalletModule } from './wallet/wallet.module';
import { BillerIntegrationModule } from './biller-integration/biller-integration.module';
import { BillerCatalogModule } from './biller-catalog/biller-catalog.module';

@Module({
  imports: [DatabaseModule, AccountsModule, WalletModule, AuditModule, FeesModule, BillerIntegrationModule, BillerCatalogModule],
  controllers: [HealthController],
})
export class AppModule {}
