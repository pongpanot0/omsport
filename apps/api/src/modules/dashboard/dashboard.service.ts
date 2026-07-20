import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import {
  DashboardDateRangeSchema,
  DashboardInventoryQuerySchema,
  DashboardOrdersQuerySchema,
  DashboardRevenueQuerySchema,
  OrderStatusSchema,
  type BranchSales,
  type CustomerRanking,
  type DashboardGranularity,
  type DashboardInventory,
  type DashboardOrders,
  type DashboardRevenue,
  type DashboardSummary,
  type LowStockProduct,
  type OrderStatusCount,
  type RevenuePoint,
  type TopProduct,
} from '@repo/types';
import {
  assertBranchAccess,
  resolveAccessibleBranchIds,
} from '../../common/tenant/access';
import {
  requireTenantContext,
  type TenantStore,
} from '../../common/tenant/tenant-context';
import { toDecimalString } from '../../common/utils/money';
import { PrismaService, type TenantTx } from '../../database/prisma.service';

const DEFAULT_PERIOD_DAYS = 30;
const TOP_LIMIT = 5;
const STOCK_LIST_LIMIT = 50;
const ZERO = '0.00';

interface Period {
  from: Date;
  to: Date;
}

function resolvePeriod(query: { from?: Date; to?: Date }): Period {
  const to = query.to ?? new Date();
  const from =
    query.from ??
    new Date(to.getTime() - DEFAULT_PERIOD_DAYS * 24 * 60 * 60 * 1000);
  return { from, to };
}

