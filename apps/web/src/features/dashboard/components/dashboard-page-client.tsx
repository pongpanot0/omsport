'use client';

import {
  AlertTriangle,
  CheckSquare,
  DollarSign,
  Package,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OrderStatus } from '@repo/types';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  FilterDropdown,
  PageHeader,
} from '@/components/shared/filter-dropdown';
import { useBranches } from '@/features/branches/hooks/use-branches';
import {
  useDashboardInventory,
  useDashboardOrders,
  useDashboardRevenue,
  useDashboardSummary,
} from '@/features/dashboard/hooks/use-dashboard';
import { useAuthStore } from '@/stores/auth-store';

const PERIODS = [
  { label: 'Last 30 days', value: '30d' },
  { label: 'This month', value: 'month' },
  { label: 'Last 90 days', value: '90d' },
  { label: 'This year', value: 'year' },
] as const;

type PeriodValue = (typeof PERIODS)[number]['value'];

const STATUS_COLORS: Record<OrderStatus, string> = {
  DRAFT: '#94a3b8',
  PENDING_APPROVAL: '#f59e0b',
  APPROVED: '#3b82f6',
  PROCESSING: '#8b5cf6',
  COMPLETED: '#10b981',
  REJECTED: '#ef4444',
  CANCELLED: '#6b7280',
};

function periodStart(period: PeriodValue): string {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === '30d') start.setDate(start.getDate() - 30);
  else if (period === '90d') start.setDate(start.getDate() - 90);
  else if (period === 'month') start.setDate(1);
  else start.setMonth(0, 1);
  return start.toISOString();
}

function formatMoney(value: string, currency?: string) {
  const formatted = Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency ? `${formatted} ${currency}` : formatted;
}

