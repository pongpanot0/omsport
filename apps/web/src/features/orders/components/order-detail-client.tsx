'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Order, OrderItem, OrderStatus } from '@repo/types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DataTable } from '@/components/shared/data-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { ordersApi } from '@/lib/business-api';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import {
  useOrder,
  useOrderHistory,
  useOrderTransition,
} from '@/features/orders/hooks/use-orders';

type TransitionAction = {
  key: string;
  label: string;
  variant: 'default' | 'outline' | 'destructive';
  confirmPrompt: string;
  mutate: (id: string, comment?: string) => Promise<Order>;
};

const APPROVER_ROLES = ['OWNER', 'ADMIN', 'MANAGER'];
const CANCELLABLE_STATUSES: OrderStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
];

function availableActions(
  status: OrderStatus,
  role: string | undefined,
): TransitionAction[] {
  const actions: TransitionAction[] = [];
  const canApprove = !!role && APPROVER_ROLES.includes(role);

  if (status === 'DRAFT') {
    actions.push({
      key: 'submit',
      label: 'Submit for approval',
      variant: 'default',
      confirmPrompt: 'Submit this order and reserve stock?',
      mutate: ordersApi.submit,
    });
  }
  if (status === 'PENDING_APPROVAL' && canApprove) {
    actions.push(
      {
        key: 'approve',
        label: 'Approve',
        variant: 'default',
        confirmPrompt: 'Approve this order?',
        mutate: ordersApi.approve,
      },
      {
        key: 'reject',
        label: 'Reject',
        variant: 'destructive',
        confirmPrompt: 'Reject this order and release reserved stock?',
        mutate: ordersApi.reject,
      },
    );
  }
  if (status === 'APPROVED') {
    actions.push({
      key: 'start-processing',
      label: 'Start processing',
      variant: 'default',
      confirmPrompt: 'Start processing this order?',
      mutate: ordersApi.startProcessing,
    });
  }
  if (status === 'PROCESSING') {
    actions.push({
      key: 'complete',
      label: 'Complete',
      variant: 'default',
      confirmPrompt: 'Complete this order and fulfill stock?',
      mutate: ordersApi.complete,
    });
  }
  if (CANCELLABLE_STATUSES.includes(status)) {
    actions.push({
      key: 'cancel',
      label: 'Cancel order',
      variant: 'outline',
      confirmPrompt: 'Cancel this order and release any reserved stock?',
      mutate: ordersApi.cancel,
    });
  }
  return actions;
}

