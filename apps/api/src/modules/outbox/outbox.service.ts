import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TenantTx } from '../../database/prisma.service';
import { requireTenantContext } from '../../common/tenant/tenant-context';

@Injectable()
export class OutboxService {
  async enqueue(
    tx: TenantTx,
    input: {
      eventType: string;
      eventVersion?: number;
      aggregateType: string;
      aggregateId: string;
      payload: Record<string, unknown>;
      availableAt?: Date;
    },
  ) {
    const tenant = requireTenantContext();
    return tx.outboxEvent.create({
      data: {
        organizationId: tenant.organizationId,
        eventType: input.eventType,
        eventVersion: input.eventVersion ?? 1,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        payload: input.payload as Prisma.InputJsonValue,
        availableAt: input.availableAt ?? new Date(),
      },
    });
  }
}
