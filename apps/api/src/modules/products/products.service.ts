import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  AdjustInventorySchema,
  CreateCategorySchema,
  CreateProductSchema,
  ListProductsQuerySchema,
  UpdateCategorySchema,
  UpdateProductSchema,
  buildPaginationMeta,
  type AdjustInventoryInput,
  type CreateCategoryInput,
  type CreateProductInput,
  type ListProductsQuery,
  type UpdateCategoryInput,
  type UpdateProductInput,
} from '@repo/types';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import {
  assertBranchAccess,
  canAdjustInventory,
  canManageCatalog,
  resolveAccessibleBranchIds,
} from '../../common/tenant/access';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import { toDecimalString } from '../../common/utils/money';
import { PrismaService, type TenantTx } from '../../database/prisma.service';
import { snapshotCategory, snapshotProduct } from './catalog-snapshot';
import {
  parseInventoryImportCsv,
  validateImportedQuantity,
  validateImportedReorderLevel,
} from './inventory-import';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly audit: AuditLogService,
  ) {}

  async listCategories() {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      return tx.category.findMany({
        where: {
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
        orderBy: { name: 'asc' },
      });
    });
  }

  async createCategory(raw: unknown) {
    const input = CreateCategorySchema.parse(raw) as CreateCategoryInput;
    this.assertCatalogWrite();
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const clash = await tx.category.findFirst({
        where: {
          organizationId: tenant.organizationId,
          name: input.name,
          deletedAt: null,
        },
      });
      if (clash) {
        throw new ConflictException(`Category "${input.name}" already exists`);
      }

      const category = await tx.category.create({
        data: {
          organizationId: tenant.organizationId,
          name: input.name,
          description: input.description ?? null,
          parentId: input.parentId ?? null,
        },
      });

      await this.recordCatalogChange(tx, {
        action: 'category.created',
        entityType: 'category',
        entityId: category.id,
        summary: `Created category ${category.name}`,
        after: snapshotCategory(category),
      });

      return category;
    });
  }

  async updateCategory(id: string, raw: unknown) {
    const input = UpdateCategorySchema.parse(raw) as UpdateCategoryInput;
    this.assertCatalogWrite();
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.category.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (!existing) throw new NotFoundException('Category not found');
      const before = snapshotCategory(existing);

      const category = await tx.category.update({
        where: { id },
        data: {
          name: input.name,
          description: input.description,
          parentId: input.parentId,
        },
      });

      await this.recordCatalogChange(tx, {
        action: 'category.updated',
        entityType: 'category',
        entityId: id,
        summary: `Updated category ${category.name}`,
        before,
        after: snapshotCategory(category),
      });

      return category;
    });
  }

  async softDeleteCategory(id: string) {
    this.assertCatalogWrite();
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.category.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (!existing) throw new NotFoundException('Category not found');
      const before = snapshotCategory(existing);

      const category = await tx.category.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await this.recordCatalogChange(tx, {
        action: 'category.deleted',
        entityType: 'category',
        entityId: id,
        summary: `Archived category ${existing.name}`,
        before,
        after: snapshotCategory(category),
      });

      return category;
    });
  }

  async list(rawQuery: unknown) {
    const query = ListProductsQuerySchema.parse(rawQuery) as ListProductsQuery;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const where = {
        organizationId: tenant.organizationId,
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' as const } },
                { sku: { contains: query.search, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      };

      const [total, rows] = await Promise.all([
        tx.product.count({ where }),
        tx.product.findMany({
          where,
          include: {
            category: { select: { id: true, name: true } },
            inventories: {
              select: { quantityOnHand: true, reservedQuantity: true },
            },
          },
          orderBy: { [query.sortBy]: query.sortOrder },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);

      return {
        data: rows.map((product) => this.serializeProduct(product)),
        meta: buildPaginationMeta(total, query.page, query.pageSize),
      };
    });
  }

  async getById(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const product = await tx.product.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
        include: {
          category: { select: { id: true, name: true } },
          images: { orderBy: { position: 'asc' } },
          inventories: {
            include: {
              branch: { select: { id: true, name: true, code: true } },
            },
          },
        },
      });
      if (!product) throw new NotFoundException('Product not found');

      return {
        ...this.serializeProduct(product),
        images: product.images,
        inventories: product.inventories.map((inv) => ({
          id: inv.id,
          organizationId: inv.organizationId,
          productId: inv.productId,
          branchId: inv.branchId,
          quantityOnHand: inv.quantityOnHand,
          reservedQuantity: inv.reservedQuantity,
          availableQuantity: inv.quantityOnHand - inv.reservedQuantity,
          reorderLevel: inv.reorderLevel,
          updatedAt: inv.updatedAt,
          branch: inv.branch,
        })),
      };
    });
  }

  async listActivity(productId: string) {
    await this.getById(productId);
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      return tx.activityLog.findMany({
        where: {
          organizationId: tenant.organizationId,
          entityType: 'product',
          entityId: productId,
        },
        include: {
          actor: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    });
  }

  async create(raw: unknown) {
    const input = CreateProductSchema.parse(raw) as CreateProductInput;
    this.assertCatalogWrite();
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const clash = await tx.product.findFirst({
        where: {
          organizationId: tenant.organizationId,
          sku: input.sku,
        },
      });
      if (clash) {
        throw new ConflictException(`SKU "${input.sku}" already exists`);
      }

      if (input.categoryId) {
        const category = await tx.category.findFirst({
          where: {
            id: input.categoryId,
            organizationId: tenant.organizationId,
            deletedAt: null,
          },
        });
        if (!category) throw new NotFoundException('Category not found');
      }

      const product = await tx.product.create({
        data: {
          organizationId: tenant.organizationId,
          sku: input.sku,
          name: input.name,
          description: input.description ?? null,
          categoryId: input.categoryId ?? null,
          unit: input.unit,
          costPrice: input.costPrice,
          sellPrice: input.sellPrice,
          imageUrl: input.imageUrl ?? null,
          status: input.status,
        },
        include: {
          category: { select: { id: true, name: true } },
          inventories: true,
        },
      });

      await this.recordCatalogChange(tx, {
        action: 'product.created',
        entityType: 'product',
        entityId: product.id,
        summary: `Created product ${product.name} (${product.sku})`,
        after: snapshotProduct(product),
      });

      return this.serializeProduct(product);
    });
  }

  async update(id: string, raw: unknown) {
    const input = UpdateProductSchema.parse(raw) as UpdateProductInput;
    this.assertCatalogWrite();
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.product.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (!existing) throw new NotFoundException('Product not found');
      const before = snapshotProduct(existing);

      if (input.sku && input.sku !== existing.sku) {
        const clash = await tx.product.findFirst({
          where: {
            organizationId: tenant.organizationId,
            sku: input.sku,
            NOT: { id },
          },
        });
        if (clash) {
          throw new ConflictException(`SKU "${input.sku}" already exists`);
        }
      }

      const product = await tx.product.update({
        where: { id },
        data: {
          sku: input.sku,
          name: input.name,
          description: input.description,
          categoryId: input.categoryId,
          unit: input.unit,
          costPrice: input.costPrice,
          sellPrice: input.sellPrice,
          imageUrl: input.imageUrl,
          status: input.status,
        },
        include: {
          category: { select: { id: true, name: true } },
          inventories: true,
        },
      });

      await this.recordCatalogChange(tx, {
        action: 'product.updated',
        entityType: 'product',
        entityId: id,
        summary: `Updated product ${product.name}`,
        before,
        after: snapshotProduct(product),
      });

      return this.serializeProduct(product);
    });
  }

  async softDelete(id: string) {
    this.assertCatalogWrite();
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.product.findFirst({
        where: {
          id,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (!existing) throw new NotFoundException('Product not found');
      const before = snapshotProduct(existing);

      const product = await tx.product.update({
        where: { id },
        data: { deletedAt: new Date(), status: 'ARCHIVED' },
        include: {
          category: { select: { id: true, name: true } },
          inventories: true,
        },
      });

      await this.recordCatalogChange(tx, {
        action: 'product.deleted',
        entityType: 'product',
        entityId: id,
        summary: `Archived product ${existing.name}`,
        before,
        after: snapshotProduct(product),
      });

      return this.serializeProduct(product);
    });
  }

  async listRelatedOrders(productId: string, rawQuery: unknown) {
    await this.getById(productId);
    const query = ListProductsQuerySchema.pick({
      page: true,
      pageSize: true,
      sortOrder: true,
    }).parse(rawQuery);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const where = {
        organizationId: tenant.organizationId,
        items: { some: { productId } },
      };
      const [total, data] = await Promise.all([
        tx.order.count({ where }),
        tx.order.findMany({
          where,
          include: {
            customer: {
              select: { id: true, name: true, customerCode: true },
            },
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

  async listInventory(productId?: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      const rows = await tx.inventory.findMany({
        where: {
          organizationId: tenant.organizationId,
          ...(productId ? { productId } : {}),
          ...(accessible ? { branchId: { in: accessible } } : {}),
        },
        include: {
          branch: { select: { id: true, name: true, code: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
        orderBy: { updatedAt: 'desc' },
      });

      return rows.map((inv) => ({
        id: inv.id,
        organizationId: inv.organizationId,
        productId: inv.productId,
        branchId: inv.branchId,
        quantityOnHand: inv.quantityOnHand,
        reservedQuantity: inv.reservedQuantity,
        availableQuantity: inv.quantityOnHand - inv.reservedQuantity,
        reorderLevel: inv.reorderLevel,
        updatedAt: inv.updatedAt,
        branch: inv.branch,
        product: inv.product,
      }));
    });
  }

  async adjustInventory(
    productId: string,
    branchId: string,
    raw: unknown,
  ) {
    const input = AdjustInventorySchema.parse(raw) as AdjustInventoryInput;
    const tenant = requireTenantContext();
    if (!canAdjustInventory(tenant.role)) {
      throw new ForbiddenException('Insufficient permissions to adjust stock');
    }

    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      if (!assertBranchAccess(accessible, branchId)) {
        throw new NotFoundException('Branch not found');
      }

      const product = await tx.product.findFirst({
        where: {
          id: productId,
          organizationId: tenant.organizationId,
          deletedAt: null,
        },
      });
      if (!product) throw new NotFoundException('Product not found');

      const branch = await tx.branch.findFirst({
        where: {
          id: branchId,
          organizationId: tenant.organizationId,
        },
      });
      if (!branch) throw new NotFoundException('Branch not found');

      let inventory = await tx.inventory.findUnique({
        where: {
          productId_branchId: { productId, branchId },
        },
      });

      if (!inventory) {
        inventory = await tx.inventory.create({
          data: {
            organizationId: tenant.organizationId,
            productId,
            branchId,
            quantityOnHand: 0,
            reservedQuantity: 0,
            reorderLevel: input.reorderLevel ?? 0,
          },
        });
      }

      const quantityBefore = inventory.quantityOnHand;
      const quantityAfter = quantityBefore + input.quantityDelta;
      if (quantityAfter < inventory.reservedQuantity) {
        throw new ConflictException(
          'Adjustment would leave on-hand below reserved quantity',
        );
      }

      const updated = await tx.inventory.update({
        where: { id: inventory.id },
        data: {
          quantityOnHand: quantityAfter,
          reorderLevel: input.reorderLevel ?? inventory.reorderLevel,
        },
        include: {
          branch: { select: { id: true, name: true, code: true } },
        },
      });

      await tx.inventoryMovement.create({
        data: {
          organizationId: tenant.organizationId,
          productId,
          branchId,
          type: 'ADJUSTMENT',
          quantity: input.quantityDelta,
          quantityBefore,
          quantityAfter,
          reservedBefore: inventory.reservedQuantity,
          reservedAfter: inventory.reservedQuantity,
          reason: input.reason,
          createdById: tenant.userId,
        },
      });

      await this.activity.record(tx, {
        action: 'inventory.adjusted',
        entityType: 'product',
        entityId: productId,
        summary: `Adjusted stock for ${product.name} at ${branch.name} by ${input.quantityDelta}`,
        metadata: { branchId, quantityDelta: input.quantityDelta },
      });

      return {
        id: updated.id,
        organizationId: updated.organizationId,
        productId: updated.productId,
        branchId: updated.branchId,
        quantityOnHand: updated.quantityOnHand,
        reservedQuantity: updated.reservedQuantity,
        availableQuantity:
          updated.quantityOnHand - updated.reservedQuantity,
        reorderLevel: updated.reorderLevel,
        updatedAt: updated.updatedAt,
        branch: updated.branch,
      };
    });
  }

  async importInventoryCsv(csv: string) {
    const tenant = requireTenantContext();
    if (!canAdjustInventory(tenant.role)) {
      throw new ForbiddenException('Insufficient permissions to adjust stock');
    }

    let rows;
    try {
      rows = parseInventoryImportCsv(csv);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid inventory CSV',
      );
    }

    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      const [products, branches] = await Promise.all([
        tx.product.findMany({
          where: {
            organizationId: tenant.organizationId,
            deletedAt: null,
            sku: { in: [...new Set(rows.map((row) => row.sku).filter((s): s is string => !!s))] },
          },
          select: { id: true, sku: true, name: true },
        }),
        tx.branch.findMany({
          where: {
            organizationId: tenant.organizationId,
            code: { in: [...new Set(rows.map((row) => row.branchCode).filter((c): c is string => !!c))] },
          },
          select: { id: true, code: true, name: true },
        }),
      ]);
      const productsBySku = new Map(products.map((product) => [product.sku, product]));
      const branchesByCode = new Map(branches.map((branch) => [branch.code, branch]));
      const failures: Array<{
        row: number;
        sku?: string;
        branchCode?: string;
        reason: string;
      }> = [];
      let successCount = 0;

      for (const row of rows) {
        if (!row.sku || !row.branchCode) {
          failures.push({
            row: row.row,
            sku: row.sku || undefined,
            branchCode: row.branchCode || undefined,
            reason: 'SKU and branch code are required',
          });
          continue;
        }

        const product = productsBySku.get(row.sku);
        if (!product) {
          failures.push({
            row: row.row,
            sku: row.sku,
            branchCode: row.branchCode,
            reason: 'Product not found',
          });
          continue;
        }
        const branch = branchesByCode.get(row.branchCode);
        if (!branch || !assertBranchAccess(accessible, branch.id)) {
          failures.push({
            row: row.row,
            sku: row.sku,
            branchCode: row.branchCode,
            reason: 'Branch not found or not accessible',
          });
          continue;
        }
        const reorderError = validateImportedReorderLevel(row.reorderLevel);
        if (reorderError) {
          failures.push({
            row: row.row,
            sku: row.sku,
            branchCode: row.branchCode,
            reason: reorderError,
          });
          continue;
        }

        const existing = await tx.inventory.findUnique({
          where: {
            productId_branchId: {
              productId: product.id,
              branchId: branch.id,
            },
          },
        });
        const quantityError = validateImportedQuantity(
          row.quantityOnHand,
          existing?.reservedQuantity ?? 0,
        );
        if (quantityError) {
          failures.push({
            row: row.row,
            sku: row.sku,
            branchCode: row.branchCode,
            reason: quantityError,
          });
          continue;
        }

        const inventory = await tx.inventory.upsert({
          where: {
            productId_branchId: {
              productId: product.id,
              branchId: branch.id,
            },
          },
          create: {
            organizationId: tenant.organizationId,
            productId: product.id,
            branchId: branch.id,
            quantityOnHand: row.quantityOnHand,
            reservedQuantity: 0,
            reorderLevel: row.reorderLevel ?? 0,
          },
          update: {
            quantityOnHand: row.quantityOnHand,
            ...(row.reorderLevel !== undefined
              ? { reorderLevel: row.reorderLevel }
              : {}),
          },
        });
        const quantityBefore = existing?.quantityOnHand ?? 0;
        if (quantityBefore !== row.quantityOnHand) {
          await tx.inventoryMovement.create({
            data: {
              organizationId: tenant.organizationId,
              productId: product.id,
              branchId: branch.id,
              type: 'ADJUSTMENT',
              quantity: row.quantityOnHand - quantityBefore,
              quantityBefore,
              quantityAfter: row.quantityOnHand,
              reservedBefore: inventory.reservedQuantity,
              reservedAfter: inventory.reservedQuantity,
              reason: 'CSV inventory import',
              createdById: tenant.userId,
            },
          });
        }
        successCount++;
      }

      if (successCount > 0) {
        const afterData = { successCount, failureCount: failures.length };
        await this.activity.record(tx, {
          action: 'inventory.imported',
          entityType: 'inventory',
          entityId: tenant.organizationId,
          summary: `Imported inventory: ${successCount} row${successCount === 1 ? '' : 's'} updated`,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          metadata: afterData as any,
        });
        await this.audit.record(tx, {
          action: 'inventory.imported',
          entityType: 'inventory',
          entityId: tenant.organizationId,
          afterData,
        });
      }

      return {
        successCount,
        failureCount: failures.length,
        failures,
      };
    });
  }

  async listMovements(productId: string, branchId: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      if (!assertBranchAccess(accessible, branchId)) {
        throw new NotFoundException('Branch not found');
      }

      return tx.inventoryMovement.findMany({
        where: {
          organizationId: tenant.organizationId,
          productId,
          branchId,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    });
  }

  private assertCatalogWrite() {
    const tenant = requireTenantContext();
    if (!canManageCatalog(tenant.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }
  }

  private async recordCatalogChange(
    tx: TenantTx,
    input: {
      action: string;
      entityType: 'product' | 'category';
      entityId: string;
      summary: string;
      before?: Record<string, unknown>;
      after?: Record<string, unknown>;
    },
  ) {
    await this.activity.record(tx, {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      summary: input.summary,
      metadata: {
        ...(input.before !== undefined ? { before: input.before } : {}),
        ...(input.after !== undefined ? { after: input.after } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    });
    await this.audit.record(tx, {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeData: input.before,
      afterData: input.after,
    });
  }

  private serializeProduct(product: {
    id: string;
    organizationId: string;
    categoryId: string | null;
    sku: string;
    name: string;
    description: string | null;
    unit: string;
    costPrice: { toFixed: (n: number) => string };
    sellPrice: { toFixed: (n: number) => string };
    imageUrl: string | null;
    status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    category?: { id: string; name: string } | null;
    inventories?: Array<{ quantityOnHand: number; reservedQuantity: number }>;
  }) {
    const totalStock =
      product.inventories?.reduce((sum, inv) => sum + inv.quantityOnHand, 0) ??
      0;

    return {
      id: product.id,
      organizationId: product.organizationId,
      categoryId: product.categoryId,
      sku: product.sku,
      name: product.name,
      description: product.description,
      unit: product.unit,
      costPrice: toDecimalString(product.costPrice as never),
      sellPrice: toDecimalString(product.sellPrice as never),
      imageUrl: product.imageUrl,
      status: product.status,
      deletedAt: product.deletedAt,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      category: product.category ?? null,
      totalStock,
    };
  }
}
