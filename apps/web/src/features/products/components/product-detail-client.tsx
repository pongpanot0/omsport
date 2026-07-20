'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Inventory, InventoryMovement, Order } from '@repo/types';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ImageIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { ApiError } from '@/lib/api-client';
import { uploadsApi } from '@/lib/business-api';
import { cn } from '@/lib/utils';
import { useCategories } from '@/features/categories/hooks/use-categories';
import {
  useAdjustInventory,
  useProduct,
  useProductActivity,
  useProductMovements,
  useProductOrders,
  useUpdateProduct,
} from '@/features/products/hooks/use-products';

function formatMoney(value: string) {
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateTime(value: Date | string) {
  return new Date(value).toLocaleString();
}

const TABS = ['Overview', 'Inventory', 'Orders', 'Activity'] as const;
type Tab = (typeof TABS)[number];

type ProductForm = {
  sku: string;
  name: string;
  description: string;
  categoryId: string;
  unit: string;
  costPrice: string;
  sellPrice: string;
  imageUrl: string;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
};

const INITIAL_FORM: ProductForm = {
  sku: '',
  name: '',
  description: '',
  categoryId: '',
  unit: 'unit',
  costPrice: '0',
  sellPrice: '0',
  imageUrl: '',
  status: 'ACTIVE',
};

export function ProductDetailClient({ productId }: { productId: string }) {
  const [tab, setTab] = useState<Tab>('Overview');
  const [form, setForm] = useState<ProductForm>(INITIAL_FORM);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    quantityDelta: '',
    reason: '',
  });

  const productQuery = useProduct(productId);
  const categoriesQuery = useCategories();
  const activityQuery = useProductActivity(productId);
  const ordersQuery = useProductOrders(productId, { pageSize: 20 });
  const inventories = productQuery.data?.inventories ?? [];

  useEffect(() => {
    const product = productQuery.data;
    if (!product) return;

    setForm({
      sku: product.sku,
      name: product.name,
      description: product.description ?? '',
      categoryId: product.categoryId ?? '',
      unit: product.unit,
      costPrice: product.costPrice,
      sellPrice: product.sellPrice,
      imageUrl: product.imageUrl ?? '',
      status: product.status,
    });
  }, [productQuery.data]);

  useEffect(() => {
    if (!selectedBranchId && inventories.length > 0) {
      setSelectedBranchId(inventories[0]!.branchId);
    }
  }, [selectedBranchId, inventories]);

  const movementsQuery = useProductMovements(productId, selectedBranchId);

  const adjustMutation = useAdjustInventory(productId, selectedBranchId, {
    onSuccess: () => {
      toast.success('Stock adjusted');
      setAdjustForm({ quantityDelta: '', reason: '' });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to adjust stock',
      );
    },
  });

  const updateMutation = useUpdateProduct(productId, {
    onSuccess: () => {
      toast.success('Product updated');
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to update product',
      );
    },
  });

  const inventoryColumns = useMemo<ColumnDef<Inventory>[]>(
    () => [
      {
        id: 'branch',
        header: 'Branch',
        cell: ({ row }) =>
          row.original.branch?.name ?? row.original.branchId,
      },
      {
        accessorKey: 'quantityOnHand',
        header: 'On hand',
      },
      {
        accessorKey: 'reservedQuantity',
        header: 'Reserved',
      },
      {
        accessorKey: 'availableQuantity',
        header: 'Available',
        cell: ({ row }) => (
          <span
            className={
              row.original.availableQuantity <= row.original.reorderLevel
                ? 'font-medium text-destructive'
                : undefined
            }
          >
            {row.original.availableQuantity}
          </span>
        ),
      },
      {
        accessorKey: 'reorderLevel',
        header: 'Reorder level',
      },
    ],
    [],
  );

  const movementColumns = useMemo<ColumnDef<InventoryMovement>[]>(
    () => [
      {
        accessorKey: 'type',
        header: 'Type',
        cell: ({ row }) => (
          <span>
            {row.original.type}
            {row.original.quantity !== 0
              ? ` (${row.original.quantity > 0 ? '+' : ''}${row.original.quantity})`
              : ''}
          </span>
        ),
      },
      {
        id: 'change',
        header: 'On hand',
        cell: ({ row }) =>
          `${row.original.quantityBefore} → ${row.original.quantityAfter}`,
      },
      {
        accessorKey: 'reason',
        header: 'Reason',
        cell: ({ row }) => row.original.reason ?? '—',
      },
      {
        accessorKey: 'createdAt',
        header: 'When',
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
    ],
    [],
  );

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
        id: 'customer',
        header: 'Customer',
        cell: ({ row }) => row.original.customer?.name ?? '—',
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) =>
          `${formatMoney(row.original.total)} ${row.original.currency}`,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
    ],
    [],
  );

  if (productQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (productQuery.isError || !productQuery.data) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6">
        <h2 className="font-semibold text-destructive">
          Failed to load product
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {productQuery.error instanceof ApiError
            ? productQuery.error.message
            : 'An unexpected error occurred.'}
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/products">Back to products</Link>
        </Button>
      </div>
    );
  }

  const product = productQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/products">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-12 w-12 rounded-md border object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-md border bg-muted">
              <ImageIcon className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">
                {product.name}
              </h1>
              <StatusBadge status={product.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              SKU {product.sku}
              {product.category ? ` · ${product.category.name}` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={cn(
              'border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              tab === item
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Product information</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                updateMutation.mutate({
                  sku: form.sku,
                  name: form.name,
                  description: form.description || null,
                  categoryId: form.categoryId || null,
                  unit: form.unit || 'unit',
                  costPrice: form.costPrice || '0',
                  sellPrice: form.sellPrice || '0',
                  imageUrl: form.imageUrl || null,
                  status: form.status,
                });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>SKU</Label>
                  <Input required value={form.sku} onChange={(e) => setForm((current) => ({ ...current, sku: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Unit</Label>
                  <Input value={form.unit} onChange={(e) => setForm((current) => ({ ...current, unit: e.target.value }))} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Name</Label>
                <Input required value={form.name} onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea rows={3} value={form.description} onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Cost price</Label>
                  <Input type="number" min="0" step="0.01" value={form.costPrice} onChange={(e) => setForm((current) => ({ ...current, costPrice: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Sell price</Label>
                  <Input type="number" min="0" step="0.01" value={form.sellPrice} onChange={(e) => setForm((current) => ({ ...current, sellPrice: e.target.value }))} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Category</Label>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.categoryId}
                    onChange={(e) => setForm((current) => ({ ...current, categoryId: e.target.value }))}
                  >
                    <option value="">No category</option>
                    {(categoriesQuery.data ?? []).map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Status</Label>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.status}
                    onChange={(e) => setForm((current) => ({ ...current, status: e.target.value as ProductForm['status'] }))}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="DRAFT">Draft</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Product image</Label>
                <Input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={imageUploading}
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    setImageUploading(true);
                    try {
                      const uploaded = await uploadsApi.uploadProductImage(file);
                      setForm((current) => ({ ...current, imageUrl: uploaded.url }));
                      toast.success('Image uploaded');
                    } catch (error) {
                      toast.error(error instanceof ApiError ? error.message : 'Image upload failed');
                    } finally {
                      setImageUploading(false);
                    }
                  }}
                />
                <Input type="url" placeholder="Or paste an image URL" value={form.imageUrl} onChange={(e) => setForm((current) => ({ ...current, imageUrl: e.target.value }))} />
                {imageUploading ? <p className="text-xs text-muted-foreground">Uploading image…</p> : null}
              </div>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === 'Inventory' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Inventory by branch</CardTitle>
              <CardDescription>
                On-hand, reserved and available quantities per branch
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={inventoryColumns}
                data={inventories}
                emptyTitle="No inventory"
                emptyDescription="No inventory records for this product yet."
              />
            </CardContent>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Adjust stock</CardTitle>
                <CardDescription>
                  Apply a manual adjustment to a branch&apos;s on-hand quantity
                </CardDescription>
              </CardHeader>
              <CardContent>
                {inventories.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Stock adjustments require an inventory record.
                  </p>
                ) : (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const quantityDelta = Number(adjustForm.quantityDelta);
                      if (!Number.isInteger(quantityDelta) || quantityDelta === 0) {
                        toast.error('Quantity delta must be a non-zero integer');
                        return;
                      }
                      adjustMutation.mutate({
                        quantityDelta,
                        reason: adjustForm.reason.trim(),
                      });
                    }}
                  >
                    <div className="space-y-2">
                      <Label>Branch</Label>
                      <select
                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                        value={selectedBranchId}
                        onChange={(e) => setSelectedBranchId(e.target.value)}
                      >
                        {inventories.map((inventory) => (
                          <option key={inventory.branchId} value={inventory.branchId}>
                            {inventory.branch?.name ?? inventory.branchId}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label>Quantity delta</Label>
                      <Input required type="number" step="1" placeholder="e.g. 10 or -5" value={adjustForm.quantityDelta} onChange={(e) => setAdjustForm((current) => ({ ...current, quantityDelta: e.target.value }))} />
                    </div>
                    <div className="space-y-2">
                      <Label>Reason</Label>
                      <Input required maxLength={255} placeholder="e.g. Stock count correction" value={adjustForm.reason} onChange={(e) => setAdjustForm((current) => ({ ...current, reason: e.target.value }))} />
                    </div>
                    <Button type="submit" disabled={adjustMutation.isPending || !selectedBranchId}>
                      {adjustMutation.isPending ? 'Adjusting…' : 'Adjust stock'}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Stock movements</CardTitle>
                <CardDescription>History for the selected branch</CardDescription>
              </CardHeader>
              <CardContent>
                {!selectedBranchId ? (
                  <p className="text-sm text-muted-foreground">Select a branch to view movements.</p>
                ) : movementsQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">Loading movements…</p>
                ) : movementsQuery.isError ? (
                  <p className="text-sm text-destructive">Failed to load movements</p>
                ) : (
                  <DataTable columns={movementColumns} data={movementsQuery.data ?? []} emptyTitle="No movements" emptyDescription="No movements recorded for this branch." />
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === 'Orders' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Related orders</CardTitle>
            <CardDescription>Orders that include this product</CardDescription>
          </CardHeader>
          <CardContent>
            {ordersQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading orders…</p>
            ) : ordersQuery.isError ? (
              <p className="text-sm text-destructive">Failed to load orders</p>
            ) : (
              <DataTable columns={orderColumns} data={ordersQuery.data?.data ?? []} emptyTitle="No orders" emptyDescription="No orders include this product yet." />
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
              <p className="text-sm text-muted-foreground">Loading activity…</p>
            ) : activityQuery.isError ? (
              <p className="text-sm text-destructive">Failed to load activity</p>
            ) : (activityQuery.data?.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l pl-4">
                {activityQuery.data!.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                    <p className="text-sm">{entry.summary}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {entry.actor ? `${entry.actor.firstName} ${entry.actor.lastName} · ` : ''}
                      {formatDateTime(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
