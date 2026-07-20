import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { OrderStatus, Prisma } from '@prisma/client';
import {
  CreateOrderSchema,
  ListOrdersQuerySchema,
  OrderTransitionSchema,
  UpdateOrderSchema,
  buildPaginationMeta,
  type CreateOrderInput,
  type ListOrdersQuery,
  type OrderTransitionInput,
  type UpdateOrderInput,
} from '@repo/types';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { AuditLogService } from '../../common/audit/audit-log.service';
import {
  assertBranchAccess,
  canApproveOrders,
  resolveAccessibleBranchIds,
} from '../../common/tenant/access';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import {
  calculateOrderTotals,
  toDecimal,
  toDecimalString,
} from '../../common/utils/money';
import { PrismaService, type TenantTx } from '../../database/prisma.service';
import { ApprovalsService } from '../approvals/approvals.service';
import { OutboxService } from '../outbox/outbox.service';

const EDITABLE: OrderStatus[] = ['DRAFT'];
const CANCELLABLE: OrderStatus[] = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'];

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly audit: AuditLogService,
    private readonly outbox: OutboxService,
    @Inject(forwardRef(() => ApprovalsService))
    private readonly approvals: ApprovalsService,
  ) {}

  async list(rawQuery: unknown) {
    const query = ListOrdersQuerySchema.parse(rawQuery) as ListOrdersQuery;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      const where: Prisma.OrderWhereInput = {
        organizationId: tenant.organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(accessible ? { branchId: { in: accessible } } : {}),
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
                {
                  orderNumber: {
                    contains: query.search,
                    mode: 'insensitive',
                  },
                },
                {
                  customer: {
                    name: { contains: query.search, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
      };

      const [total, rows] = await Promise.all([
        tx.order.count({ where }),
        tx.order.findMany({
          where,
          include: {
            customer: {
              select: { id: true, name: true, customerCode: true },
            },
            branch: { select: { id: true, name: true, code: true } },
          },
          orderBy: { [query.sortBy]: query.sortOrder },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);

      return {
        data: rows.map((order) => this.serializeOrder(order)),
        meta: buildPaginationMeta(total, query.page, query.pageSize),
      };
    });
  }

  async getById(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);
      const order = await tx.order.findFirst({
        where: { id, organizationId: tenant.organizationId },
        include: {
          customer: {
            select: { id: true, name: true, customerCode: true },
          },
          branch: { select: { id: true, name: true, code: true } },
          items: true,
          statusHistory: {
            include: {
              changedBy: {
                select: { id: true, firstName: true, lastName: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      if (!order || !assertBranchAccess(accessible, order.branchId)) {
        throw new NotFoundException('Order not found');
      }
      return this.serializeOrder(order);
    });
  }

  async create(raw: unknown) {
    const input = CreateOrderSchema.parse(raw) as CreateOrderInput;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      await this.assertWritableRefs(tx, input.customerId, input.branchId);

      const prepared = await this.prepareItems(tx, input.items);
      const totals = calculateOrderTotals({
        items: prepared,
        discountAmount: input.discountAmount,
        taxRate: input.taxRate,
      });

      const orderNumber = await this.nextOrderNumber(tx, tenant.organizationId);

      const order = await tx.order.create({
        data: {
          organizationId: tenant.organizationId,
          branchId: input.branchId,
          customerId: input.customerId,
          orderNumber,
          status: 'DRAFT',
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxRate: totals.taxRate,
          taxAmount: totals.taxAmount,
          total: totals.total,
          notes: input.notes ?? null,
          createdById: tenant.userId,
          items: {
            create: prepared.map((item) => ({
              organizationId: tenant.organizationId,
              productId: item.productId,
              skuSnapshot: item.skuSnapshot,
              nameSnapshot: item.nameSnapshot,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              lineSubtotal: toDecimal(item.unitPrice).times(item.quantity),
            })),
          },
          statusHistory: {
            create: {
              organizationId: tenant.organizationId,
              fromStatus: null,
              toStatus: 'DRAFT',
              changedById: tenant.userId,
              comment: 'Order created',
            },
          },
        },
        include: {
          customer: {
            select: { id: true, name: true, customerCode: true },
          },
          branch: { select: { id: true, name: true, code: true } },
          items: true,
        },
      });

      await this.activity.record(tx, {
        action: 'order.created',
        entityType: 'order',
        entityId: order.id,
        summary: `Created order ${order.orderNumber}`,
      });

      await this.activity.record(tx, {
        action: 'order.created',
        entityType: 'customer',
        entityId: order.customerId,
        summary: `Created order ${order.orderNumber}`,
      });

      return this.serializeOrder(order);
    });
  }

  async update(id: string, raw: unknown) {
    const input = UpdateOrderSchema.parse(raw) as UpdateOrderInput;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await this.requireOrder(tx, id);
      if (!EDITABLE.includes(existing.status)) {
        throw new ConflictException('Only draft orders can be edited');
      }

      const customerId = input.customerId ?? existing.customerId;
      const branchId = input.branchId ?? existing.branchId;
      await this.assertWritableRefs(tx, customerId, branchId);

      const itemsInput =
        input.items ??
        existing.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice.toFixed(2),
        }));

      const prepared = await this.prepareItems(tx, itemsInput);
      const totals = calculateOrderTotals({
        items: prepared,
        discountAmount: input.discountAmount ?? existing.discountAmount.toFixed(2),
        taxRate: input.taxRate ?? existing.taxRate.toFixed(2),
      });

      await tx.orderItem.deleteMany({ where: { orderId: id } });

      const order = await tx.order.update({
        where: { id },
        data: {
          customerId,
          branchId,
          notes: input.notes === undefined ? existing.notes : input.notes,
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxRate: totals.taxRate,
          taxAmount: totals.taxAmount,
          total: totals.total,
          items: {
            create: prepared.map((item) => ({
              organizationId: tenant.organizationId,
              productId: item.productId,
              skuSnapshot: item.skuSnapshot,
              nameSnapshot: item.nameSnapshot,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              lineSubtotal: toDecimal(item.unitPrice).times(item.quantity),
            })),
          },
        },
        include: {
          customer: {
            select: { id: true, name: true, customerCode: true },
          },
          branch: { select: { id: true, name: true, code: true } },
          items: true,
        },
      });

      await this.activity.record(tx, {
        action: 'order.updated',
        entityType: 'order',
        entityId: id,
        summary: `Updated draft order ${order.orderNumber}`,
      });

      return this.serializeOrder(order);
    });
  }

  async submit(id: string, raw: unknown) {
    const input = OrderTransitionSchema.parse(raw ?? {}) as OrderTransitionInput;
    return this.transition(id, 'PENDING_APPROVAL', {
      comment: input.comment ?? 'Submitted for approval',
      reserve: true,
      createApprovalRequest: true,
    });
  }

  async approve(id: string, raw: unknown) {
    const tenant = requireTenantContext();
    if (!canApproveOrders(tenant.role)) {
      throw new ForbiddenException('Only managers and above can approve');
    }
    const input = OrderTransitionSchema.parse(raw ?? {}) as OrderTransitionInput;

    const pending = await this.findPendingApprovalRequest(id);
    if (pending) {
      await this.approvals.approve(pending.id, {
        ...(input.comment ? { comment: input.comment } : {}),
      });
      // Multi-step workflows may still be pending after one approval.
      return this.getById(id);
    }

    // Legacy orders submitted before the approvals module existed.
    return this.transition(id, 'APPROVED', {
      comment: input.comment ?? 'Approved',
      setApproved: true,
    });
  }

  async reject(id: string, raw: unknown) {
    const tenant = requireTenantContext();
    if (!canApproveOrders(tenant.role)) {
      throw new ForbiddenException('Only managers and above can reject');
    }
    const input = OrderTransitionSchema.parse(raw ?? {}) as OrderTransitionInput;

    const pending = await this.findPendingApprovalRequest(id);
    if (pending) {
      await this.approvals.reject(pending.id, {
        comment: input.comment ?? 'Rejected',
      });
      return this.getById(id);
    }

    // Legacy orders submitted before the approvals module existed.
    return this.transition(id, 'REJECTED', {
      comment: input.comment ?? 'Rejected',
      release: true,
      setRejected: true,
    });
  }

  /**
   * Apply the final outcome of an approval workflow to the order.
   * Runs inside the approvals transaction; the caller owns locking and events.
   */
  async finalizeFromApproval(
    tx: TenantTx,
    orderId: string,
    decision: 'APPROVED' | 'REJECTED',
    comment?: string | null,
  ) {
    const tenant = requireTenantContext();
    const order = await tx.order.findFirst({
      where: { id: orderId, organizationId: tenant.organizationId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    this.assertTransition(order.status, decision);

    if (decision === 'REJECTED') {
      await this.releaseStock(tx, order);
    }

    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        status: decision,
        ...(decision === 'APPROVED'
          ? { approvedById: tenant.userId, approvedAt: new Date() }
          : { rejectedById: tenant.userId, rejectedAt: new Date() }),
        statusHistory: {
          create: {
            organizationId: tenant.organizationId,
            fromStatus: order.status,
            toStatus: decision,
            changedById: tenant.userId,
            comment:
              comment ??
              (decision === 'APPROVED'
                ? 'Approved via approval workflow'
                : 'Rejected via approval workflow'),
          },
        },
      },
    });

    await this.activity.record(tx, {
      action: `order.${decision.toLowerCase()}`,
      entityType: 'order',
      entityId: orderId,
      summary: `Order ${order.orderNumber} moved to ${decision}`,
    });

    return updated;
  }

  private async findPendingApprovalRequest(orderId: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      // Ensure the actor can see the order at all before exposing the request.
      await this.requireOrder(tx, orderId);
      return tx.approvalRequest.findFirst({
        where: {
          organizationId: tenant.organizationId,
          entityType: 'ORDER',
          entityId: orderId,
          status: 'PENDING',
        },
        select: { id: true },
      });
    });
  }

  async startProcessing(id: string, raw: unknown) {
    const input = OrderTransitionSchema.parse(raw ?? {}) as OrderTransitionInput;
    return this.transition(id, 'PROCESSING', {
      comment: input.comment ?? 'Processing started',
    });
  }

  async complete(id: string, raw: unknown) {
    const input = OrderTransitionSchema.parse(raw ?? {}) as OrderTransitionInput;
    return this.transition(id, 'COMPLETED', {
      comment: input.comment ?? 'Completed',
      fulfill: true,
    });
  }

  async cancel(id: string, raw: unknown) {
    const input = OrderTransitionSchema.parse(raw ?? {}) as OrderTransitionInput;
    return this.transition(id, 'CANCELLED', {
      comment: input.comment ?? 'Cancelled',
      release: true,
      setCancelled: true,
      cancelApprovalRequest: true,
    });
  }

  async history(id: string) {
    const order = await this.getById(id);
    return order.statusHistory ?? [];
  }

  private async transition(
    id: string,
    toStatus: OrderStatus,
    options: {
      comment?: string;
      reserve?: boolean;
      release?: boolean;
      fulfill?: boolean;
      setApproved?: boolean;
      setRejected?: boolean;
      setCancelled?: boolean;
      createApprovalRequest?: boolean;
      cancelApprovalRequest?: boolean;
    },
  ) {
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const order = await this.requireOrder(tx, id);
      this.assertTransition(order.status, toStatus);

      if (options.reserve) {
        await this.reserveStock(tx, order);
      }
      if (options.release && ['PENDING_APPROVAL', 'APPROVED'].includes(order.status)) {
        await this.releaseStock(tx, order);
      }
      if (options.fulfill) {
        await this.fulfillStock(tx, order);
      }
      const updated = await tx.order.update({
        where: { id },
        data: {
          status: toStatus,
          ...(options.setApproved
            ? { approvedById: tenant.userId, approvedAt: new Date() }
            : {}),
          ...(options.setRejected
            ? { rejectedById: tenant.userId, rejectedAt: new Date() }
            : {}),
          ...(options.setCancelled ? { cancelledAt: new Date() } : {}),
          statusHistory: {
            create: {
              organizationId: tenant.organizationId,
              fromStatus: order.status,
              toStatus,
              changedById: tenant.userId,
              comment: options.comment,
            },
          },
        },
        include: {
          customer: {
            select: { id: true, name: true, customerCode: true },
          },
          branch: { select: { id: true, name: true, code: true } },
          items: true,
          statusHistory: {
            include: {
              changedBy: {
                select: { id: true, firstName: true, lastName: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      await this.activity.record(tx, {
        action: `order.${toStatus.toLowerCase()}`,
        entityType: 'order',
        entityId: id,
        summary: `Order ${order.orderNumber} moved to ${toStatus}`,
      });

      if (options.cancelApprovalRequest) {
        await this.approvals.cancelPendingRequestForOrder(tx, updated);
      }

      if (options.createApprovalRequest) {
        const request = await this.approvals.createRequestForOrder(tx, updated);

        await this.audit.record(tx, {
          action: 'order.submit',
          entityType: 'order',
          entityId: id,
          beforeData: { status: order.status },
          afterData: {
            status: toStatus,
            approvalRequestId: request.id,
            total: toDecimalString(updated.total as never),
            currency: updated.currency,
          },
        });
        await this.outbox.enqueue(tx, {
          eventType: 'order.submitted',
          aggregateType: 'order',
          aggregateId: id,
          payload: {
            orderId: id,
            orderNumber: updated.orderNumber,
            branchId: updated.branchId,
            approvalRequestId: request.id,
            submittedById: tenant.userId,
            total: toDecimalString(updated.total as never),
            currency: updated.currency,
          },
        });
      }

      return this.serializeOrder(updated);
    });
  }

  private assertTransition(from: OrderStatus, to: OrderStatus) {
    const allowed: Record<OrderStatus, OrderStatus[]> = {
      DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
      PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED'],
      APPROVED: ['PROCESSING', 'CANCELLED'],
      PROCESSING: ['COMPLETED'],
      COMPLETED: [],
      REJECTED: [],
      CANCELLED: [],
    };

    if (to === 'CANCELLED' && !CANCELLABLE.includes(from)) {
      throw new ConflictException(`Cannot cancel order in status ${from}`);
    }

    if (!allowed[from].includes(to)) {
      throw new ConflictException(
        `Invalid transition from ${from} to ${to}`,
      );
    }
  }

  private async reserveStock(
    tx: TenantTx,
    order: {
      id: string;
      branchId: string;
      organizationId: string;
      orderNumber: string;
      items: Array<{ productId: string; quantity: number }>;
    },
  ) {
    const tenant = requireTenantContext();
    for (const item of order.items) {
      const inventory = await tx.$queryRaw<
        Array<{
          id: string;
          quantity_on_hand: number;
          reserved_quantity: number;
        }>
      >`
        SELECT id, quantity_on_hand, reserved_quantity
        FROM inventories
        WHERE product_id = ${item.productId}::uuid
          AND branch_id = ${order.branchId}::uuid
          AND organization_id = ${order.organizationId}::uuid
        FOR UPDATE
      `;

      const row = inventory[0];
      if (!row) {
        throw new ConflictException(
          `No inventory for product ${item.productId} at selected branch`,
        );
      }

      const available = row.quantity_on_hand - row.reserved_quantity;
      if (available < item.quantity) {
        throw new ConflictException(
          `Insufficient available stock for product ${item.productId}`,
        );
      }

      const reservedAfter = row.reserved_quantity + item.quantity;
      await tx.inventory.update({
        where: { id: row.id },
        data: { reservedQuantity: reservedAfter },
      });

      await tx.inventoryMovement.create({
        data: {
          organizationId: order.organizationId,
          productId: item.productId,
          branchId: order.branchId,
          orderId: order.id,
          type: 'RESERVE',
          quantity: item.quantity,
          quantityBefore: row.quantity_on_hand,
          quantityAfter: row.quantity_on_hand,
          reservedBefore: row.reserved_quantity,
          reservedAfter,
          reason: `Reserved for ${order.orderNumber}`,
          reference: order.orderNumber,
          createdById: tenant.userId,
        },
      });
    }
  }

  private async releaseStock(
    tx: TenantTx,
    order: {
      id: string;
      branchId: string;
      organizationId: string;
      orderNumber: string;
      items: Array<{ productId: string; quantity: number }>;
    },
  ) {
    const tenant = requireTenantContext();
    for (const item of order.items) {
      const inventory = await tx.$queryRaw<
        Array<{
          id: string;
          quantity_on_hand: number;
          reserved_quantity: number;
        }>
      >`
        SELECT id, quantity_on_hand, reserved_quantity
        FROM inventories
        WHERE product_id = ${item.productId}::uuid
          AND branch_id = ${order.branchId}::uuid
          AND organization_id = ${order.organizationId}::uuid
        FOR UPDATE
      `;

      const row = inventory[0];
      if (!row) continue;

      const reservedAfter = Math.max(0, row.reserved_quantity - item.quantity);
      await tx.inventory.update({
        where: { id: row.id },
        data: { reservedQuantity: reservedAfter },
      });

      await tx.inventoryMovement.create({
        data: {
          organizationId: order.organizationId,
          productId: item.productId,
          branchId: order.branchId,
          orderId: order.id,
          type: 'RELEASE',
          quantity: item.quantity,
          quantityBefore: row.quantity_on_hand,
          quantityAfter: row.quantity_on_hand,
          reservedBefore: row.reserved_quantity,
          reservedAfter,
          reason: `Released from ${order.orderNumber}`,
          reference: order.orderNumber,
          createdById: tenant.userId,
        },
      });
    }
  }

  private async fulfillStock(
    tx: TenantTx,
    order: {
      id: string;
      branchId: string;
      organizationId: string;
      orderNumber: string;
      items: Array<{ productId: string; quantity: number }>;
    },
  ) {
    const tenant = requireTenantContext();
    for (const item of order.items) {
      const inventory = await tx.$queryRaw<
        Array<{
          id: string;
          quantity_on_hand: number;
          reserved_quantity: number;
        }>
      >`
        SELECT id, quantity_on_hand, reserved_quantity
        FROM inventories
        WHERE product_id = ${item.productId}::uuid
          AND branch_id = ${order.branchId}::uuid
          AND organization_id = ${order.organizationId}::uuid
        FOR UPDATE
      `;

      const row = inventory[0];
      if (!row) {
        throw new ConflictException('Inventory missing during fulfillment');
      }

      const quantityAfter = row.quantity_on_hand - item.quantity;
      const reservedAfter = Math.max(0, row.reserved_quantity - item.quantity);
      if (quantityAfter < 0) {
        throw new ConflictException('Insufficient on-hand stock to fulfill');
      }

      await tx.inventory.update({
        where: { id: row.id },
        data: {
          quantityOnHand: quantityAfter,
          reservedQuantity: reservedAfter,
        },
      });

      await tx.inventoryMovement.create({
        data: {
          organizationId: order.organizationId,
          productId: item.productId,
          branchId: order.branchId,
          orderId: order.id,
          type: 'FULFILL',
          quantity: -item.quantity,
          quantityBefore: row.quantity_on_hand,
          quantityAfter,
          reservedBefore: row.reserved_quantity,
          reservedAfter,
          reason: `Fulfilled ${order.orderNumber}`,
          reference: order.orderNumber,
          createdById: tenant.userId,
        },
      });
    }
  }

  private async requireOrder(tx: TenantTx, id: string) {
    const tenant = requireTenantContext();
    const accessible = await resolveAccessibleBranchIds(tx, tenant);
    const order = await tx.order.findFirst({
      where: { id, organizationId: tenant.organizationId },
      include: { items: true },
    });
    if (!order || !assertBranchAccess(accessible, order.branchId)) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }

  private async assertWritableRefs(
    tx: TenantTx,
    customerId: string,
    branchId: string,
  ) {
    const tenant = requireTenantContext();
    const accessible = await resolveAccessibleBranchIds(tx, tenant);

    const [customer, branch] = await Promise.all([
      tx.customer.findFirst({
        where: {
          id: customerId,
          organizationId: tenant.organizationId,
          deletedAt: null,
          status: { not: 'BLOCKED' },
        },
      }),
      tx.branch.findFirst({
        where: {
          id: branchId,
          organizationId: tenant.organizationId,
          isActive: true,
        },
      }),
    ]);

    if (!customer) throw new NotFoundException('Customer not found');
    if (!branch || !assertBranchAccess(accessible, branch.id)) {
      throw new NotFoundException('Branch not found');
    }
  }

  private async prepareItems(
    tx: TenantTx,
    items: Array<{ productId: string; quantity: number; unitPrice?: string }>,
  ) {
    const tenant = requireTenantContext();
    const prepared = [];

    for (const item of items) {
      const product = await tx.product.findFirst({
        where: {
          id: item.productId,
          organizationId: tenant.organizationId,
          deletedAt: null,
          status: 'ACTIVE',
        },
      });
      if (!product) {
        throw new BadRequestException(
          `Product ${item.productId} is unavailable`,
        );
      }

      prepared.push({
        productId: product.id,
        quantity: item.quantity,
        unitPrice: item.unitPrice ?? product.sellPrice.toFixed(2),
        skuSnapshot: product.sku,
        nameSnapshot: product.name,
      });
    }

    return prepared;
  }

  private async nextOrderNumber(tx: TenantTx, organizationId: string) {
    const latest = await tx.order.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: { orderNumber: true },
    });
    const match = latest?.orderNumber.match(/(\d+)$/);
    const next = match ? Number(match[1]) + 1 : 10001;
    return `ORD-${next}`;
  }

  private serializeOrder(order: {
    id: string;
    organizationId: string;
    branchId: string;
    customerId: string;
    orderNumber: string;
    status: OrderStatus;
    subtotal: { toFixed: (n: number) => string };
    discountAmount: { toFixed: (n: number) => string };
    taxRate: { toFixed: (n: number) => string };
    taxAmount: { toFixed: (n: number) => string };
    total: { toFixed: (n: number) => string };
    currency: string;
    notes: string | null;
    createdById: string;
    approvedById: string | null;
    approvedAt: Date | null;
    rejectedById: string | null;
    rejectedAt: Date | null;
    cancelledAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    customer?: { id: string; name: string; customerCode: string };
    branch?: { id: string; name: string; code: string };
    items?: Array<{
      id: string;
      organizationId: string;
      orderId: string;
      productId: string;
      skuSnapshot: string;
      nameSnapshot: string;
      quantity: number;
      unitPrice: { toFixed: (n: number) => string };
      lineSubtotal: { toFixed: (n: number) => string };
    }>;
    statusHistory?: unknown[];
  }) {
    return {
      id: order.id,
      organizationId: order.organizationId,
      branchId: order.branchId,
      customerId: order.customerId,
      orderNumber: order.orderNumber,
      status: order.status,
      subtotal: toDecimalString(order.subtotal as never),
      discountAmount: toDecimalString(order.discountAmount as never),
      taxRate: toDecimalString(order.taxRate as never),
      taxAmount: toDecimalString(order.taxAmount as never),
      total: toDecimalString(order.total as never),
      currency: order.currency,
      notes: order.notes,
      createdById: order.createdById,
      approvedById: order.approvedById,
      approvedAt: order.approvedAt,
      rejectedById: order.rejectedById,
      rejectedAt: order.rejectedAt,
      cancelledAt: order.cancelledAt,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      customer: order.customer,
      branch: order.branch,
      items: order.items?.map((item) => ({
        id: item.id,
        organizationId: item.organizationId,
        orderId: item.orderId,
        productId: item.productId,
        skuSnapshot: item.skuSnapshot,
        nameSnapshot: item.nameSnapshot,
        quantity: item.quantity,
        unitPrice: toDecimalString(item.unitPrice as never),
        lineSubtotal: toDecimalString(item.lineSubtotal as never),
      })),
      statusHistory: order.statusHistory,
    };
  }
}
