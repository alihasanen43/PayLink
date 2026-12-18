import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

import { Service } from '../src/biller-catalog/entities/service.entity';
import { BillerService } from '../src/biller-catalog/entities/biller-service.entity';
import { BillerCatalogService } from '../src/biller-catalog/biller-catalog.service';

describe('BillerCatalogService - Service Management', () => {
  const createServiceInput = {
    serviceName: 'Electricity',
    serviceType: 'ELECTRICITY',
    serviceStatus: 'ACTIVE',
  };

  const savedService = {
    serviceId: 'a2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    ...createServiceInput,
  };

  const addServiceInput = {
    billerId: 'b2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    serviceId: 'a2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    externalServiceCode: 'ELEC',
    supportsInquiry: true,
    minimumAmount: 10,
    maximumAmount: 5000,
    serviceStatus: 'ACTIVE',
  };

  const savedBillerService = {
    billerServiceId: 'c2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    ...addServiceInput,
  };

  let service: BillerCatalogService;

  let getRepositoryMock: jest.Mock;

  let serviceRepository: {
    create: jest.Mock;
    save: jest.Mock;
  };

  let billerServiceRepository: {
    create: jest.Mock;
    save: jest.Mock;
  };

  function duplicateError(constraint: string): QueryFailedError {
    const driverError = Object.assign(
      new Error('duplicate key value'),
      {
        code: '23505',
        constraint,
      },
    );

    return new QueryFailedError('INSERT INTO ...', [], driverError);
  }

  beforeEach(() => {
    serviceRepository = {
      create: jest.fn((input: Partial<Service>) => input as Service),
      save: jest.fn(),
    };

    billerServiceRepository = {
      create: jest.fn(
        (input: Partial<BillerService>) => input as BillerService,
      ),
      save: jest.fn(),
    };

    getRepositoryMock = jest.fn((entity: unknown) => {
      if (entity === Service) {
        return serviceRepository;
      }

      if (entity === BillerService) {
        return billerServiceRepository;
      }

      throw new Error('Unexpected entity repository requested');
    });

    const dataSource = {
      getRepository: getRepositoryMock,
    } as unknown as DataSource;

    service = new BillerCatalogService(dataSource);
  });

  describe('createService', () => {
    it('creates a service and returns the saved record', async () => {
      serviceRepository.save.mockResolvedValue(savedService);

      await expect(
        service.createService(createServiceInput),
      ).resolves.toEqual(savedService);

      expect(getRepositoryMock).toHaveBeenCalledWith(Service);
      expect(serviceRepository.create).toHaveBeenCalledWith(
        createServiceInput,
      );
      expect(serviceRepository.save).toHaveBeenCalledWith(
        createServiceInput,
      );
    });

    it('reports a conflict when the service type already exists', async () => {
      serviceRepository.save.mockRejectedValue(
        duplicateError('UQ_service_type'),
      );

      await expect(
        service.createService(createServiceInput),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('does not hide unrelated database errors', async () => {
      const databaseError = new Error('Database connection was lost');

      serviceRepository.save.mockRejectedValue(databaseError);

      await expect(
        service.createService(createServiceInput),
      ).rejects.toBe(databaseError);
    });
  });

  describe('addServiceToBiller', () => {
    it('associates a service with a biller and saves the offering details', async () => {
      billerServiceRepository.save.mockResolvedValue(savedBillerService);

      await expect(
        service.addServiceToBiller(addServiceInput),
      ).resolves.toEqual(savedBillerService);

      expect(getRepositoryMock).toHaveBeenCalledWith(BillerService);
      expect(billerServiceRepository.create).toHaveBeenCalledWith(
        addServiceInput,
      );
      expect(billerServiceRepository.save).toHaveBeenCalledWith(
        addServiceInput,
      );
    });

    it('rejects a negative minimum amount', async () => {
      await expect(
        service.addServiceToBiller({
          ...addServiceInput,
          minimumAmount: -1,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(billerServiceRepository.save).not.toHaveBeenCalled();
    });

    it('rejects a zero maximum amount', async () => {
      await expect(
        service.addServiceToBiller({
          ...addServiceInput,
          minimumAmount: 0,
          maximumAmount: 0,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(billerServiceRepository.save).not.toHaveBeenCalled();
    });

    it('rejects a maximum amount lower than the minimum amount', async () => {
      await expect(
        service.addServiceToBiller({
          ...addServiceInput,
          minimumAmount: 5000,
          maximumAmount: 1000,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(billerServiceRepository.save).not.toHaveBeenCalled();
    });

    it('reports a conflict when the biller-service pair already exists', async () => {
      billerServiceRepository.save.mockRejectedValue(
        duplicateError('UQ_biller_service_pair'),
      );

      await expect(
        service.addServiceToBiller(addServiceInput),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('does not hide unrelated database errors', async () => {
      const databaseError = new Error('Database connection was lost');

      billerServiceRepository.save.mockRejectedValue(databaseError);

      await expect(
        service.addServiceToBiller(addServiceInput),
      ).rejects.toBe(databaseError);
    });
  });
});