import { BillerCatalogController } from '../src/biller-catalog/biller-catalog.controller';
import { BillerCatalogService } from '../src/biller-catalog/biller-catalog.service';

interface CatalogManagementController {
  listActiveBillers(): Promise<unknown>;
  listActiveBillerServices(billerId: string): Promise<unknown>;
  updateBiller(billerId: string, input: Record<string, unknown>): Promise<unknown>;
  disableBiller(billerId: string): Promise<unknown>;
  updateService(serviceId: string, input: Record<string, unknown>): Promise<unknown>;
  disableService(serviceId: string): Promise<unknown>;
}

describe('BillerCatalogController - Management', () => {
  let controller: CatalogManagementController;

  const catalogService = {
    listActiveBillers: jest.fn(),
    listActiveBillerServices: jest.fn(),
    updateBiller: jest.fn(),
    disableBiller: jest.fn(),
    updateService: jest.fn(),
    disableService: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    const instance = new BillerCatalogController(
      catalogService as unknown as BillerCatalogService,
    );

    controller = instance as unknown as CatalogManagementController;
  });

  it('lists active billers', async () => {
    const result = [{ billerId: 'biller-1', billerName: 'ElectroCo' }];
    catalogService.listActiveBillers.mockResolvedValue(result);

    await expect(controller.listActiveBillers()).resolves.toEqual(result);
    expect(catalogService.listActiveBillers).toHaveBeenCalledWith();
  });

  it('lists active services for a biller', async () => {
    const billerId = 'biller-1';
    const result = [{ serviceId: 'service-1' }];

    catalogService.listActiveBillerServices.mockResolvedValue(result);

    await expect(
      controller.listActiveBillerServices(billerId),
    ).resolves.toEqual(result);

    expect(catalogService.listActiveBillerServices)
      .toHaveBeenCalledWith(billerId);
  });

  it('updates a biller', async () => {
    const billerId = 'biller-1';
    const input = { billerName: 'ElectroCo Updated' };
    const result = { billerId, ...input };

    catalogService.updateBiller.mockResolvedValue(result);

    await expect(
      controller.updateBiller(billerId, input),
    ).resolves.toEqual(result);

    expect(catalogService.updateBiller)
      .toHaveBeenCalledWith(billerId, input);
  });

  it('disables a biller', async () => {
    const billerId = 'biller-1';
    const result = { billerId, billerStatus: 'DISABLED' };

    catalogService.disableBiller.mockResolvedValue(result);

    await expect(
      controller.disableBiller(billerId),
    ).resolves.toEqual(result);

    expect(catalogService.disableBiller)
      .toHaveBeenCalledWith(billerId);
  });

  it('updates a service', async () => {
    const serviceId = 'service-1';
    const input = { serviceName: 'Water Updated' };
    const result = { serviceId, ...input };

    catalogService.updateService.mockResolvedValue(result);

    await expect(
      controller.updateService(serviceId, input),
    ).resolves.toEqual(result);

    expect(catalogService.updateService)
      .toHaveBeenCalledWith(serviceId, input);
  });

  it('disables a service', async () => {
    const serviceId = 'service-1';
    const result = { serviceId, serviceStatus: 'DISABLED' };

    catalogService.disableService.mockResolvedValue(result);

    await expect(
      controller.disableService(serviceId),
    ).resolves.toEqual(result);

    expect(catalogService.disableService)
      .toHaveBeenCalledWith(serviceId);
  });
});