function formatMoney(value: string, currency: string) {
  return `${Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function formatDateTime(value: Date | string) {
  return new Date(value).toLocaleString();
}

function formatStatus(status: OrderStatus) {
  return status.replaceAll('_', ' ').toLowerCase();
}

export function OrderDetailClient({ orderId }: { orderId: string }) {
  const role = useAuthStore((state) => state.user?.role);

  const [pendingAction, setPendingAction] = useState<TransitionAction | null>(
    null,
  );
  const [comment, setComment] = useState('');

  const orderQuery = useOrder(orderId);
  const historyQuery = useOrderHistory(orderId);

  const transitionMutation = useOrderTransition(orderId, {
    onSuccess: (updated) => {
      toast.success(
        `Order ${updated.status.replaceAll('_', ' ').toLowerCase()}`,
      );
      setPendingAction(null);
      setComment('');
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Transition failed',
      );
    },
  });

  const itemColumns = useMemo<ColumnDef<OrderItem>[]>(
    () => [
      {
        accessorKey: 'skuSnapshot',
        header: 'SKU',
      },
      {
        accessorKey: 'nameSnapshot',
        header: 'Product',
        cell: ({ row }) => (
          <Link
            href={`/products/${row.original.productId}`}
            className="text-primary hover:underline"
          >
            {row.original.nameSnapshot}
          </Link>
        ),
      },
      {
        accessorKey: 'quantity',
        header: 'Qty',
      },
      {
        accessorKey: 'unitPrice',
        header: 'Unit price',
        cell: ({ row }) =>
          formatMoney(
            row.original.unitPrice,
            orderQuery.data?.currency ?? 'THB',
          ),
      },
      {
        accessorKey: 'lineSubtotal',
        header: 'Subtotal',
        cell: ({ row }) =>
          formatMoney(
            row.original.lineSubtotal,
            orderQuery.data?.currency ?? 'THB',
          ),
      },
    ],
    [orderQuery.data?.currency],
  );

  if (orderQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6">
        <h2 className="font-semibold text-destructive">Failed to load order</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {orderQuery.error instanceof ApiError
            ? orderQuery.error.message
            : 'An unexpected error occurred.'}
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/orders">Back to orders</Link>
        </Button>
      </div>
    );
  }

  const order = orderQuery.data;
  const actions = availableActions(order.status, role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/orders">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">
                {order.orderNumber}
              </h1>
              <StatusBadge status={order.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {order.customer ? (
                <Link
                  href={`/customers/${order.customer.id}`}
                  className="hover:underline"
                >
                  {order.customer.name}
                </Link>
              ) : (
                '—'
              )}
              {order.branch ? ` · ${order.branch.name}` : ''} · Created{' '}
              {formatDateTime(order.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
          {actions.map((action) => (
            <Button
              key={action.key}
              variant={action.variant}
              onClick={() => {
                setComment('');
                setPendingAction(action);
              }}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Items</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={itemColumns}
              data={order.items ?? []}
              emptyTitle="No items"
              emptyDescription="No items on this order."
            />

            <div className="ml-auto mt-4 max-w-xs space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatMoney(order.subtotal, order.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span>
                  −{formatMoney(order.discountAmount, order.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Tax ({Number(order.taxRate)}%)
                </span>
                <span>{formatMoney(order.taxAmount, order.currency)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-semibold">
                <span>Total</span>
                <span>{formatMoney(order.total, order.currency)}</span>
              </div>
            </div>

            {order.notes ? (
              <div className="mt-4 rounded-md border bg-muted/40 p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Notes
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm">
                  {order.notes}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Timeline</CardTitle>
            <CardDescription>Status history for this order</CardDescription>
          </CardHeader>
          <CardContent>
            {historyQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading history…
              </p>
            ) : historyQuery.isError ? (
              <p className="text-sm text-destructive">
                Failed to load history
              </p>
            ) : (historyQuery.data?.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">
                No status changes recorded.
              </p>
            ) : (
              <ol className="relative space-y-4 border-l pl-4">
                {historyQuery.data!.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                    <div className="flex flex-wrap items-center gap-2">
                      {entry.fromStatus ? (
                        <>
                          <StatusBadge status={entry.fromStatus} />
                          <span className="text-xs text-muted-foreground">
                            to
                          </span>
                        </>
                      ) : null}
                      <StatusBadge status={entry.toStatus} />
                    </div>
                    {entry.comment ? (
                      <p className="mt-1 text-sm">{entry.comment}</p>
                    ) : null}
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {entry.changedBy
                        ? `${entry.changedBy.firstName} ${entry.changedBy.lastName} · `
                        : ''}
                      {formatDateTime(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      {pendingAction ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-lg">{pendingAction.label}</CardTitle>
            <CardDescription>{pendingAction.confirmPrompt}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              rows={2}
              placeholder="Optional comment…"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <div className="flex gap-2">
              <Button
                variant={pendingAction.variant}
                disabled={transitionMutation.isPending}
                onClick={() =>
                  transitionMutation.mutate({
                    action: pendingAction.mutate,
                    comment: comment.trim() || undefined,
                  })
                }
              >
                {transitionMutation.isPending
                  ? 'Working…'
                  : `Confirm ${pendingAction.label.toLowerCase()}`}
              </Button>
              <Button
                variant="ghost"
                disabled={transitionMutation.isPending}
                onClick={() => setPendingAction(null)}
              >
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <section className="print-invoice hidden" aria-label="Invoice">
        <header className="mb-8 flex items-start justify-between border-b pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Business Operations
            </p>
            <h1 className="mt-2 text-3xl font-bold">Invoice</h1>
          </div>
          <dl className="text-right text-sm">
            <div>
              <dt className="inline text-slate-500">Order </dt>
              <dd className="inline font-semibold">{order.orderNumber}</dd>
            </div>
            <div>
              <dt className="inline text-slate-500">Date </dt>
              <dd className="inline">{formatDateTime(order.createdAt)}</dd>
            </div>
            <div>
              <dt className="inline text-slate-500">Status </dt>
              <dd className="inline font-medium capitalize">
                {formatStatus(order.status)}
              </dd>
            </div>
          </dl>
        </header>

        <div className="mb-8 grid grid-cols-2 gap-8 text-sm">
          <div>
            <p className="mb-1 font-semibold">Customer</p>
            <p>{order.customer?.name ?? '—'}</p>
            <p className="text-slate-500">
              {order.customer?.customerCode ?? ''}
            </p>
          </div>
          <div>
            <p className="mb-1 font-semibold">Branch</p>
            <p>{order.branch?.name ?? '—'}</p>
            <p className="text-slate-500">{order.branch?.code ?? ''}</p>
          </div>
        </div>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-y bg-slate-50 text-left">
              <th className="px-3 py-2 font-semibold">Item</th>
              <th className="px-3 py-2 font-semibold">SKU</th>
              <th className="px-3 py-2 text-right font-semibold">Qty</th>
              <th className="px-3 py-2 text-right font-semibold">Unit price</th>
              <th className="px-3 py-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {(order.items ?? []).map((item) => (
              <tr key={item.id} className="border-b">
                <td className="px-3 py-2">{item.nameSnapshot}</td>
                <td className="px-3 py-2 text-slate-500">{item.skuSnapshot}</td>
                <td className="px-3 py-2 text-right">{item.quantity}</td>
                <td className="px-3 py-2 text-right">
                  {formatMoney(item.unitPrice, order.currency)}
                </td>
                <td className="px-3 py-2 text-right">
                  {formatMoney(item.lineSubtotal, order.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ml-auto mt-6 max-w-xs space-y-2 text-sm">
          <div className="flex justify-between gap-8">
            <dt>Subtotal</dt>
            <dd>{formatMoney(order.subtotal, order.currency)}</dd>
          </div>
          <div className="flex justify-between gap-8">
            <dt>Discount</dt>
            <dd>−{formatMoney(order.discountAmount, order.currency)}</dd>
          </div>
          <div className="flex justify-between gap-8">
            <dt>Tax ({Number(order.taxRate)}%)</dt>
            <dd>{formatMoney(order.taxAmount, order.currency)}</dd>
          </div>
          <div className="flex justify-between gap-8 border-t pt-2 text-base font-bold">
            <dt>Total</dt>
            <dd>{formatMoney(order.total, order.currency)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
