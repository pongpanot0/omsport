import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ListNotificationsQuerySchema,
  buildPaginationMeta,
  type ListNotificationsQuery,
} from '@repo/types';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import { OutboxService } from '../outbox/outbox.service';
import { PrismaService, type TenantTx } from '../../database/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  async list(rawQuery: unknown) {
    const query = ListNotificationsQuerySchema.parse(
      rawQuery,
    ) as ListNotificationsQuery;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const where: Prisma.NotificationWhereInput = {
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        ...(query.unreadOnly ? { isRead: false } : {}),
      };
      const [total, rows] = await Promise.all([
        tx.notification.count({ where }),
        tx.notification.findMany({
          where,
          orderBy: { createdAt: query.sortOrder },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return {
        data: rows.map((n) => this.serialize(n)),
        meta: buildPaginationMeta(total, query.page, query.pageSize),
      };
    });
  }

  async unreadCount() {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const count = await tx.notification.count({
        where: {
          organizationId: tenant.organizationId,
          userId: tenant.userId,
          isRead: false,
        },
      });
      return { count };
    });
  }

  async markRead(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.notification.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          userId: tenant.userId,
        },
      });
      if (!existing) throw new NotFoundException('Notification not found');
      const updated = await tx.notification.update({
        where: { id },
        data: { isRead: true, readAt: new Date() },
      });
      await this.outbox.enqueue(tx, {
        eventType: 'notification.updated',
        aggregateType: 'notification',
        aggregateId: updated.id,
        payload: {
          userIds: [tenant.userId],
          notification: this.serialize(updated),
        },
      });
      return this.serialize(updated);
    });
  }

  async markAllRead() {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      await tx.notification.updateMany({
        where: {
          organizationId: tenant.organizationId,
          userId: tenant.userId,
          isRead: false,
        },
        data: { isRead: true, readAt: new Date() },
      });
      await this.outbox.enqueue(tx, {
        eventType: 'notification.updated',
        aggregateType: 'notification',
        aggregateId: tenant.userId,
        payload: {
          userIds: [tenant.userId],
          allRead: true,
        },
      });
      return { ok: true };
    });
  }

  /** Create notifications and enqueue realtime events inside an existing tenant tx. */
  async notifyUsers(
    tx: TenantTx,
    input: {
      userIds: string[];
      type: string;
      title: string;
      body: string;
      entityType?: string;
      entityId?: string;
      dedupeKey?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const tenant = requireTenantContext();
    const uniqueIds = [...new Set(input.userIds)];
    const created = [];

    for (const userId of uniqueIds) {
      if (input.dedupeKey) {
        const existing = await tx.notification.findFirst({
          where: {
            organizationId: tenant.organizationId,
            userId,
            dedupeKey: input.dedupeKey,
          },
        });
        if (existing) {
          created.push(existing);
          continue;
        }
      }

      const row = await tx.notification.create({
        data: {
          organizationId: tenant.organizationId,
          userId,
          type: input.type,
          title: input.title,
          body: input.body,
          entityType: input.entityType ?? null,
          entityId: input.entityId ?? null,
          dedupeKey: input.dedupeKey ?? null,
          metadata: (input.metadata ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        },
      });
      created.push(row);

      await this.outbox.enqueue(tx, {
        eventType: 'notification.created',
        aggregateType: 'notification',
        aggregateId: row.id,
        payload: {
          userIds: [userId],
          notification: this.serialize(row),
        },
      });
    }

    return created.map((n) => this.serialize(n));
  }

  private serialize(n: {
    id: string;
    organizationId: string;
    userId: string;
    type: string;
    title: string;
    body: string;
    entityType: string | null;
    entityId: string | null;
    isRead: boolean;
    readAt: Date | null;
    metadata: unknown;
    createdAt: Date;
  }) {
    return {
      id: n.id,
      organizationId: n.organizationId,
      userId: n.userId,
      type: n.type,
      title: n.title,
      body: n.body,
      entityType: n.entityType,
      entityId: n.entityId,
      isRead: n.isRead,
      readAt: n.readAt,
      metadata: (n.metadata as Record<string, unknown> | null) ?? null,
      createdAt: n.createdAt,
    };
  }
}
