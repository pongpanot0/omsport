'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Product } from '@repo/types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ImageIcon, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DataTable } from '@/components/shared/data-table';
import { SearchInput } from '@/components/shared/search-input';
import { StatusBadge } from '@/components/shared/status-badge';
import { FormModal } from '@/components/shared/form-modal';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import {
  FilterDropdown,
  PageHeader,
  PaginationControls,
} from '@/components/shared/filter-dropdown';
import { ApiError } from '@/lib/api-client';
import { uploadsApi } from '@/lib/business-api';
import {
  useCreateProduct,
  useDeleteProduct,
  useProducts,
} from '@/features/products/hooks/use-products';
import { useCategories } from '@/features/categories/hooks/use-categories';

function formatMoney(value: string) {
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const INITIAL_FORM = {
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

export function ProductsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get('page') ?? '1');
  const search = searchParams.get('search') ?? '';
  const status = searchParams.get('status') ?? '';
  const categoryId = searchParams.get('categoryId') ?? '';

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [imageUploading, setImageUploading] = useState(false);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    router.push(`/products?${next.toString()}`);
  };

  const listQuery = useProducts({
    page,
    pageSize: 20,
    search: search || undefined,
    status: (status || undefined) as never,
    categoryId: categoryId || undefined,
  });

  const categoriesQuery = useCategories();

  const createMutation = useCreateProduct({
    onSuccess: () => {
      toast.success('Product created');
      setCreateOpen(false);
      setForm(INITIAL_FORM);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to create product',
      );
    },
  });

  const deleteMutation = useDeleteProduct({
    onSuccess: () => {
      toast.success('Product archived');
      setDeleteId(null);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to delete product',
      );
    },
  });

  const columns = useMemo<ColumnDef<Product>[]>(
    () => [
      {
        id: 'image',
        header: 'Image',
        enableHiding: false,
        cell: ({ row }) =>
          row.original.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={row.original.imageUrl}
              alt={row.original.name}
              className="h-10 w-10 rounded-md border object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-md border bg-muted">
              <ImageIcon className="h-4 w-4 text-muted-foreground" />
            </div>
          ),
      },
      { accessorKey: 'sku', header: 'SKU' },
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <Link
            href={`/products/${row.original.id}`}
            className="font-medium text-primary hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        id: 'category',
        header: 'Category',
        cell: ({ row }) => row.original.category?.name ?? '—',
      },
      {
        accessorKey: 'sellPrice',
        header: 'Price',
        cell: ({ row }) => formatMoney(row.original.sellPrice),
      },
      {
        id: 'stock',
        header: 'Stock',
        cell: ({ row }) => row.original.totalStock ?? '—',
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: 'Actions',
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href={`/products/${row.original.id}`}>View</Link>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteId(row.original.id)}
            >
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products"
        description="Catalog and inventory for your organization"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New product
          </Button>
        }
      />

      <div className="grid items-end gap-3 md:grid-cols-4">
        <SearchInput
          value={search}
          onChange={(value) => setParam('search', value)}
          placeholder="Search SKU or name…"
          className="md:col-span-2"
        />
        <FilterDropdown
          label="Status"
          value={status}
          onChange={(value) => setParam('status', value)}
          options={[
            { label: 'All', value: '' },
            { label: 'Active', value: 'ACTIVE' },
            { label: 'Draft', value: 'DRAFT' },
            { label: 'Archived', value: 'ARCHIVED' },
          ]}
        />
        <FilterDropdown
          label="Category"
          value={categoryId}
          onChange={(value) => setParam('categoryId', value)}
          options={[
            { label: 'All', value: '' },
            ...(categoriesQuery.data ?? []).map((category) => ({
              label: category.name,
              value: category.id,
            })),
          ]}
        />
      </div>

      {listQuery.isLoading ? (
        <div className="rounded-xl border bg-card p-8 text-sm text-muted-foreground">
          Loading products…
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load products
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={listQuery.data?.data ?? []}
            storageKey="products"
            emptyTitle="No products"
            emptyDescription="Try adjusting filters or create a new product."
          />
          <PaginationControls
            page={listQuery.data?.meta.page ?? 1}
            totalPages={listQuery.data?.meta.totalPages ?? 1}
            onPageChange={(nextPage) => setParam('page', String(nextPage))}
          />
        </>
      )}

      <FormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create product"
        description="Add a new catalog item"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate({
              sku: form.sku,
              name: form.name,
              description: form.description || null,
              categoryId: form.categoryId || null,
              unit: form.unit || 'unit',
              costPrice: form.costPrice || '0',
              sellPrice: form.sellPrice || '0',
              imageUrl: form.imageUrl || null,
              status: form.status as 'ACTIVE' | 'DRAFT' | 'ARCHIVED',
            });
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>SKU</Label>
              <Input
                required
                value={form.sku}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sku: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Unit</Label>
              <Input
                value={form.unit}
                onChange={(e) =>
                  setForm((f) => ({ ...f, unit: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Name</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Cost price</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.costPrice}
                onChange={(e) =>
                  setForm((f) => ({ ...f, costPrice: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Sell price</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.sellPrice}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sellPrice: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Category</Label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.categoryId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, categoryId: e.target.value }))
                }
              >
                <option value="">No category</option>
                {(categoriesQuery.data ?? []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value }))
                }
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
                  toast.error(
                    error instanceof ApiError ? error.message : 'Image upload failed',
                  );
                } finally {
                  setImageUploading(false);
                }
              }}
            />
            <Input
              type="url"
              placeholder="Or paste an image URL"
              value={form.imageUrl}
              onChange={(e) =>
                setForm((f) => ({ ...f, imageUrl: e.target.value }))
              }
            />
            {imageUploading ? (
              <p className="text-xs text-muted-foreground">Uploading image…</p>
            ) : null}
          </div>
          <Button
            type="submit"
            className="w-full"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? 'Creating…' : 'Create'}
          </Button>
        </form>
      </FormModal>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Archive product?"
        description="This soft-deletes the product while preserving order history."
        confirmLabel="Archive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
      />
    </div>
  );
}
