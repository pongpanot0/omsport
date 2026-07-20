'use client';

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/filter-dropdown';
import { cn } from '@/lib/utils';

export function DataTable<T>({
  columns,
  data,
  storageKey,
  emptyTitle = 'No results',
  emptyDescription = 'Try adjusting filters or create a new record.',
  enableSorting = true,
}: {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  storageKey?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  enableSorting?: boolean;
}) {
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [sorting, setSorting] = useState<SortingState>([]);

  useEffect(() => {
    if (!storageKey) return;
    const raw = localStorage.getItem(`table-columns:${storageKey}`);
    if (raw) {
      try {
        setColumnVisibility(JSON.parse(raw) as VisibilityState);
      } catch {
        // ignore
      }
    }
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    localStorage.setItem(
      `table-columns:${storageKey}`,
      JSON.stringify(columnVisibility),
    );
  }, [columnVisibility, storageKey]);

  const table = useReactTable({
    data,
    columns,
    state: { columnVisibility, sorting },
    onColumnVisibilityChange: setColumnVisibility,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: enableSorting ? getSortedRowModel() : undefined,
    enableSorting,
  });

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="space-y-3">
      {storageKey ? (
        <div className="flex flex-wrap gap-2">
          {table.getAllColumns().map((column) => {
            if (!column.getCanHide()) return null;
            return (
              <Button
                key={column.id}
                size="sm"
                variant={column.getIsVisible() ? 'secondary' : 'outline'}
                onClick={() => column.toggleVisibility()}
              >
                {column.id}
              </Button>
            );
          })}
        </div>
      ) : null}
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead key={header.id}>
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          className={cn(
                            'inline-flex items-center gap-1 font-medium hover:text-foreground',
                            sorted && 'text-foreground',
                          )}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          {sorted === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
