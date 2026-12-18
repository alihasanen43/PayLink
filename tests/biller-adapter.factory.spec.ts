import { NotFoundException } from '@nestjs/common';

import { BillerAdapterFactory } from '../src/biller-integration/biller-adapter.factory';
import { BillerCode } from '../src/biller-integration/dto/biller-code.enum';

import { ElectroCoService } from '../src/biller-integration/services/electroco.service';
import { AquaCoService } from '../src/biller-integration/services/aquaco.service';
import { TopUpNetService } from '../src/biller-integration/services/topupnet.service';

describe('BillerAdapterFactory', () => {
  let factory: BillerAdapterFactory;

  const electroCoService = {
    billerCode: BillerCode.ELECTRO_CO,
    inquire: jest.fn(),
    pay: jest.fn(),
  } as unknown as ElectroCoService;

  const aquaCoService = {
    billerCode: BillerCode.AQUA_CO,
    inquire: jest.fn(),
    pay: jest.fn(),
  } as unknown as AquaCoService;

  const topUpNetService = {
    billerCode: BillerCode.TOP_UP_NET,
    inquire: jest.fn(),
    pay: jest.fn(),
  } as unknown as TopUpNetService;

  beforeEach(() => {
    factory = new BillerAdapterFactory(
      electroCoService,
      aquaCoService,
      topUpNetService,
    );
  });

  it('should return ElectroCoService for ELECTRO_CO', () => {
    expect(factory.getService(BillerCode.ELECTRO_CO))
      .toBe(electroCoService);
  });

  it('should return AquaCoService for AQUA_CO', () => {
    expect(factory.getService(BillerCode.AQUA_CO))
      .toBe(aquaCoService);
  });

  it('should return TopUpNetService for TOP_UP_NET', () => {
    expect(factory.getService(BillerCode.TOP_UP_NET))
      .toBe(topUpNetService);
  });

  it('should throw NotFoundException for an unknown biller', () => {
    expect(() => factory.getService('UNKNOWN' as BillerCode))
      .toThrow(NotFoundException);
  });
});