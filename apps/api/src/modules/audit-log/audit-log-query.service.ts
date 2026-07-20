import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  ListAuditLogsQuerySchema,
  buildPaginationMeta,
  type ListAuditLogsQuery,
} from '@repo/types';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class AuditLogQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(rawQuery: unknown) {
    const query = ListAuditLogsQuerySchema.parse(
      rawQuery,
    ) as ListAuditLogsQuery;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const where: Prisma.AuditLogWhereInput = {
        organizationId: tenant.organizationId,
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.entityId ? { entityId: query.entityId } : {}),
        ...(query.userId ? { userId: query.userId } : {}),
        ...(query.action ? { action: query.action } : {}),
        ...(query.from || query.to
          ? {
              createdAt: {
                ...(query.from ? { gte: query.from } : {}),
                ...(query.to ? { lte: query.to } : {}),
              },
            }
          : {}),
        ...(query.search
          ? {
              OR: [
                { action: { contains: query.search, mode: 'insensitive' } },
                {
                  entityType: { contains: query.search, mode: 'insensitive' },
                },
              ],
            }
          : {}),
      };

      const [total, rows] = await Promise.all([
        tx.auditLog.count({ where }),
        tx.auditLog.findMany({
          where,
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
          orderBy: { [query.sortBy]: query.sortOrder },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);

      return {
        data: rows,
        meta: buildPaginationMeta(total, query.page, query.pageSize),
      };
    });
  }
}
