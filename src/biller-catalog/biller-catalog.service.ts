import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

import { Biller } from './entities/biller.entity';
import { Service } from './entities/service.entity';
import { BillerService } from './entities/biller-service.entity';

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

@Injectable()
export class BillerCatalogService {
  constructor(private readonly dataSource: DataSource) {}

  async createBiller(input: CreateBillerInput): Promise<Biller> {
    const repository = this.dataSource.getRepository(Biller);
    const biller = repository.create(input);

    try {
      return await repository.save(biller);
    } catch (error: unknown) {
      if (this.isUniqueConstraintViolation(error, 'UQ_biller_name')) {
        throw new ConflictException(
          'A biller with this name already exists',
        );
      }

      throw error;
    }
  }

  async createService(input: CreateServiceInput): Promise<Service> {
    const repository = this.dataSource.getRepository(Service);
    const service = repository.create(input);

    try {
      return await repository.save(service);
    } catch (error: unknown) {
      if (this.isUniqueConstraintViolation(error, 'UQ_service_type')) {
        throw new ConflictException(
          'A service with this type already exists',
        );
      }

      throw error;
    }
  }

  async addServiceToBiller(
    input: AddServiceToBillerInput,
  ): Promise<BillerService> {
    this.validateAmountRange(
      input.minimumAmount,
      input.maximumAmount,
    );

    const repository = this.dataSource.getRepository(BillerService);
    const billerService = repository.create(input);

    try {
      return await repository.save(billerService);
    } catch (error: unknown) {
      if (
        this.isUniqueConstraintViolation(
          error,
          'UQ_biller_service_pair',
        )
      ) {
        throw new ConflictException(
          'This service is already associated with this biller',
        );
      }

      throw error;
    }
  }

  private validateAmountRange(
    minimumAmount: number,
    maximumAmount: number,
  ): void {
    if (
      !Number.isFinite(minimumAmount) ||
      !Number.isFinite(maximumAmount) ||
      minimumAmount < 0 ||
      maximumAmount <= 0 ||
      maximumAmount < minimumAmount
    ) {
      throw new BadRequestException(
        'Invalid service amount range',
      );
    }
  }

  private isUniqueConstraintViolation(
    error: unknown,
    constraint: string,
  ): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }

    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };

    return (
      driverError.code === '23505' &&
      driverError.constraint === constraint
    );
  }
}