function formatCompact(value: string) {
  return Number(value).toLocaleString(undefined, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

function ChartCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border bg-card p-5 shadow-sm ${className ?? ''}`}>
      <div className="mb-4">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function ErrorPanel({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
      {message}
    </div>
  );
}

const tooltipStyle = {
  backgroundColor: 'hsl(var(--popover))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '0.5rem',
  fontSize: '12px',
  color: 'hsl(var(--popover-foreground))',
};

export function DashboardPageClient() {
  const user = useAuthStore((s) => s.user);
  const [period, setPeriod] = useState<PeriodValue>('30d');
  const [branchId, setBranchId] = useState('');

  const from = useMemo(() => periodStart(period), [period]);
  const rangeParams = useMemo(
    () => ({ from, branchId: branchId || undefined }),
    [from, branchId],
  );

  const summaryQuery = useDashboardSummary(rangeParams);
  const revenueQuery = useDashboardRevenue({
    ...rangeParams,
    granularity: period === 'year' ? 'month' : 'day',
    compare: 'previous_period',
  });
  const ordersQuery = useDashboardOrders(rangeParams);
  const inventoryQuery = useDashboardInventory({
    branchId: branchId || undefined,
  });
  const branchesQuery = useBranches({ pageSize: 100 });

  const summary = summaryQuery.data;
  const currency = summary?.currency ?? 'THB';

  const kpis = summary
    ? [
        {
          label: 'Revenue',
          value: formatMoney(summary.totalRevenue, currency),
          icon: DollarSign,
        },
        {
          label: 'Orders',
          value: summary.totalOrders.toLocaleString(),
          icon: ShoppingCart,
        },
        {
          label: 'New customers',
          value: summary.newCustomers.toLocaleString(),
          icon: UserPlus,
        },
        {
          label: 'Inventory value',
          value: formatMoney(summary.inventoryValue, currency),
          icon: Package,
        },
        {
          label: 'Pending approvals',
          value: summary.pendingApprovals.toLocaleString(),
          icon: CheckSquare,
          href: '/approvals',
        },
      ]
    : null;

  const revenueSeries = useMemo(
    () =>
      (revenueQuery.data?.series ?? []).map((point) => ({
        date: point.date,
        revenue: Number(point.revenue),
        previous:
          point.previousRevenue !== undefined
            ? Number(point.previousRevenue)
            : undefined,
      })),
    [revenueQuery.data],
  );

  const revenueDelta = useMemo(() => {
    const data = revenueQuery.data;
    if (!data?.previousTotal) return null;
    const current = Number(data.total);
    const previous = Number(data.previousTotal);
    if (previous === 0) return null;
    return ((current - previous) / previous) * 100;
  }, [revenueQuery.data]);

  const statusData = useMemo(
    () =>
      (ordersQuery.data?.byStatus ?? [])
        .filter((s) => s.count > 0)
        .map((s) => ({
          name: s.status.replaceAll('_', ' '),
          status: s.status,
          value: s.count,
        })),
    [ordersQuery.data],
  );

  const branchData = useMemo(
    () =>
      (ordersQuery.data?.salesByBranch ?? []).map((b) => ({
        name: b.branchName,
        revenue: Number(b.revenue),
        orders: b.orderCount,
      })),
    [ordersQuery.data],
  );

  const alerts = inventoryQuery.data
    ? [
        ...inventoryQuery.data.outOfStock.map((item) => ({
          ...item,
          kind: 'out' as const,
        })),
        ...inventoryQuery.data.lowStock.map((item) => ({
          ...item,
          kind: 'low' as const,
        })),
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Welcome back, ${user?.firstName ?? 'there'}. Here's how ${
          user?.organization.name ?? 'your business'
        } is performing.`}
        actions={
          <div className="flex gap-3">
            <FilterDropdown
              label="Period"
              value={period}
              onChange={(value) => setPeriod(value as PeriodValue)}
              options={PERIODS.map((p) => ({ label: p.label, value: p.value }))}
            />
            <FilterDropdown
              label="Branch"
              value={branchId}
              onChange={setBranchId}
              options={[
                { label: 'All branches', value: '' },
                ...(branchesQuery.data?.data ?? []).map((branch) => ({
                  label: branch.name,
                  value: branch.id,
                })),
              ]}
            />
          </div>
        }
      />

      {/* KPI cards */}
      {summaryQuery.isError ? (
        <ErrorPanel message="Failed to load summary metrics" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kpis
            ? kpis.map((kpi) => {
                const Icon = kpi.icon;
                const card = (
                  <div
                    key={kpi.label}
                    className="rounded-xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {kpi.label}
                      </p>
                      <Icon className="h-4 w-4 text-muted-foreground/60" />
                    </div>
                    <p className="mt-2 truncate text-2xl font-semibold tracking-tight">
                      {kpi.value}
                    </p>
                  </div>
                );
                return kpi.href ? (
                  <Link key={kpi.label} href={kpi.href}>
                    {card}
                  </Link>
                ) : (
                  card
                );
              })
            : Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-[92px] rounded-xl" />
              ))}
        </div>
      )}

      {/* Revenue trend + order status */}
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          title="Revenue trend"
          description={
            revenueQuery.data
              ? `${formatMoney(revenueQuery.data.total, currency)} total in period`
              : undefined
          }
          className="lg:col-span-2"
        >
          {revenueDelta !== null ? (
            <div className="mb-3 flex items-center gap-1 text-xs font-medium">
              {revenueDelta >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-red-600" />
              )}
              <span
                className={
                  revenueDelta >= 0 ? 'text-emerald-600' : 'text-red-600'
                }
              >
                {revenueDelta >= 0 ? '+' : ''}
                {revenueDelta.toFixed(1)}%
              </span>
              <span className="text-muted-foreground">vs previous period</span>
            </div>
          ) : null}
          {revenueQuery.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : revenueQuery.isError ? (
            <ErrorPanel message="Failed to load revenue data" />
          ) : revenueSeries.length === 0 ? (
            <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">
              No revenue in this period.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={256}>
              <AreaChart data={revenueSeries}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="hsl(var(--primary))"
                      stopOpacity={0.25}
                    />
                    <stop
                      offset="95%"
                      stopColor="hsl(var(--primary))"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={32}
                />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => formatCompact(String(v))}
                  width={48}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number, name: string) => [
                    formatMoney(String(value), currency),
                    name === 'previous' ? 'Previous period' : 'Revenue',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="previous"
                  stroke="hsl(var(--muted-foreground))"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  fill="url(#revFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Orders by status"
          description={
            ordersQuery.data
              ? `${ordersQuery.data.pending} pending · ${ordersQuery.data.completed} completed`
              : undefined
          }
        >
          {ordersQuery.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : ordersQuery.isError ? (
            <ErrorPanel message="Failed to load order analytics" />
          ) : statusData.length === 0 ? (
            <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">
              No orders in this period.
            </p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {statusData.map((entry) => (
                      <Cell
                        key={entry.status}
                        fill={STATUS_COLORS[entry.status]}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="mt-2 space-y-1.5">
                {statusData.map((entry) => (
                  <li
                    key={entry.status}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: STATUS_COLORS[entry.status],
                        }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-medium">{entry.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </ChartCard>
      </div>

      {/* Sales by branch + top products + customer ranking */}
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Sales by branch">
          {ordersQuery.isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : ordersQuery.isError ? (
            <ErrorPanel message="Failed to load branch sales" />
          ) : branchData.length === 0 ? (
            <p className="flex h-56 items-center justify-center text-sm text-muted-foreground">
              No branch sales in this period.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={224}>
              <BarChart data={branchData} layout="vertical">
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => formatCompact(String(v))}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={88}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number) => [
                    formatMoney(String(value), currency),
                    'Revenue',
                  ]}
                />
                <Bar
                  dataKey="revenue"
                  fill="hsl(var(--primary))"
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Top products" description="By revenue in period">
          {ordersQuery.isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : ordersQuery.isError ? (
            <ErrorPanel message="Failed to load top products" />
          ) : (ordersQuery.data?.topProducts.length ?? 0) === 0 ? (
            <p className="flex h-56 items-center justify-center text-sm text-muted-foreground">
              No product sales in this period.
            </p>
          ) : (
            <ol className="space-y-3">
              {ordersQuery.data?.topProducts.slice(0, 6).map((product, i) => (
                <li
                  key={product.productId}
                  className="flex items-center gap-3 text-sm"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${product.productId}`}
                      className="block truncate font-medium hover:text-primary hover:underline"
                    >
                      {product.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {product.sku} · {product.quantitySold} sold
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-medium">
                    {formatCompact(product.revenue)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </ChartCard>

        <ChartCard title="Top customers" description="By revenue in period">
          {ordersQuery.isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : ordersQuery.isError ? (
            <ErrorPanel message="Failed to load customer ranking" />
          ) : (ordersQuery.data?.customerRanking.length ?? 0) === 0 ? (
            <p className="flex h-56 items-center justify-center text-sm text-muted-foreground">
              No customer activity in this period.
            </p>
          ) : (
            <ol className="space-y-3">
              {ordersQuery.data?.customerRanking
                .slice(0, 6)
                .map((customer, i) => (
                  <li
                    key={customer.customerId}
                    className="flex items-center gap-3 text-sm"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/customers/${customer.customerId}`}
                        className="block truncate font-medium hover:text-primary hover:underline"
                      >
                        {customer.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {customer.customerCode} · {customer.orderCount} orders
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium">
                      {formatCompact(customer.revenue)}
                    </span>
                  </li>
                ))}
            </ol>
          )}
        </ChartCard>
      </div>

      {/* Inventory alerts */}
      <ChartCard
        title="Inventory alerts"
        description="Items out of stock or below reorder level"
      >
        {inventoryQuery.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : inventoryQuery.isError ? (
          <ErrorPanel message="Failed to load inventory alerts" />
        ) : alerts.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            All stock levels are healthy.
          </p>
        ) : (
          <ul className="divide-y">
            {alerts.slice(0, 8).map((item) => (
              <li
                key={`${item.productId}-${item.branchId}`}
                className="flex items-center gap-3 py-2.5 text-sm"
              >
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 ${
                    item.kind === 'out' ? 'text-red-500' : 'text-amber-500'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${item.productId}`}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {item.name}
                  </Link>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {item.sku} · {item.branchName}
                  </span>
                </div>
                <StatusBadge
                  status={item.kind === 'out' ? 'OUT_OF_STOCK' : 'LOW_STOCK'}
                />
                <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">
                  {item.availableQuantity} / {item.reorderLevel} min
                </span>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>
    </div>
  );
}
