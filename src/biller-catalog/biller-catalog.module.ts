import { Module } from '@nestjs/common';
import { BillerCatalogController } from './biller-catalog.controller';
import { BillerCatalogService } from './biller-catalog.service';

@Module({
  controllers: [BillerCatalogController],
  providers: [BillerCatalogService],
  exports: [BillerCatalogService],
})
export class BillerCatalogModule {}