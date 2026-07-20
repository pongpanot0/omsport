import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CreateBranchSchema,
  ListBranchesQuerySchema,
  UpdateBranchSchema,
  buildPaginationMeta,
  type CreateBranchInput,
  type ListBranchesQuery,
  type UpdateBranchInput,
} from '@repo/types';
import { PrismaService } from '../../database/prisma.service';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import {
  assertBranchAccess,
  resolveAccessibleBranchIds,
} from '../../common/tenant/access';
import { ActivityLogService } from '../../common/activity/activity-log.service';

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
  ) {}

  async list(rawQuery: unknown) {
    const query = ListBranchesQuerySchema.parse(rawQuery);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      const where = {
        organizationId: tenant.organizationId,
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
        ...(accessible ? { id: { in: accessible } } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' as const } },
                { code: { contains: query.search, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      };

      const [total, data] = await Promise.all([
        tx.branch.count({ where }),
        tx.branch.findMany({
          where,
          orderBy: { [query.sortBy]: query.sortOrder },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);

      return {
        data,
        meta: buildPaginationMeta(total, query.page, query.pageSize),
      };
    });
  }

  async getById(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      const branch = await tx.branch.findFirst({
        where: { id, organizationId: tenant.organizationId },
      });
      if (!branch || !assertBranchAccess(accessible, branch.id)) {
        throw new NotFoundException('Branch not found');
      }
      return branch;
    });
  }

  async create(raw: unknown) {
    const input = CreateBranchSchema.parse(raw) as CreateBranchInput;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.branch.findFirst({
        where: {
          organizationId: tenant.organizationId,
          code: input.code,
        },
      });
      if (existing) {
        throw new ConflictException(`Branch code "${input.code}" already exists`);
      }

      const branch = await tx.branch.create({
        data: {
          organizationId: tenant.organizationId,
          name: input.name,
          code: input.code,
          address: input.address,
          city: input.city,
          phone: input.phone,
        },
      });

      await this.activity.record(tx, {
        action: 'branch.created',
        entityType: 'branch',
        entityId: branch.id,
        summary: `Created branch ${branch.name} (${branch.code})`,
      });

      return branch;
    });
  }

  async update(id: string, raw: unknown) {
    const input = UpdateBranchSchema.parse(raw) as UpdateBranchInput;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.branch.findFirst({
        where: { id, organizationId: tenant.organizationId },
      });
      if (!existing) {
        throw new NotFoundException('Branch not found');
      }

      if (input.code && input.code !== existing.code) {
        const clash = await tx.branch.findFirst({
          where: {
            organizationId: tenant.organizationId,
            code: input.code,
            NOT: { id },
          },
        });
        if (clash) {
          throw new ConflictException(`Branch code "${input.code}" already exists`);
        }
      }

      const branch = await tx.branch.update({
        where: { id },
        data: {
          name: input.name,
          code: input.code,
          address: input.address,
          city: input.city,
          phone: input.phone,
          isActive: input.isActive,
        },
      });

      await this.activity.record(tx, {
        action: 'branch.updated',
        entityType: 'branch',
        entityId: branch.id,
        summary: `Updated branch ${branch.name}`,
      });

      return branch;
    });
  }

  async remove(id: string) {
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.branch.findFirst({
        where: { id, organizationId: tenant.organizationId },
      });
      if (!existing) {
        throw new NotFoundException('Branch not found');
      }

      const [orderCount, inventoryCount] = await Promise.all([
        tx.order.count({ where: { branchId: id } }),
        tx.inventory.count({ where: { branchId: id } }),
      ]);

      if (orderCount > 0 || inventoryCount > 0) {
        const branch = await tx.branch.update({
          where: { id },
          data: { isActive: false },
        });
        await this.activity.record(tx, {
          action: 'branch.deactivated',
          entityType: 'branch',
          entityId: id,
          summary: `Deactivated branch ${branch.name} (referenced by existing records)`,
        });
        return branch;
      }

      await tx.branch.delete({ where: { id } });
      await this.activity.record(tx, {
        action: 'branch.deleted',
        entityType: 'branch',
        entityId: id,
        summary: `Deleted branch ${existing.name}`,
      });
      return { id, deleted: true };
    });
  }
}
