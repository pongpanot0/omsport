import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CreateCustomerNoteSchema,
  CreateCustomerSchema,
  ListCustomersQuerySchema,
  UpdateCustomerSchema,
  buildPaginationMeta,
  type CreateCustomerInput,
  type CreateCustomerNoteInput,
  type ListCustomersQuery,
  type UpdateCustomerInput,
} from '@repo/types';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import {
  assertBranchAccess,
  resolveAccessibleBranchIds,
} from '../../common/tenant/access';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
  ) {}

  async list(rawQuery: unknown) {
    const query = ListCustomersQuerySchema.parse(rawQuery) as ListCustomersQuery;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      const where = {
        organizationId: tenant.organizationId,
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.customerType ? { customerType: query.customerType } : {}),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(accessible
          ? {
              OR: [
                { branchId: null },
                { branchId: { in: accessible } },
              ],
            }
          : {}),
        ...(query.search
          ? {
              AND: [
                {
                  OR: [
                    {
                      name: {
                        contains: query.search,
                        mode: 'insensitive' as const,
                      },
                    },
                    {
                      companyName: {
                        contains: query.search,
                        mode: 'insensitive' as const,
                      },
                    },
                    {
                      email: {
                        contains: query.search,
                        mode: 'insensitive' as const,
                      },
                    },
                    {
                      customerCode: {
                        contains: query.search,
                        mode: 'insensitive' as const,
                      },
                    },
                    {
                      phone: {
                        contains: query.search,
                        mode: 'insensitive' as const,
                      },
                    },
                  ],
                },
              ],
            }
          : {}),
      };

      const [total, data] = await Promise.all([
        tx.customer.count({ where }),
        tx.customer.findMany({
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
      const customer = await tx.customer.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (
        !customer ||
        (customer.branchId &&
          !assertBranchAccess(accessible, customer.branchId))
      ) {
        throw new NotFoundException('Customer not found');
      }
      return customer;
    });
  }

  async create(raw: unknown) {
    const input = CreateCustomerSchema.parse(raw) as CreateCustomerInput;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      if (input.branchId) {
        const accessible = await resolveAccessibleBranchIds(tx, tenant);
        const branch = await tx.branch.findFirst({
          where: {
            id: input.branchId,
            organizationId: tenant.organizationId,
            isActive: true,
          },
        });
        if (!branch || !assertBranchAccess(accessible, branch.id)) {
          throw new NotFoundException('Branch not found');
        }
      }

      const customerCode =
        input.customerCode?.trim() ||
        (await this.nextCustomerCode(tx, tenant.organizationId));

      const clash = await tx.customer.findFirst({
        where: {
          organizationId: tenant.organizationId,
          customerCode,
        },
      });
      if (clash) {
        throw new ConflictException(
          `Customer code "${customerCode}" already exists`,
        );
      }

      const customer = await tx.customer.create({
        data: {
          organizationId: tenant.organizationId,
          customerCode,
          name: input.name,
          companyName: input.companyName ?? null,
          email: input.email ?? null,
          phone: input.phone ?? null,
          address: input.address ?? null,
          taxId: input.taxId ?? null,
          customerType: input.customerType,
          status: input.status,
          branchId: input.branchId ?? null,
        },
      });

      await this.activity.record(tx, {
        action: 'customer.created',
        entityType: 'customer',
        entityId: customer.id,
        summary: `Created customer ${customer.name} (${customer.customerCode})`,
      });

      return customer;
    });
  }

  async update(id: string, raw: unknown) {
    const input = UpdateCustomerSchema.parse(raw) as UpdateCustomerInput;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.customer.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (!existing) {
        throw new NotFoundException('Customer not found');
      }

      if (input.branchId) {
        const accessible = await resolveAccessibleBranchIds(tx, tenant);
        const branch = await tx.branch.findFirst({
          where: {
            id: input.branchId,
            organizationId: tenant.organizationId,
          },
        });
        if (!branch || !assertBranchAccess(accessible, branch.id)) {
          throw new NotFoundException('Branch not found');
        }
      }

      if (input.customerCode && input.customerCode !== existing.customerCode) {
        const clash = await tx.customer.findFirst({
          where: {
            organizationId: tenant.organizationId,
            customerCode: input.customerCode,
            NOT: { id },
          },
        });
        if (clash) {
          throw new ConflictException(
            `Customer code "${input.customerCode}" already exists`,
          );
        }
      }

      const customer = await tx.customer.update({
        where: { id },
        data: {
          customerCode: input.customerCode,
          name: input.name,
          companyName: input.companyName,
          email: input.email,
          phone: input.phone,
          address: input.address,
          taxId: input.taxId,
          customerType: input.customerType,
          status: input.status,
          branchId: input.branchId,
        },
      });

      await this.activity.record(tx, {
        action: 'customer.updated',
        entityType: 'customer',
        entityId: customer.id,
        summary: `Updated customer information for ${customer.name}`,
      });

      return customer;
    });
  }

  async softDelete(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.customer.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (!existing) {
        throw new NotFoundException('Customer not found');
      }

      const customer = await tx.customer.update({
        where: { id },
        data: { deletedAt: new Date(), status: 'INACTIVE' },
      });

      await this.activity.record(tx, {
        action: 'customer.deleted',
        entityType: 'customer',
        entityId: id,
        summary: `Archived customer ${existing.name}`,
      });

      return customer;
    });
  }

  async listOrders(customerId: string, rawQuery: unknown) {
    await this.getById(customerId);
    const query = ListCustomersQuerySchema.pick({
      page: true,
      pageSize: true,
      sortOrder: true,
    }).parse(rawQuery);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const where = {
        organizationId: tenant.organizationId,
        customerId,
      };
      const [total, data] = await Promise.all([
        tx.order.count({ where }),
        tx.order.findMany({
          where,
          include: {
            branch: { select: { id: true, name: true, code: true } },
          },
          orderBy: { createdAt: query.sortOrder },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);

      return {
        data: data.map((order) => ({
          ...order,
          subtotal: order.subtotal.toFixed(2),
          discountAmount: order.discountAmount.toFixed(2),
          taxRate: order.taxRate.toFixed(2),
          taxAmount: order.taxAmount.toFixed(2),
          total: order.total.toFixed(2),
        })),
        meta: buildPaginationMeta(total, query.page, query.pageSize),
      };
    });
  }

  async listNotes(customerId: string) {
    await this.getById(customerId);
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      return tx.customerNote.findMany({
        where: {
          organizationId: tenant.organizationId,
          customerId,
        },
        include: {
          author: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    });
  }

  async addNote(customerId: string, raw: unknown) {
    const input = CreateCustomerNoteSchema.parse(raw) as CreateCustomerNoteInput;
    await this.getById(customerId);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const note = await tx.customerNote.create({
        data: {
          organizationId: tenant.organizationId,
          customerId,
          authorId: tenant.userId,
          body: input.body,
        },
        include: {
          author: { select: { id: true, firstName: true, lastName: true } },
        },
      });

      await this.activity.record(tx, {
        action: 'customer.note_added',
        entityType: 'customer',
        entityId: customerId,
        summary: 'Added a customer note',
      });

      return note;
    });
  }

  async listActivity(customerId: string) {
    await this.getById(customerId);
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      return tx.activityLog.findMany({
        where: {
          organizationId: tenant.organizationId,
          entityType: 'customer',
          entityId: customerId,
        },
        include: {
          actor: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    });
  }

  private async nextCustomerCode(
    tx: {
      customer: {
        count: (args: { where: { organizationId: string } }) => Promise<number>;
      };
    },
    organizationId: string,
  ) {
    const count = await tx.customer.count({ where: { organizationId } });
    return `CUS-${String(count + 1).padStart(5, '0')}`;
  }
}
