import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuditLog } from './audit-log.entity';

export interface AuditActor {
  type: string;
  identifier: string;
  userId?: string | null;
}

export interface AuditTarget {
  type: string;
  id: string;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async record(
    actor: AuditActor,
    action: string,
    reason: string,
    walletTransactionId: string | null,
    manager?: EntityManager,
    target?: AuditTarget,
  ): Promise<AuditLog> {
    const targetId = target?.id ?? walletTransactionId;
    if (
      !actor.type ||
      !actor.identifier ||
      !action ||
      !reason ||
      !targetId ||
      (target !== undefined && !target.type)
    ) {
      throw new BadRequestException(
        'Audit actor, action, reason, and target are required',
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
          targetType: target?.type ?? 'WALLET_TRANSACTION',
          targetId,
          reason,
        }),
      );
    };

    return manager
      ? persist(manager)
      : this.dataSource.transaction(persist);
  }
}
