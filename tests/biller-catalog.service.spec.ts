import { ConflictException } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { Biller } from '../src/biller-catalog/entities/biller.entity';
import { BillerCatalogService } from '../src/biller-catalog/biller-catalog.service';

describe('BillerCatalogService', () => {
  const createBillerInput = {
    billerName: 'ElectroCo',
    protocol: 'REST',
    messageFormat: 'JSON',
    integrationVersion: 'v1',
    billerStatus: 'ACTIVE',
  };

  const savedBiller = {
    billerId: 'a2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    ...createBillerInput,
  };

  let service: BillerCatalogService;
  let dataSource: jest.Mocked<Pick<DataSource, 'getRepository'>>;
  let repository: {
    create: jest.Mock;
    save: jest.Mock;
  };

  beforeEach(() => {
    repository = {
      create: jest.fn((values: Partial<Biller>) => values as Biller),
      save: jest.fn(),
    };

    dataSource = {
      getRepository: jest.fn().mockReturnValue(repository),
    } as unknown as jest.Mocked<Pick<DataSource, 'getRepository'>>;

    service = new BillerCatalogService(dataSource as unknown as DataSource);
  });

  it('creates a biller using the catalog metadata and returns the saved record', async () => {
    repository.save.mockResolvedValue(savedBiller);

    await expect(service.createBiller(createBillerInput)).resolves.toEqual(
      savedBiller,
    );

    expect(dataSource.getRepository).toHaveBeenCalledWith(Biller);
    expect(repository.create).toHaveBeenCalledWith(createBillerInput);
    expect(repository.save).toHaveBeenCalledWith(createBillerInput);
  });

  it('reports a conflict when the biller name already exists', async () => {
    const driverError = Object.assign(new Error('duplicate key value'), {
      code: '23505',
      constraint: 'UQ_biller_name',
    });
    repository.save.mockRejectedValue(
      new QueryFailedError('INSERT INTO biller ...', [], driverError),
    );

    await expect(service.createBiller(createBillerInput)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('does not hide unrelated database errors', async () => {
    const databaseError = new Error('Database connection was lost');
    repository.save.mockRejectedValue(databaseError);

    await expect(service.createBiller(createBillerInput)).rejects.toBe(
      databaseError,
    );
  });
});
