import { Injectable, NotFoundException } from '@nestjs/common';
import { BillerCode } from './dto/biller-code.enum';
import { BillerProviderService } from './services/biller-provider.service.interface';
import { ElectroCoService } from './services/electroco.service';
import { AquaCoService } from './services/aquaco.service';
import { TopUpNetService } from './services/topupnet.service';

@Injectable()
export class BillerAdapterFactory {
  private readonly services: Map<BillerCode, BillerProviderService>;

  constructor(
    electroCoService: ElectroCoService,
    aquaCoService: AquaCoService,
    topUpNetService: TopUpNetService,
  ) {
    this.services = new Map<BillerCode, BillerProviderService>([
      [BillerCode.ELECTRO_CO, electroCoService],
      [BillerCode.AQUA_CO, aquaCoService],
      [BillerCode.TOP_UP_NET, topUpNetService],
    ]);
  }

  getService(billerCode: BillerCode): BillerProviderService {
    const service = this.services.get(billerCode);
    if (!service) {
      throw new NotFoundException(`No integration service registered for ${billerCode}`);
    }
    return service;
  }
}
