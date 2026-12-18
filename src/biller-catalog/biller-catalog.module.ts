import { Module } from '@nestjs/common';
import { BillerCatalogService } from './biller-catalog.service';

@Module({
  providers: [BillerCatalogService],
  exports: [BillerCatalogService],
})
export class BillerCatalogModule {}