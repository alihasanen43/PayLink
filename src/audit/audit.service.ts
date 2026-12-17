import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuditLog } from './audit-log.entity';

export interface AuditActor {
  type: string;
  identifier: string;
  userId?: string | null;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async record(
    actor: AuditActor,
    action: string,
    reason: string,
    walletTransactionId: string,
    manager?: EntityManager,
  ): Promise<AuditLog> {
    if (!actor.type || !actor.identifier || !action || !reason) {
      throw new BadRequestException(
        'Audit actor, action, and reason are required',
      );
    }

    const persist = async (transactionManager: EntityManager) => {
      const repository = transactionManager.getRepository(AuditLog);
      return repository.save(
        repository.create({
          actorUserId: actor.userId ?? null,
          walletTransactionId,
          actorType: actor.type,
          actorIdentifier: actor.identifier,
          actionType: action,
          targetType: 'WALLET_TRANSACTION',
          targetId: walletTransactionId,
          reason,
        }),
      );
    };

    return manager
      ? persist(manager)
      : this.dataSource.transaction(persist);
  }
}