/** Formats an instant as a local date label (YYYY-MM-DD) in the given IANA timezone. */
function tzDayLabel(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Ordered bucket labels covering the period in the org timezone. */
function buildBuckets(
  period: Period,
  timezone: string,
  granularity: DashboardGranularity,
): string[] {
  const startLabel = tzDayLabel(period.from, timezone);
  const endLabel = tzDayLabel(period.to, timezone);
  const buckets: string[] = [];

  if (granularity === 'month') {
    const end = endLabel.slice(0, 7);
    let year = Number(startLabel.slice(0, 4));
    let month = Number(startLabel.slice(5, 7));
    // Cap guards against pathological ranges.
    while (buckets.length < 600) {
      const label = `${year}-${String(month).padStart(2, '0')}`;
      buckets.push(label);
      if (label >= end) break;
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
    return buckets;
  }

  let cursor = Date.parse(`${startLabel}T00:00:00Z`);
  const end = Date.parse(`${endLabel}T00:00:00Z`);
  while (cursor <= end && buckets.length < 1100) {
    buckets.push(new Date(cursor).toISOString().slice(0, 10));
    cursor += 24 * 60 * 60 * 1000;
  }
  return buckets;
}

function shiftYears(date: Date, years: number): Date {
  const shifted = new Date(date);
  shifted.setUTCFullYear(shifted.getUTCFullYear() + years);
  return shifted;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(rawQuery: unknown): Promise<DashboardSummary> {
    const query = DashboardDateRangeSchema.parse(rawQuery);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const org = await this.getOrg(tx, tenant);
      const period = resolvePeriod(query);
      const branchIds = await this.resolveScope(tx, tenant, query.branchId);
      const periodOut = {
        from: period.from.toISOString(),
        to: period.to.toISOString(),
      };

      if (branchIds && branchIds.length === 0) {
        return {
          totalRevenue: ZERO,
          totalOrders: 0,
          newCustomers: 0,
          inventoryValue: ZERO,
          pendingApprovals: 0,
          currency: org.currency,
          period: periodOut,
        };
      }

      const orderScope: Prisma.OrderWhereInput = {
        organizationId: tenant.organizationId,
        ...(branchIds ? { branchId: { in: branchIds } } : {}),
      };
      const periodFilter = { createdAt: { gte: period.from, lte: period.to } };

      const [revenueAgg, totalOrders, newCustomers, pendingApprovals, inventoryValue] =
        await Promise.all([
          tx.order.aggregate({
            where: { ...orderScope, ...periodFilter, status: 'COMPLETED' },
            _sum: { total: true },
          }),
          tx.order.count({ where: { ...orderScope, ...periodFilter } }),
          tx.customer.count({
            where: {
              organizationId: tenant.organizationId,
              deletedAt: null,
              ...periodFilter,
              ...(branchIds ? { branchId: { in: branchIds } } : {}),
            },
          }),
          tx.order.count({
            where: { ...orderScope, status: 'PENDING_APPROVAL' },
          }),
          this.inventoryValue(tx, tenant, branchIds),
        ]);

      return {
        totalRevenue: toDecimalString(revenueAgg._sum.total ?? ZERO),
        totalOrders,
        newCustomers,
        inventoryValue,
        pendingApprovals,
        currency: org.currency,
        period: periodOut,
      };
    });
  }

  async revenue(rawQuery: unknown): Promise<DashboardRevenue> {
    const query = DashboardRevenueQuerySchema.parse(rawQuery);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const org = await this.getOrg(tx, tenant);
      const period = resolvePeriod(query);
      const branchIds = await this.resolveScope(tx, tenant, query.branchId);

      if (branchIds && branchIds.length === 0) {
        return {
          granularity: query.granularity,
          currency: org.currency,
          series: [],
          total: ZERO,
        };
      }

      const buckets = buildBuckets(period, org.timezone, query.granularity);
      const current = await this.revenueByBucket(
        tx,
        tenant,
        period,
        branchIds,
        org.timezone,
        query.granularity,
      );

      let previousBuckets: string[] | null = null;
      let previous: Map<string, Decimal> | null = null;
      if (query.compare !== 'none') {
        const prevPeriod =
          query.compare === 'previous_year'
            ? { from: shiftYears(period.from, -1), to: shiftYears(period.to, -1) }
            : {
                from: new Date(
                  period.from.getTime() -
                    (period.to.getTime() - period.from.getTime()),
                ),
                to: period.from,
              };
        previousBuckets = buildBuckets(
          prevPeriod,
          org.timezone,
          query.granularity,
        );
        previous = await this.revenueByBucket(
          tx,
          tenant,
          prevPeriod,
          branchIds,
          org.timezone,
          query.granularity,
        );
      }

      let total = new Decimal(0);
      let previousTotal = new Decimal(0);
      const series: RevenuePoint[] = buckets.map((bucket, index) => {
        const value = current.get(bucket) ?? new Decimal(0);
        total = total.plus(value);
        const point: RevenuePoint = {
          date: bucket,
          revenue: value.toFixed(2),
        };
        if (previous && previousBuckets) {
          const prevBucket = previousBuckets[index];
          const prevValue =
            prevBucket !== undefined
              ? (previous.get(prevBucket) ?? new Decimal(0))
              : new Decimal(0);
          previousTotal = previousTotal.plus(prevValue);
          point.previousRevenue = prevValue.toFixed(2);
        }
        return point;
      });

      return {
        granularity: query.granularity,
        currency: org.currency,
        series,
        total: total.toFixed(2),
        ...(previous ? { previousTotal: previousTotal.toFixed(2) } : {}),
      };
    });
  }

  async orders(rawQuery: unknown): Promise<DashboardOrders> {
    const query = DashboardOrdersQuerySchema.parse(rawQuery);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const org = await this.getOrg(tx, tenant);
      const period = resolvePeriod(query);
      const branchIds = await this.resolveScope(tx, tenant, query.branchId);

      const emptyByStatus: OrderStatusCount[] = OrderStatusSchema.options.map(
        (status) => ({ status, count: 0 }),
      );
      if (branchIds && branchIds.length === 0) {
        return {
          byStatus: emptyByStatus,
          completed: 0,
          pending: 0,
          cancelled: 0,
          salesByBranch: [],
          topProducts: [],
          customerRanking: [],
          currency: org.currency,
        };
      }

      const where: Prisma.OrderWhereInput = {
        organizationId: tenant.organizationId,
        createdAt: { gte: period.from, lte: period.to },
        ...(branchIds ? { branchId: { in: branchIds } } : {}),
      };

      const [statusGroups, branchGroups, topProducts, customerRanking] =
        await Promise.all([
          tx.order.groupBy({
            by: ['status'],
            where,
            _count: { _all: true },
          }),
          tx.order.groupBy({
            by: ['branchId'],
            where: { ...where, status: 'COMPLETED' },
            _sum: { total: true },
            _count: { _all: true },
          }),
          this.topProducts(tx, tenant, period, branchIds),
          this.customerRanking(tx, tenant, period, branchIds),
        ]);

      const countByStatus = new Map(
        statusGroups.map((group) => [group.status, group._count._all]),
      );
      const byStatus: OrderStatusCount[] = OrderStatusSchema.options.map(
        (status) => ({ status, count: countByStatus.get(status) ?? 0 }),
      );

      const branches = await tx.branch.findMany({
        where: {
          organizationId: tenant.organizationId,
          id: { in: branchGroups.map((group) => group.branchId) },
        },
        select: { id: true, name: true },
      });
      const branchNames = new Map(branches.map((b) => [b.id, b.name]));
      const salesByBranch: BranchSales[] = branchGroups
        .map((group) => ({
          branchId: group.branchId,
          branchName: branchNames.get(group.branchId) ?? 'Unknown',
          revenue: toDecimalString(group._sum.total ?? ZERO),
          orderCount: group._count._all,
        }))
        .sort((a, b) => Number(b.revenue) - Number(a.revenue));

      return {
        byStatus,
        completed: countByStatus.get('COMPLETED') ?? 0,
        pending: countByStatus.get('PENDING_APPROVAL') ?? 0,
        cancelled: countByStatus.get('CANCELLED') ?? 0,
        salesByBranch,
        topProducts,
        customerRanking,
        currency: org.currency,
      };
    });
  }

  async inventory(rawQuery: unknown): Promise<DashboardInventory> {
    const query = DashboardInventoryQuerySchema.parse(rawQuery);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const org = await this.getOrg(tx, tenant);
      const branchIds = await this.resolveScope(tx, tenant, query.branchId);

      if (branchIds && branchIds.length === 0) {
        return {
          inventoryValue: ZERO,
          lowStock: [],
          outOfStock: [],
          currency: org.currency,
        };
      }

      const [inventoryValue, lowStock, outOfStock] = await Promise.all([
        this.inventoryValue(tx, tenant, branchIds),
        this.stockList(tx, tenant, branchIds, 'low'),
        this.stockList(tx, tenant, branchIds, 'out'),
      ]);

      return {
        inventoryValue,
        lowStock,
        outOfStock,
        currency: org.currency,
      };
    });
  }

  private async getOrg(tx: TenantTx, tenant: TenantStore) {
    return tx.organization.findUniqueOrThrow({
      where: { id: tenant.organizationId },
      select: { currency: true, timezone: true },
    });
  }

  /**
   * Resolves effective branch scope: null means all branches.
   * Throws if an explicit branchId is outside the actor's access.
   */
  private async resolveScope(
    tx: TenantTx,
    tenant: TenantStore,
    branchId?: string,
  ): Promise<string[] | null> {
    const accessible = await resolveAccessibleBranchIds(tx, tenant);
    if (branchId) {
      if (!assertBranchAccess(accessible, branchId)) {
        throw new NotFoundException('Branch not found');
      }
      return [branchId];
    }
    return accessible;
  }

  private branchCondition(
    column: string,
    branchIds: string[] | null,
  ): Prisma.Sql {
    if (!branchIds) return Prisma.empty;
    return Prisma.sql`AND ${Prisma.raw(column)} IN (${Prisma.join(
      branchIds.map((id) => Prisma.sql`${id}::uuid`),
    )})`;
  }

  private async inventoryValue(
    tx: TenantTx,
    tenant: TenantStore,
    branchIds: string[] | null,
  ): Promise<string> {
    const rows = await tx.$queryRaw<Array<{ value: Decimal }>>(Prisma.sql`
      SELECT COALESCE(SUM(i.quantity_on_hand * p.cost_price), 0)::numeric AS value
      FROM inventories i
      JOIN products p ON p.id = i.product_id
      WHERE i.organization_id = ${tenant.organizationId}::uuid
        AND p.deleted_at IS NULL
        ${this.branchCondition('i.branch_id', branchIds)}
    `);
    return toDecimalString(rows[0]?.value ?? ZERO);
  }

  private async revenueByBucket(
    tx: TenantTx,
    tenant: TenantStore,
    period: Period,
    branchIds: string[] | null,
    timezone: string,
    granularity: DashboardGranularity,
  ): Promise<Map<string, Decimal>> {
    const format = granularity === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';
    const rows = await tx.$queryRaw<
      Array<{ bucket: string; revenue: Decimal }>
    >(Prisma.sql`
      SELECT
        to_char((o.created_at AT TIME ZONE 'UTC') AT TIME ZONE ${timezone}, ${format}) AS bucket,
        COALESCE(SUM(o.total), 0)::numeric AS revenue
      FROM orders o
      WHERE o.organization_id = ${tenant.organizationId}::uuid
        AND o.status = 'COMPLETED'::"OrderStatus"
        AND o.created_at >= ${period.from}
        AND o.created_at <= ${period.to}
        ${this.branchCondition('o.branch_id', branchIds)}
      GROUP BY 1
    `);
    return new Map(rows.map((row) => [row.bucket, row.revenue]));
  }

  private async topProducts(
    tx: TenantTx,
    tenant: TenantStore,
    period: Period,
    branchIds: string[] | null,
  ): Promise<TopProduct[]> {
    const rows = await tx.$queryRaw<
      Array<{
        product_id: string;
        sku: string;
        name: string;
        quantity_sold: number;
        revenue: Decimal;
      }>
    >(Prisma.sql`
      SELECT
        oi.product_id,
        p.sku,
        p.name,
        COALESCE(SUM(oi.quantity), 0)::int AS quantity_sold,
        COALESCE(SUM(oi.line_subtotal), 0)::numeric AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN products p ON p.id = oi.product_id
      WHERE o.organization_id = ${tenant.organizationId}::uuid
        AND o.status = 'COMPLETED'::"OrderStatus"
        AND o.created_at >= ${period.from}
        AND o.created_at <= ${period.to}
        ${this.branchCondition('o.branch_id', branchIds)}
      GROUP BY oi.product_id, p.sku, p.name
      ORDER BY revenue DESC
      LIMIT ${TOP_LIMIT}
    `);
    return rows.map((row) => ({
      productId: row.product_id,
      sku: row.sku,
      name: row.name,
      quantitySold: row.quantity_sold,
      revenue: toDecimalString(row.revenue),
    }));
  }

  private async customerRanking(
    tx: TenantTx,
    tenant: TenantStore,
    period: Period,
    branchIds: string[] | null,
  ): Promise<CustomerRanking[]> {
    const rows = await tx.$queryRaw<
      Array<{
        customer_id: string;
        customer_code: string;
        name: string;
        order_count: number;
        revenue: Decimal;
      }>
    >(Prisma.sql`
      SELECT
        o.customer_id,
        c.customer_code,
        c.name,
        COUNT(*)::int AS order_count,
        COALESCE(SUM(o.total), 0)::numeric AS revenue
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      WHERE o.organization_id = ${tenant.organizationId}::uuid
        AND o.status = 'COMPLETED'::"OrderStatus"
        AND o.created_at >= ${period.from}
        AND o.created_at <= ${period.to}
        ${this.branchCondition('o.branch_id', branchIds)}
      GROUP BY o.customer_id, c.customer_code, c.name
      ORDER BY revenue DESC
      LIMIT ${TOP_LIMIT}
    `);
    return rows.map((row) => ({
      customerId: row.customer_id,
      customerCode: row.customer_code,
      name: row.name,
      orderCount: row.order_count,
      revenue: toDecimalString(row.revenue),
    }));
  }

  private async stockList(
    tx: TenantTx,
    tenant: TenantStore,
    branchIds: string[] | null,
    kind: 'low' | 'out',
  ): Promise<LowStockProduct[]> {
    const condition =
      kind === 'low'
        ? Prisma.sql`AND (i.quantity_on_hand - i.reserved_quantity) <= i.reorder_level
                     AND (i.quantity_on_hand - i.reserved_quantity) > 0`
        : Prisma.sql`AND (i.quantity_on_hand - i.reserved_quantity) <= 0`;

    const rows = await tx.$queryRaw<
      Array<{
        product_id: string;
        sku: string;
        name: string;
        branch_id: string;
        branch_name: string;
        available_quantity: number;
        reorder_level: number;
      }>
    >(Prisma.sql`
      SELECT
        i.product_id,
        p.sku,
        p.name,
        i.branch_id,
        b.name AS branch_name,
        (i.quantity_on_hand - i.reserved_quantity)::int AS available_quantity,
        i.reorder_level
      FROM inventories i
      JOIN products p ON p.id = i.product_id
      JOIN branches b ON b.id = i.branch_id
      WHERE i.organization_id = ${tenant.organizationId}::uuid
        AND p.deleted_at IS NULL
        ${this.branchCondition('i.branch_id', branchIds)}
        ${condition}
      ORDER BY available_quantity ASC, p.name ASC
      LIMIT ${STOCK_LIST_LIMIT}
    `);
    return rows.map((row) => ({
      productId: row.product_id,
      sku: row.sku,
      name: row.name,
      branchId: row.branch_id,
      branchName: row.branch_name,
      availableQuantity: row.available_quantity,
      reorderLevel: row.reorder_level,
    }));
  }
}
