import { ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

import { Biller } from '../src/biller-catalog/entities/biller.entity';
import { BillerService } from '../src/biller-catalog/entities/biller-service.entity';
import { Service } from '../src/biller-catalog/entities/service.entity';
import { BillerCatalogService } from '../src/biller-catalog/biller-catalog.service';

type UpdateBillerInput = Partial<
  Pick<Biller, 'billerName' | 'protocol' | 'messageFormat' | 'integrationVersion'>
>;

type UpdateServiceInput = Partial<
  Pick<Service, 'serviceName' | 'serviceType'>
>;

// This describes the public API being introduced by the next RED/GREEN cycle.
// Keeping the contract separate allows Jest to execute the tests and report
// runtime failures while these methods do not yet exist on BillerCatalogService.
type BillerCatalogManagementContract = {
  listActiveBillers(): Promise<Biller[]>;
  listActiveBillerServices(billerId: string): Promise<BillerService[]>;
  updateBiller(billerId: string, input: UpdateBillerInput): Promise<Biller>;
  disableBiller(billerId: string): Promise<Biller>;
  updateService(serviceId: string, input: UpdateServiceInput): Promise<Service>;
  disableService(serviceId: string): Promise<Service>;
};

describe('BillerCatalogService - Catalog discovery and administration', () => {
  const existingBiller: Biller = {
    billerId: 'a2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    billerName: 'ElectroCo',
    protocol: 'REST',
    messageFormat: 'JSON',
    integrationVersion: 'v1',
    billerStatus: 'ACTIVE',
  };

  const existingService: Service = {
    serviceId: 'b2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    serviceName: 'Electricity',
    serviceType: 'ELECTRICITY',
    serviceStatus: 'ACTIVE',
  };

  const existingOffering = {
    billerServiceId: 'c2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    billerId: existingBiller.billerId,
    serviceId: existingService.serviceId,
    externalServiceCode: 'ELEC',
    supportsInquiry: true,
    minimumAmount: 10,
    maximumAmount: 5000,
    serviceStatus: 'ACTIVE',
    service: existingService,
  } as BillerService;

  let catalog: BillerCatalogManagementContract;
  let serviceUnderTest: BillerCatalogService;
  let getRepositoryMock: jest.Mock;

  let billerRepository: {
    find: jest.Mock;
    findOneBy: jest.Mock;
    save: jest.Mock;
  };

  let serviceRepository: {
    findOneBy: jest.Mock;
    save: jest.Mock;
  };

  let billerServiceRepository: {
    find: jest.Mock;
  };

  const duplicateError = (constraint: string): QueryFailedError => {
    const driverError = Object.assign(new Error('duplicate key value'), {
      code: '23505',
      constraint,
    });

    return new QueryFailedError('UPDATE catalog_table ...', [], driverError);
  };

  beforeEach(() => {
    billerRepository = {
      find: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn(),
    };

    serviceRepository = {
      findOneBy: jest.fn(),
      save: jest.fn(),
    };

    billerServiceRepository = {
      find: jest.fn(),
    };

    getRepositoryMock = jest.fn((entity: unknown) => {
      if (entity === Biller) return billerRepository;
      if (entity === Service) return serviceRepository;
      if (entity === BillerService) return billerServiceRepository;

      throw new Error('Unexpected entity repository requested');
    });

    const dataSource = {
      getRepository: getRepositoryMock,
    } as unknown as DataSource;

    serviceUnderTest = new BillerCatalogService(dataSource);
    catalog = serviceUnderTest as unknown as BillerCatalogManagementContract;
  });

  describe('listActiveBillers', () => {
    it('returns only active billers ordered by name', async () => {
      const activeBillers = [existingBiller];
      billerRepository.find.mockResolvedValue(activeBillers);

      await expect(catalog.listActiveBillers()).resolves.toEqual(activeBillers);

      expect(getRepositoryMock).toHaveBeenCalledWith(Biller);
      expect(billerRepository.find).toHaveBeenCalledWith({
        where: { billerStatus: 'ACTIVE' },
        order: { billerName: 'ASC' },
      });
    });
  });

  describe('listActiveBillerServices', () => {
    it('returns active offerings for an active biller with service details', async () => {
      billerServiceRepository.find.mockResolvedValue([existingOffering]);

      await expect(
        catalog.listActiveBillerServices(existingBiller.billerId),
      ).resolves.toEqual([existingOffering]);

      expect(getRepositoryMock).toHaveBeenCalledWith(BillerService);
      expect(billerServiceRepository.find).toHaveBeenCalledWith({
        where: {
          billerId: existingBiller.billerId,
          serviceStatus: 'ACTIVE',
          biller: { billerStatus: 'ACTIVE' },
          service: { serviceStatus: 'ACTIVE' },
        },
        relations: { biller: true, service: true },
        order: { service: { serviceName: 'ASC' } },
      });
    });
  });

  describe('updateBiller', () => {
    it('updates biller metadata and returns the saved biller', async () => {
      const update = { protocol: 'SOAP' };
      const biller = { ...existingBiller };
      const saved = { ...biller, ...update };
      billerRepository.findOneBy.mockResolvedValue(biller);
      billerRepository.save.mockResolvedValue(saved);

      await expect(
        catalog.updateBiller(existingBiller.billerId, update),
      ).resolves.toEqual(saved);

      expect(billerRepository.findOneBy).toHaveBeenCalledWith({
        billerId: existingBiller.billerId,
      });
      expect(billerRepository.save).toHaveBeenCalledWith(saved);
    });

    it('throws NotFoundException when the biller does not exist', async () => {
      billerRepository.findOneBy.mockResolvedValue(null);

      await expect(
        catalog.updateBiller('missing-biller', { protocol: 'SOAP' }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(billerRepository.save).not.toHaveBeenCalled();
    });

    it('reports a conflict when the updated biller name is already used', async () => {
      billerRepository.findOneBy.mockResolvedValue({ ...existingBiller });
      billerRepository.save.mockRejectedValue(duplicateError('UQ_biller_name'));

      await expect(
        catalog.updateBiller(existingBiller.billerId, {
          billerName: 'AquaCo',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('disableBiller', () => {
    it('marks an existing biller as DISABLED without deleting it', async () => {
      const biller = { ...existingBiller };
      billerRepository.findOneBy.mockResolvedValue(biller);
      billerRepository.save.mockImplementation(async (value) => value);

      const result = await catalog.disableBiller(existingBiller.billerId);

      expect(result.billerStatus).toBe('DISABLED');
      expect(billerRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          billerId: existingBiller.billerId,
          billerStatus: 'DISABLED',
        }),
      );
    });

    it('throws NotFoundException when the biller does not exist', async () => {
      billerRepository.findOneBy.mockResolvedValue(null);

      await expect(
        catalog.disableBiller('missing-biller'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(billerRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('updateService', () => {
    it('updates service metadata and returns the saved service', async () => {
      const update = { serviceName: 'Electricity Bills' };
      const service = { ...existingService };
      const saved = { ...service, ...update };
      serviceRepository.findOneBy.mockResolvedValue(service);
      serviceRepository.save.mockResolvedValue(saved);

      await expect(
        catalog.updateService(existingService.serviceId, update),
      ).resolves.toEqual(saved);

      expect(serviceRepository.findOneBy).toHaveBeenCalledWith({
        serviceId: existingService.serviceId,
      });
      expect(serviceRepository.save).toHaveBeenCalledWith(saved);
    });

    it('reports a conflict when the updated service type is already used', async () => {
      serviceRepository.findOneBy.mockResolvedValue({ ...existingService });
      serviceRepository.save.mockRejectedValue(duplicateError('UQ_service_type'));

      await expect(
        catalog.updateService(existingService.serviceId, {
          serviceType: 'WATER',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('disableService', () => {
    it('marks an existing service as DISABLED without deleting it', async () => {
      const service = { ...existingService };
      serviceRepository.findOneBy.mockResolvedValue(service);
      serviceRepository.save.mockImplementation(async (value) => value);

      const result = await catalog.disableService(existingService.serviceId);

      expect(result.serviceStatus).toBe('DISABLED');
      expect(serviceRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceId: existingService.serviceId,
          serviceStatus: 'DISABLED',
        }),
      );
    });

    it('throws NotFoundException when the service does not exist', async () => {
      serviceRepository.findOneBy.mockResolvedValue(null);

      await expect(
        catalog.disableService('missing-service'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(serviceRepository.save).not.toHaveBeenCalled();
    });
  });
});
