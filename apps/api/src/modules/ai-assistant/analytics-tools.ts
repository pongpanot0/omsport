import type { DashboardService } from '../dashboard/dashboard.service';

/**
 * Allowlisted, deterministic analytics tools.
 *
 * Every tool delegates to DashboardService, which runs tenant-scoped queries
 * (RLS GUC + explicit organizationId filters) and enforces branch access via
 * resolveAccessibleBranchIds. No generated SQL is ever executed — only the
 * fixed dashboard aggregates are called.
 */

export interface AnalyticsPeriod {
  from: Date;
  to: Date;
}

export interface AnalyticsToolResult {
  tool: string;
  /** Dataset the answer was derived from (for provenance.source). */
  source: string;
  data: unknown;
  answer: string;
}

export function currentMonthPeriod(now = new Date()): AnalyticsPeriod {
  return {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: now,
  };
}

function previousMonthPeriod(period: AnalyticsPeriod): AnalyticsPeriod {
  const from = new Date(
    period.from.getFullYear(),
    period.from.getMonth() - 1,
    1,
  );
  return { from, to: period.from };
}

function formatMoney(value: string | number, currency: string): string {
  const amount = Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${amount} ${currency}`;
}

export async function topProducts(
  dashboard: DashboardService,
  period: AnalyticsPeriod,
): Promise<AnalyticsToolResult> {
  const orders = await dashboard.orders({ from: period.from, to: period.to });
  const rows = orders.topProducts;

  const answer =
    rows.length === 0
      ? 'No product sales were recorded this month yet.'
      : [
          'Top selling products this month:',
          ...rows.map(
            (r, i) =>
              `${i + 1}. ${r.name} (${r.sku}) — ${r.quantitySold} sold, ` +
              `${formatMoney(r.revenue, orders.currency)}`,
          ),
        ].join('\n');

  return { tool: 'top_products', source: 'dashboard.orders', data: rows, answer };
}

export async function branchSales(
  dashboard: DashboardService,
  period: AnalyticsPeriod,
): Promise<AnalyticsToolResult> {
  const previous = previousMonthPeriod(period);
  const [current, prior] = await Promise.all([
    dashboard.orders({ from: period.from, to: period.to }),
    dashboard.orders({ from: previous.from, to: previous.to }),
  ]);

  const priorByBranch = new Map(
    prior.salesByBranch.map((b) => [b.branchId, Number(b.revenue)]),
  );

  const rows = current.salesByBranch.map((b) => {
    const previousRevenue = priorByBranch.get(b.branchId) ?? 0;
    return {
      ...b,
      previousRevenue: previousRevenue.toFixed(2),
      declining: previousRevenue > 0 && Number(b.revenue) < previousRevenue,
    };
  });

  const answer =
    rows.length === 0
      ? 'No branch sales were recorded this month yet.'
      : [
          'Branch sales performance this month (vs. last month):',
          ...rows.map(
            (r) =>
              `- ${r.branchName}: ${formatMoney(r.revenue, current.currency)} ` +
              `from ${r.orderCount} orders (last month ` +
              `${formatMoney(r.previousRevenue, current.currency)}` +
              `${r.declining ? ', declining' : ''})`,
          ),
        ].join('\n');

  return { tool: 'branch_sales', source: 'dashboard.orders', data: rows, answer };
}

export async function revenueSummary(
  dashboard: DashboardService,
  period: AnalyticsPeriod,
): Promise<AnalyticsToolResult> {
  const summary = await dashboard.summary({
    from: period.from,
    to: period.to,
  });

  const data = {
    totalRevenue: summary.totalRevenue,
    totalOrders: summary.totalOrders,
    newCustomers: summary.newCustomers,
    currency: summary.currency,
  };

  const answer =
    summary.totalOrders === 0
      ? 'No orders have been recorded this month yet.'
      : `Revenue this month: ${formatMoney(summary.totalRevenue, summary.currency)} ` +
        `(completed orders) across ${summary.totalOrders} total orders, ` +
        `with ${summary.newCustomers} new customers.`;

  return {
    tool: 'revenue_summary',
    source: 'dashboard.summary',
    data,
    answer,
  };
}

export async function lowStock(
  dashboard: DashboardService,
): Promise<AnalyticsToolResult> {
  const inventory = await dashboard.inventory({});
  const data = {
    lowStock: inventory.lowStock,
    outOfStock: inventory.outOfStock,
  };

  const lines: string[] = [];
  if (inventory.outOfStock.length > 0) {
    lines.push('Out of stock:');
    lines.push(
      ...inventory.outOfStock.map(
        (r) => `- ${r.name} (${r.sku}) at ${r.branchName}`,
      ),
    );
  }
  if (inventory.lowStock.length > 0) {
    lines.push('Low stock (at or below reorder level):');
    lines.push(
      ...inventory.lowStock.map(
        (r) =>
          `- ${r.name} (${r.sku}) at ${r.branchName}: ${r.availableQuantity} ` +
          `available (reorder at ${r.reorderLevel})`,
      ),
    );
  }

  const answer =
    lines.length === 0
      ? 'All tracked items are above their reorder levels. No stock alerts right now.'
      : lines.join('\n');

  return { tool: 'low_stock', source: 'dashboard.inventory', data, answer };
}

export async function pendingApprovals(
  dashboard: DashboardService,
  period: AnalyticsPeriod,
): Promise<AnalyticsToolResult> {
  const summary = await dashboard.summary({
    from: period.from,
    to: period.to,
  });
  const count = summary.pendingApprovals;

  const answer =
    count === 0
      ? 'There are no orders pending approval right now.'
      : `There ${count === 1 ? 'is 1 order' : `are ${count} orders`} pending approval.`;

  return {
    tool: 'pending_approvals',
    source: 'dashboard.summary',
    data: { count },
    answer,
  };
}
