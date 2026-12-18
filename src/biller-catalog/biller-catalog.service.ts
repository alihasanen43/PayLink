import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  Injectable,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { isValidBillerServiceAmountRange } from './domain/biller-service.validation';
import { Biller } from './entities/biller.entity';
import { Service } from './entities/service.entity';
import { BillerService } from './entities/biller-service.entity';
import { ServiceInputField } from './entities/service-input-field.entity';

export interface CreateServiceInputFieldInput {
  billerServiceId: string;
  fieldKey: string;
  fieldLabel: string;
  dataType: string;
  isRequired: boolean;
  validationRule?: string | null;
  displayOrder: number;
}

export interface CreateBillerInput {
  billerName: string;
  protocol: string;
  messageFormat: string;
  integrationVersion: string;
  billerStatus: string;
}

export interface CreateServiceInput {
  serviceName: string;
  serviceType: string;
  serviceStatus: string;
}

export interface AddServiceToBillerInput {
  billerId: string;
  serviceId: string;
  externalServiceCode: string;
  supportsInquiry: boolean;
  minimumAmount: number;
  maximumAmount: number;
  serviceStatus: string;
}

export type UpdateBillerInput = Partial<
  Pick<
    Biller,
    'billerName' | 'protocol' | 'messageFormat' | 'integrationVersion'
  >
>;

export type UpdateServiceInput = Partial<
  Pick<Service, 'serviceName' | 'serviceType'>
>;

@Injectable()
export class BillerCatalogService {
  constructor(private readonly dataSource: DataSource) {}

  async createBiller(input: CreateBillerInput): Promise<Biller> {
    const repository = this.dataSource.getRepository(Biller);
    const biller = repository.create(input);

    return this.saveWithConflictHandling(() => repository.save(biller), 'UQ_biller_name', 'A biller with this name already exists',);
  }

  async createService(input: CreateServiceInput): Promise<Service> {
    const repository = this.dataSource.getRepository(Service);
    const service = repository.create(input);

    return this.saveWithConflictHandling(() => repository.save(service), 'UQ_service_type', 'A service with this type already exists',);
  }

  async addServiceToBiller(
    input: AddServiceToBillerInput,
  ): Promise<BillerService> {
    if (!isValidBillerServiceAmountRange(input.minimumAmount, input.maximumAmount,)) {
        throw new BadRequestException('Invalid service amount range',);
        }

    const repository = this.dataSource.getRepository(BillerService);
    const billerService = repository.create(input);

    return this.saveWithConflictHandling(() => repository.save(billerService), 'UQ_biller_service_pair', 'This service is already associated with this biller',);
  }
  private async saveWithConflictHandling<T>(
    save: () => Promise<T>,
    constraint: string,
    conflictMessage: string,
    ): Promise<T> {
    try {
        return await save();
    } catch (error: unknown) {
        if (this.isUniqueConstraintViolation(error, constraint)) {
        throw new ConflictException(conflictMessage);
        }

        throw error;
    }
   }

  async createServiceInputField(input: CreateServiceInputFieldInput,): Promise<ServiceInputField> {
    const repository = this.dataSource.getRepository(ServiceInputField);
    const inputField = repository.create(input);

    return repository.save(inputField);
    }

    async getServiceInputFields(billerServiceId: string,): Promise<ServiceInputField[]> {
    const repository = this.dataSource.getRepository(ServiceInputField);

    return repository.find({ where: { billerServiceId }, order: { displayOrder: 'ASC' }, });
    }

  private isUniqueConstraintViolation(error: unknown, constraint: string,): boolean {
    if (!(error instanceof QueryFailedError)) 
      return false;
    

    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };

    return (driverError.code === '23505' && driverError.constraint === constraint);
  }
  async listActiveBillers(): Promise<Biller[]> {
    return this.dataSource.getRepository(Biller).find({
        where: { billerStatus: 'ACTIVE' },
        order: { billerName: 'ASC' },
    });
   }
   async listActiveBillerServices(billerId: string,): Promise<BillerService[]> {
    return this.dataSource.getRepository(BillerService).find({
        where: {
        billerId,
        serviceStatus: 'ACTIVE',
        biller: { billerStatus: 'ACTIVE' },
        service: { serviceStatus: 'ACTIVE' },
        },
        relations: {
        biller: true,
        service: true,
        },
        order: {
        service: { serviceName: 'ASC' },
        },
    });
 }
    async updateBiller(billerId: string, input: UpdateBillerInput,): Promise<Biller> {
            const repository = this.dataSource.getRepository(Biller);
            const biller = await repository.findOneBy({ billerId });

            if(!biller) 
                throw new NotFoundException('Biller not found');
            

            Object.assign(biller, input);

            return this.saveWithConflictHandling(() => repository.save(biller), 'UQ_biller_name', 'A biller with this name already exists',);
        }

  async disableBiller(billerId: string): Promise<Biller> {
        const repository = this.dataSource.getRepository(Biller);
        const biller = await repository.findOneBy({ billerId });

        if(!biller) 
            throw new NotFoundException('Biller not found');
        

        biller.billerStatus = 'DISABLED';

        return repository.save(biller);
    }

    async updateService(serviceId: string, input: UpdateServiceInput,): Promise<Service> {
        const repository = this.dataSource.getRepository(Service);
        const service = await repository.findOneBy({ serviceId });

        if(!service) 
            throw new NotFoundException('Service not found');
        

        Object.assign(service, input);

        return this.saveWithConflictHandling(() => repository.save(service), 'UQ_service_type', 'A service with this type already exists',);
    }

    async disableService(serviceId: string): Promise<Service> {
        const repository = this.dataSource.getRepository(Service);
        const service = await repository.findOneBy({ serviceId });

        if(!service) 
            throw new NotFoundException('Service not found');
        

        service.serviceStatus = 'DISABLED';

        return repository.save(service);
    }
}