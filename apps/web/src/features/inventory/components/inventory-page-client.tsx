'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { Download, SlidersHorizontal, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import {
  FilterDropdown,
  PageHeader,
} from '@/components/shared/filter-dropdown';
import { FormModal } from '@/components/shared/form-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';
import {
  useInventory,
  useInventoryAdjustment,
  useInventoryImport,
  type InventoryRow,
} from '@/features/inventory/hooks/use-inventory';
import { useAuthStore } from '@/stores/auth-store';

function downloadCsv(filename: string, rows: string[][]) {
  const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const blob = new Blob([rows.map((row) => row.map(quote).join(',')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function InventoryPageClient() {
  const inventoryQuery = useInventory();
  const importInput = useRef<HTMLInputElement>(null);
  const role = useAuthStore((state) => state.user?.role);
  const canAdjust = ['OWNER', 'ADMIN', 'MANAGER'].includes(role ?? '');
  const [branchId, setBranchId] = useState('');
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);
  const [adjustForm, setAdjustForm] = useState({
    quantityDelta: '',
    reorderLevel: '',
    reason: '',
  });
  const adjustMutation = useInventoryAdjustment({
    onSuccess: () => {
      toast.success('Stock adjusted');
      setAdjusting(null);
      setAdjustForm({ quantityDelta: '', reorderLevel: '', reason: '' });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to adjust stock',
      );
    },
  });
  const importMutation = useInventoryImport({
    onSuccess: (result) => {
      const message = `${result.successCount} row${result.successCount === 1 ? '' : 's'} imported`;
      if (result.failureCount > 0) {
        toast.warning(`${message}; ${result.failureCount} failed`, {
          description: result.failures
            .slice(0, 3)
            .map((failure) => `Row ${failure.row}: ${failure.reason}`)
            .join(' · '),
        });
      } else {
        toast.success(message);
      }
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Inventory import failed',
      );
    },
  });

  const branches = useMemo(
    () =>
      Array.from(
        new Map(
          (inventoryQuery.data ?? []).map((row) => [row.branch.id, row.branch]),
        ).values(),
      ).sort((a, b) => a.name.localeCompare(b.name)),
    [inventoryQuery.data],
  );
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (inventoryQuery.data ?? []).filter((row) => {
      if (branchId && row.branchId !== branchId) return false;
      if (
        query &&
        !row.product.sku.toLowerCase().includes(query) &&
        !row.product.name.toLowerCase().includes(query)
      ) {
        return false;
      }
      return !lowStockOnly || row.availableQuantity <= row.reorderLevel;
    });
  }, [branchId, inventoryQuery.data, lowStockOnly, search]);

  const columns = useMemo<ColumnDef<InventoryRow>[]>(
    () => [
      {
        id: 'branch',
        header: 'Branch',
        cell: ({ row }) => row.original.branch.name,
      },
      {
        id: 'sku',
        header: 'SKU',
        cell: ({ row }) => row.original.product.sku,
      },
      {
        id: 'product',
        header: 'Product',
        cell: ({ row }) => row.original.product.name,
      },
      { accessorKey: 'quantityOnHand', header: 'On hand' },
      { accessorKey: 'reservedQuantity', header: 'Reserved' },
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
      { accessorKey: 'reorderLevel', header: 'Reorder level' },
      {
        accessorKey: 'updatedAt',
        header: 'Updated',
        cell: ({ row }) => new Date(row.original.updatedAt).toLocaleString(),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) =>
          canAdjust ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setAdjusting(row.original);
                setAdjustForm({
                  quantityDelta: '',
                  reorderLevel: String(row.original.reorderLevel),
                  reason: '',
                });
              }}
            >
              Adjust
            </Button>
          ) : (
            '—'
          ),
      },
    ],
    [canAdjust],
  );

  if (inventoryQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-52 animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (inventoryQuery.isError) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6">
        <h2 className="font-semibold text-destructive">Failed to load inventory</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {inventoryQuery.error instanceof ApiError
            ? inventoryQuery.error.message
            : 'An unexpected error occurred.'}
        </p>
        <Button className="mt-4" variant="outline" onClick={() => inventoryQuery.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inventory"
        description="Monitor and adjust stock across accessible branches."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv('inventory-template.csv', [
                  ['sku', 'branch_code', 'quantity_on_hand', 'reorder_level'],
                ])
              }
            >
              <Download className="h-4 w-4" />
              Template
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv('inventory-export.csv', [
                  ['sku', 'branch_code', 'quantity_on_hand', 'reorder_level'],
                  ...rows.map((row) => [
                    row.product.sku,
                    row.branch.code,
                    String(row.quantityOnHand),
                    String(row.reorderLevel),
                  ]),
                ])
              }
              disabled={rows.length === 0}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            {canAdjust ? (
              <>
                <input
                  ref={importInput}
                  className="sr-only"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) importMutation.mutate(file);
                    event.currentTarget.value = '';
                  }}
                />
                <Button
                  onClick={() => importInput.current?.click()}
                  disabled={importMutation.isPending}
                >
                  <Upload className="h-4 w-4" />
                  {importMutation.isPending ? 'Importing…' : 'Upload CSV'}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <FilterDropdown
          label="Branch"
          value={branchId}
          onChange={setBranchId}
          options={[
            { label: 'All branches', value: '' },
            ...branches.map((branch) => ({
              label: `${branch.name} (${branch.code})`,
              value: branch.id,
            })),
          ]}
        />
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Search SKU or name
          <Input
            className="w-56"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search inventory"
          />
        </label>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(event) => setLowStockOnly(event.target.checked)}
          />
          <SlidersHorizontal className="h-4 w-4" />
          Low stock only
        </label>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        storageKey="inventory"
        emptyTitle="No inventory found"
        emptyDescription="Import a CSV or adjust stock from a product to create inventory records."
      />

      <FormModal
        open={!!adjusting}
        onOpenChange={(open) => !open && setAdjusting(null)}
        title="Adjust stock"
        description={
          adjusting
            ? `${adjusting.product.name} · ${adjusting.branch.name}`
            : undefined
        }
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!adjusting) return;
            const quantityDelta = Number(adjustForm.quantityDelta);
            const reorderLevel =
              adjustForm.reorderLevel === ''
                ? undefined
                : Number(adjustForm.reorderLevel);
            if (!Number.isInteger(quantityDelta) || quantityDelta === 0) {
              toast.error('Quantity delta must be a non-zero integer');
              return;
            }
            if (
              reorderLevel !== undefined &&
              (!Number.isInteger(reorderLevel) || reorderLevel < 0)
            ) {
              toast.error('Reorder level must be a non-negative integer');
              return;
            }
            adjustMutation.mutate({
              productId: adjusting.productId,
              branchId: adjusting.branchId,
              body: {
                quantityDelta,
                reorderLevel,
                reason: adjustForm.reason.trim(),
              },
            });
          }}
        >
          <div className="space-y-2">
            <Label>Quantity delta</Label>
            <Input
              required
              type="number"
              step="1"
              placeholder="e.g. 10 or -5"
              value={adjustForm.quantityDelta}
              onChange={(event) =>
                setAdjustForm((current) => ({
                  ...current,
                  quantityDelta: event.target.value,
                }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Reorder level</Label>
            <Input
              type="number"
              min="0"
              step="1"
              value={adjustForm.reorderLevel}
              onChange={(event) =>
                setAdjustForm((current) => ({
                  ...current,
                  reorderLevel: event.target.value,
                }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Reason</Label>
            <Input
              required
              maxLength={255}
              value={adjustForm.reason}
              onChange={(event) =>
                setAdjustForm((current) => ({
                  ...current,
                  reason: event.target.value,
                }))
              }
            />
          </div>
          <Button className="w-full" type="submit" disabled={adjustMutation.isPending}>
            {adjustMutation.isPending ? 'Adjusting…' : 'Adjust stock'}
          </Button>
        </form>
      </FormModal>
    </div>
  );
}
