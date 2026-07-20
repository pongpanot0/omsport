'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Order } from '@repo/types';
import Link from 'next/link';
import { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Download, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/shared/data-table';
import { SearchInput } from '@/components/shared/search-input';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  FilterDropdown,
  PageHeader,
  PaginationControls,
} from '@/components/shared/filter-dropdown';
import { useBranches } from '@/features/branches/hooks/use-branches';
import { useOrders } from '@/features/orders/hooks/use-orders';

function formatMoney(value: string, currency: string) {
  return `${Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function exportOrdersCsv(orders: Order[]) {
  const quote = (value: string | number | undefined) =>
    `"${String(value ?? '').replaceAll('"', '""')}"`;
  const rows = [
    ['Order number', 'Customer', 'Branch', 'Status', 'Total', 'Currency', 'Created'],
    ...orders.map((order) => [
      order.orderNumber,
      order.customer?.name,
      order.branch?.name,
      order.status,
      order.total,
      order.currency,
      new Date(order.createdAt).toISOString(),
    ]),
  ];
  const blob = new Blob([rows.map((row) => row.map(quote).join(',')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'orders-export.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function OrdersPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get('page') ?? '1');
  const search = searchParams.get('search') ?? '';
  const status = searchParams.get('status') ?? '';
  const branchId = searchParams.get('branchId') ?? '';

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    router.push(`/orders?${next.toString()}`);
  };

  const listQuery = useOrders({
    page,
    pageSize: 20,
    search: search || undefined,
    status: (status || undefined) as never,
    branchId: branchId || undefined,
  });

  const branchesQuery = useBranches({ pageSize: 100 });

  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: 'orderNumber',
        header: 'Order Number',
        cell: ({ row }) => (
          <Link
            href={`/orders/${row.original.id}`}
            className="font-medium text-primary hover:underline"
          >
            {row.original.orderNumber}
          </Link>
        ),
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: ({ row }) => row.original.customer?.name ?? '—',
      },
      {
        id: 'branch',
        header: 'Branch',
        cell: ({ row }) => row.original.branch?.name ?? '—',
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) =>
          formatMoney(row.original.total, row.original.currency),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ row }) =>
          new Date(row.original.createdAt).toLocaleDateString(),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableHiding: false,
        cell: ({ row }) => (
          <Button asChild size="sm" variant="outline">
            <Link href={`/orders/${row.original.id}`}>View</Link>
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders"
        description="Sales orders across all branches"
        actions={<div className="flex gap-2">
          <Button variant="outline" onClick={() => exportOrdersCsv(listQuery.data?.data ?? [])} disabled={!listQuery.data?.data.length}>
            <Download className="h-4 w-4" />Export CSV
          </Button>
          <Button asChild>
            <Link href="/orders/new"><Plus className="h-4 w-4" />New order</Link>
          </Button>
        </div>}
      />

      <div className="grid items-end gap-3 md:grid-cols-4">
        <SearchInput
          value={search}
          onChange={(value) => setParam('search', value)}
          placeholder="Search order number…"
          className="md:col-span-2"
        />
        <FilterDropdown
          label="Status"
          value={status}
          onChange={(value) => setParam('status', value)}
          options={[
            { label: 'All', value: '' },
            { label: 'Draft', value: 'DRAFT' },
            { label: 'Pending approval', value: 'PENDING_APPROVAL' },
            { label: 'Approved', value: 'APPROVED' },
            { label: 'Processing', value: 'PROCESSING' },
            { label: 'Completed', value: 'COMPLETED' },
            { label: 'Rejected', value: 'REJECTED' },
            { label: 'Cancelled', value: 'CANCELLED' },
          ]}
        />
        <FilterDropdown
          label="Branch"
          value={branchId}
          onChange={(value) => setParam('branchId', value)}
          options={[
            { label: 'All', value: '' },
            ...(branchesQuery.data?.data ?? []).map((branch) => ({
              label: branch.name,
              value: branch.id,
            })),
          ]}
        />
      </div>

      {listQuery.isLoading ? (
        <div className="rounded-xl border bg-card p-8 text-sm text-muted-foreground">
          Loading orders…
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load orders
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={listQuery.data?.data ?? []}
            storageKey="orders"
            emptyTitle="No orders"
            emptyDescription="Try adjusting filters or create a new order."
          />
          <PaginationControls
            page={listQuery.data?.meta.page ?? 1}
            totalPages={listQuery.data?.meta.totalPages ?? 1}
            onPageChange={(nextPage) => setParam('page', String(nextPage))}
          />
        </>
      )}
    </div>
  );
}
