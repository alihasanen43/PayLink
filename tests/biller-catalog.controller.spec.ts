import { BillerCatalogController } from '../src/biller-catalog/biller-catalog.controller';
import { BillerCatalogService } from '../src/biller-catalog/biller-catalog.service';

describe('BillerCatalogController', () => {
  let controller: BillerCatalogController;

  const catalogService = {
    createBiller: jest.fn(),
    createService: jest.fn(),
    addServiceToBiller: jest.fn(),
    createServiceInputField: jest.fn(),
    getServiceInputFields: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new BillerCatalogController(
      catalogService as unknown as BillerCatalogService,
    );
  });

  it('creates a biller through the catalog service', async () => {
    const input = {
      billerName: 'ElectroCo',
      protocol: 'REST',
      messageFormat: 'JSON',
      integrationVersion: 'v1',
      billerStatus: 'ACTIVE',
    };

    const result = { billerId: 'biller-1', ...input };
    catalogService.createBiller.mockResolvedValue(result);

    await expect(controller.createBiller(input)).resolves.toEqual(result);
    expect(catalogService.createBiller).toHaveBeenCalledWith(input);
  });

  it('creates a service through the catalog service', async () => {
    const input = {
      serviceName: 'Electricity',
      serviceType: 'ELECTRICITY',
      serviceStatus: 'ACTIVE',
    };

    const result = { serviceId: 'service-1', ...input };
    catalogService.createService.mockResolvedValue(result);

    await expect(controller.createService(input)).resolves.toEqual(result);
    expect(catalogService.createService).toHaveBeenCalledWith(input);
  });

  it('associates a service with the biller from the route parameter', async () => {
    const billerId = 'biller-1';

    const input = {
      serviceId: 'service-1',
      externalServiceCode: 'ELEC',
      supportsInquiry: true,
      minimumAmount: 10,
      maximumAmount: 5000,
      serviceStatus: 'ACTIVE',
    };

    const expected = { billerId, ...input };
    catalogService.addServiceToBiller.mockResolvedValue(expected);

    await expect(
      controller.addServiceToBiller(billerId, input),
    ).resolves.toEqual(expected);

    expect(catalogService.addServiceToBiller).toHaveBeenCalledWith(expected);
  });

  it('creates a service input field', async () => {
    const input = {
      billerServiceId: 'offering-1',
      fieldKey: 'accountNumber',
      fieldLabel: 'Account Number',
      dataType: 'STRING',
      isRequired: true,
      validationRule: '^[0-9]{10}$',
      displayOrder: 1,
    };

    const result = { inputFieldId: 'field-1', ...input };
    catalogService.createServiceInputField.mockResolvedValue(result);

    await expect(
      controller.createServiceInputField(input),
    ).resolves.toEqual(result);

    expect(catalogService.createServiceInputField).toHaveBeenCalledWith(input);
  });

  it('retrieves service input fields', async () => {
    const billerServiceId = 'offering-1';
    const result = [{ fieldKey: 'accountNumber', displayOrder: 1 }];

    catalogService.getServiceInputFields.mockResolvedValue(result);

    await expect(
      controller.getServiceInputFields(billerServiceId),
    ).resolves.toEqual(result);

    expect(catalogService.getServiceInputFields).toHaveBeenCalledWith(
      billerServiceId,
    );
  });
});