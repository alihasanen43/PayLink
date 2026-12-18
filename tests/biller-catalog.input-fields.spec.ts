import { DataSource } from 'typeorm';

import { ServiceInputField } from '../src/biller-catalog/entities/service-input-field.entity';
import { BillerCatalogService } from '../src/biller-catalog/biller-catalog.service';

describe('BillerCatalogService - Input Fields', () => {
  const createInputField = {
    billerServiceId: 'b2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    fieldKey: 'accountNumber',
    fieldLabel: 'Account Number',
    dataType: 'STRING',
    isRequired: true,
    validationRule: '^[0-9]{10}$',
    displayOrder: 1,
  };

  const savedInputField = {
    inputFieldId: 'c2f1b5b0-9fd5-4f86-96f4-12d433b2ed19',
    ...createInputField,
  };

  let service: BillerCatalogService;

  let repository: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
  };

  let getRepositoryMock: jest.Mock;

  beforeEach(() => {
    repository = {
      create: jest.fn((input) => input),
      save: jest.fn(),
      find: jest.fn(),
    };

    getRepositoryMock = jest.fn().mockReturnValue(repository);

    const dataSource = {
      getRepository: getRepositoryMock,
    } as unknown as DataSource;

    service = new BillerCatalogService(dataSource);
  });

  describe('createServiceInputField', () => {
    it('creates an input field with its catalog metadata', async () => {
      repository.save.mockResolvedValue(savedInputField);

      await expect(
        service.createServiceInputField(createInputField),
      ).resolves.toEqual(savedInputField);

      expect(getRepositoryMock).toHaveBeenCalledWith(ServiceInputField);
      expect(repository.create).toHaveBeenCalledWith(createInputField);
      expect(repository.save).toHaveBeenCalledWith(createInputField);
    });

    it('propagates database errors', async () => {
      const databaseError = new Error('Database connection was lost');

      repository.save.mockRejectedValue(databaseError);

      await expect(
        service.createServiceInputField(createInputField),
      ).rejects.toBe(databaseError);
    });
  });

  describe('getServiceInputFields', () => {
    it('returns input fields for a biller service ordered by display order', async () => {
      const fields = [
        { ...savedInputField, displayOrder: 1 },
        { ...savedInputField, inputFieldId: 'another-id', displayOrder: 2 },
      ];

      repository.find.mockResolvedValue(fields);

      await expect(
        service.getServiceInputFields(createInputField.billerServiceId),
      ).resolves.toEqual(fields);

      expect(getRepositoryMock).toHaveBeenCalledWith(ServiceInputField);

      expect(repository.find).toHaveBeenCalledWith({
        where: {
          billerServiceId: createInputField.billerServiceId,
        },
        order: {
          displayOrder: 'ASC',
        },
      });
    });
  });
});