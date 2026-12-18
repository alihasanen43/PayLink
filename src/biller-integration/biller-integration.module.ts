import { Module } from '@nestjs/common';
import { ElectroCoAdapter } from './adapters/electroco.adapter';
import { AquaCoAdapter } from './adapters/aquaco.adapter';
import { TopUpNetAdapter } from './adapters/topupnet.adapter';
import { BillerAdapterFactory } from './biller-adapter.factory';
import { BillerIntegrationService } from './biller-integration.service';
import { ElectroCoService } from './services/electroco.service';
import { AquaCoService } from './services/aquaco.service';
import { TopUpNetService } from './services/topupnet.service';

@Module({
  providers: [
    ElectroCoAdapter,
    AquaCoAdapter,
    TopUpNetAdapter,
    ElectroCoService,
    AquaCoService,
    TopUpNetService,
    BillerAdapterFactory,
    BillerIntegrationService,
  ],
  exports: [BillerIntegrationService, BillerAdapterFactory],
})
export class BillerIntegrationModule {}
