'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { CustomerNote, Order } from '@repo/types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DataTable } from '@/components/shared/data-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  useAddCustomerNote,
  useCustomer,
  useCustomerActivity,
  useCustomerNotes,
  useCustomerOrders,
} from '@/features/customers/hooks/use-customers';

const TABS = ['Overview', 'Orders', 'Activity', 'Notes'] as const;
type Tab = (typeof TABS)[number];

function formatMoney(value: string, currency = 'THB') {
  return `${Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function formatDateTime(value: Date | string) {
  return new Date(value).toLocaleString();
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium">{value ?? '—'}</span>
    </div>
  );
}

export function CustomerDetailClient({ customerId }: { customerId: string }) {
  const [tab, setTab] = useState<Tab>('Overview');
  const [noteBody, setNoteBody] = useState('');

  const customerQuery = useCustomer(customerId);
  const notesQuery = useCustomerNotes(customerId);
  const activityQuery = useCustomerActivity(customerId);
  const ordersQuery = useCustomerOrders(customerId, { pageSize: 50 });

  const addNoteMutation = useAddCustomerNote(customerId, {
    onSuccess: () => {
      toast.success('Note added');
      setNoteBody('');
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to add note',
      );
    },
  });

  const orderColumns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: 'orderNumber',
        header: 'Order',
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
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ row }) => formatDateTime(row.original.createdAt),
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
    ],
    [],
  );

  const noteColumns = useMemo<ColumnDef<CustomerNote>[]>(
    () => [
      {
        accessorKey: 'body',
        header: 'Note',
        cell: ({ row }) => (
          <p className="whitespace-pre-wrap text-sm">{row.original.body}</p>
        ),
      },
      {
        id: 'author',
        header: 'Author',
        cell: ({ row }) =>
          row.original.author
            ? `${row.original.author.firstName} ${row.original.author.lastName}`
            : '—',
      },
      {
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
    ],
    [],
  );

  if (customerQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (customerQuery.isError || !customerQuery.data) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6">
        <h2 className="font-semibold text-destructive">
          Failed to load customer
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {customerQuery.error instanceof ApiError
            ? customerQuery.error.message
            : 'An unexpected error occurred.'}
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/customers">Back to customers</Link>
        </Button>
      </div>
    );
  }

  const customer = customerQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/customers">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">
                {customer.name}
              </h1>
              <StatusBadge status={customer.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {customer.customerCode}
              {customer.companyName ? ` · ${customer.companyName}` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              tab === t
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Contact information</CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              <InfoRow label="Email" value={customer.email} />
              <InfoRow label="Phone" value={customer.phone} />
              <InfoRow label="Address" value={customer.address} />
              <InfoRow label="Tax ID" value={customer.taxId} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Record details</CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              <InfoRow label="Customer code" value={customer.customerCode} />
              <InfoRow
                label="Type"
                value={
                  customer.customerType === 'COMPANY' ? 'Company' : 'Individual'
                }
              />
              <InfoRow
                label="Status"
                value={<StatusBadge status={customer.status} />}
              />
              <InfoRow
                label="Created"
                value={formatDateTime(customer.createdAt)}
              />
              <InfoRow
                label="Last updated"
                value={formatDateTime(customer.updatedAt)}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'Orders' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {ordersQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading orders…</p>
            ) : ordersQuery.isError ? (
              <p className="text-sm text-destructive">Failed to load orders</p>
            ) : (
              <DataTable
                columns={orderColumns}
                data={ordersQuery.data?.data ?? []}
                emptyTitle="No orders"
                emptyDescription="No orders for this customer yet."
              />
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'Activity' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activityQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading activity…
              </p>
            ) : activityQuery.isError ? (
              <p className="text-sm text-destructive">
                Failed to load activity
              </p>
            ) : (activityQuery.data?.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">
                No activity recorded yet.
              </p>
            ) : (
              <ol className="relative space-y-4 border-l pl-4">
                {activityQuery.data!.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                    <p className="text-sm">{entry.summary}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {entry.actor
                        ? `${entry.actor.firstName} ${entry.actor.lastName} · `
                        : ''}
                      {formatDateTime(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'Notes' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add note</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const body = noteBody.trim();
                  if (!body) return;
                  addNoteMutation.mutate(body);
                }}
              >
                <Textarea
                  required
                  rows={3}
                  placeholder="Write a note about this customer…"
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                />
                <Button
                  type="submit"
                  disabled={addNoteMutation.isPending || !noteBody.trim()}
                >
                  {addNoteMutation.isPending ? 'Saving…' : 'Add note'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Notes</CardTitle>
            </CardHeader>
            <CardContent>
              {notesQuery.isLoading ? (
                <p className="text-sm text-muted-foreground">Loading notes…</p>
              ) : notesQuery.isError ? (
                <p className="text-sm text-destructive">Failed to load notes</p>
              ) : (
                <DataTable
                  columns={noteColumns}
                  data={notesQuery.data ?? []}
                  emptyTitle="No notes"
                  emptyDescription="No notes yet. Add the first one above."
                />
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
