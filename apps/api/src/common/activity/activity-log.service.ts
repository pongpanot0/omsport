import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TenantTx } from '../../database/prisma.service';
import { requireTenantContext } from '../tenant/tenant-context';

@Injectable()
export class ActivityLogService {
  async record(
    tx: TenantTx,
    input: {
      action: string;
      entityType: string;
      entityId?: string | null;
      summary: string;
      metadata?: Prisma.InputJsonValue;
      actorId?: string | null;
    },
  ) {
    const tenant = requireTenantContext();
    return tx.activityLog.create({
      data: {
        organizationId: tenant.organizationId,
        actorId: input.actorId ?? tenant.userId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        summary: input.summary,
        metadata: input.metadata ?? Prisma.JsonNull,
      },
    });
  }
}
