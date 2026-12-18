import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { Biller } from './entities/biller.entity';

export interface CreateBillerInput {
  billerName: string;
  protocol: string;
  messageFormat: string;
  integrationVersion: string;
  billerStatus: string;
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
      if (this.isDuplicateBillerName(error)) {
        throw new ConflictException(
          'A biller with this name already exists',
        );
      }

      throw error;
    }
  }

  private isDuplicateBillerName(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }

    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };

    return (
      driverError.code === '23505' &&
      driverError.constraint === 'UQ_biller_name'
    );
  }
}