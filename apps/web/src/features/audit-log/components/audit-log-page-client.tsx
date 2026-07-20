'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { AuditLog } from '@repo/types';
import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/shared/data-table';
import { FormModal } from '@/components/shared/form-modal';
import { SearchInput } from '@/components/shared/search-input';
import {
  FilterDropdown,
  PageHeader,
  PaginationControls,
} from '@/components/shared/filter-dropdown';
import { useAuditLogs } from '@/features/audit-log/hooks/use-audit-logs';

const actionVariant: Record<
  string,
  'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'danger'
> = {
  CREATE: 'success',
  UPDATE: 'warning',
  DELETE: 'danger',
};

function actionBadgeVariant(action: string) {
  const key = Object.keys(actionVariant).find((k) =>
    action.toUpperCase().includes(k),
  );
  return key ? actionVariant[key] : 'outline';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function formatValue(value: unknown): string {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** Field-level diff between beforeData and afterData. */
function computeDiff(before: unknown, after: unknown) {
  const beforeRec = asRecord(before);
  const afterRec = asRecord(after);
  if (!beforeRec && !afterRec) return [];

  const keys = Array.from(
    new Set([...Object.keys(beforeRec ?? {}), ...Object.keys(afterRec ?? {})]),
  ).sort();

  return keys
    .map((key) => ({
      key,
      before: beforeRec?.[key],
      after: afterRec?.[key],
    }))
    .filter(
      (entry) =>
        JSON.stringify(entry.before) !== JSON.stringify(entry.after),
    );
}

function DiffDialog({ log, onClose }: { log: AuditLog; onClose: () => void }) {
  const diff = computeDiff(log.beforeData, log.afterData);

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${log.action} · ${log.entityType}`}
      description={`${
        log.user ? `${log.user.firstName} ${log.user.lastName}` : 'System'
      } · ${new Date(log.createdAt).toLocaleString()}`}
      className="max-h-[85vh] max-w-2xl overflow-y-auto"
    >
      {diff.length === 0 ? (
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            No field-level changes to compare.
          </p>
          {log.afterData !== null && log.afterData !== undefined ? (
            <pre className="max-h-72 overflow-auto rounded-lg bg-muted p-3 text-xs">
              {JSON.stringify(log.afterData, null, 2)}
            </pre>
          ) : null}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Field</th>
                <th className="px-3 py-2 font-medium">Before</th>
                <th className="px-3 py-2 font-medium">After</th>
              </tr>
            </thead>
            <tbody>
              {diff.map((entry) => (
                <tr key={entry.key} className="border-b last:border-b-0">
                  <td className="px-3 py-2 align-top font-medium">
                    {entry.key}
                  </td>
                  <td className="max-w-48 break-words px-3 py-2 align-top text-red-600 dark:text-red-400">
                    {formatValue(entry.before)}
                  </td>
                  <td className="max-w-48 break-words px-3 py-2 align-top text-emerald-600 dark:text-emerald-400">
                    {formatValue(entry.after)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </FormModal>
  );
}

export function AuditLogPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get('page') ?? '1');
  const entityType = searchParams.get('entityType') ?? '';
  const action = searchParams.get('action') ?? '';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';

  const [selected, setSelected] = useState<AuditLog | null>(null);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    router.push(`/audit-log?${next.toString()}`);
  };

  const listQuery = useAuditLogs({
    page,
    pageSize: 25,
    entityType: entityType || undefined,
    action: action || undefined,
    from: from ? new Date(from).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
  });

  const columns = useMemo<ColumnDef<AuditLog>[]>(
    () => [
      {
        accessorKey: 'createdAt',
        header: 'Time',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {new Date(row.original.createdAt).toLocaleString()}
          </span>
        ),
      },
      {
        id: 'user',
        header: 'User',
        cell: ({ row }) =>
          row.original.user
            ? `${row.original.user.firstName} ${row.original.user.lastName}`
            : 'System',
      },
      {
        accessorKey: 'action',
        header: 'Action',
        cell: ({ row }) => (
          <Badge variant={actionBadgeVariant(row.original.action)}>
            {row.original.action}
          </Badge>
        ),
      },
      {
        accessorKey: 'entityType',
        header: 'Entity',
        cell: ({ row }) => (
          <span>
            {row.original.entityType}
            {row.original.entityId ? (
              <span className="ml-1 font-mono text-xs text-muted-foreground">
                {row.original.entityId.slice(0, 8)}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'changes',
        header: 'Changes',
        cell: ({ row }) => {
          const count = computeDiff(
            row.original.beforeData,
            row.original.afterData,
          ).length;
          return count > 0 ? (
            <span className="text-xs text-muted-foreground">
              {count} field{count === 1 ? '' : 's'}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground/60">—</span>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        enableHiding: false,
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSelected(row.original)}
          >
            View diff
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit log"
        description="Every change in your organization, with before/after data"
      />

      <div className="grid items-end gap-3 md:grid-cols-4">
        <SearchInput
          value={entityType}
          onChange={(value) => setParam('entityType', value)}
          placeholder="Entity type, e.g. order…"
        />
        <FilterDropdown
          label="Action"
          value={action}
          onChange={(value) => setParam('action', value)}
          options={[
            { label: 'All actions', value: '' },
            { label: 'Create', value: 'CREATE' },
            { label: 'Update', value: 'UPDATE' },
            { label: 'Delete', value: 'DELETE' },
          ]}
        />
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          From
          <Input
            type="date"
            value={from}
            onChange={(e) => setParam('from', e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          To
          <Input
            type="date"
            value={to}
            onChange={(e) => setParam('to', e.target.value)}
          />
        </label>
      </div>

      {listQuery.isLoading ? (
        <div className="rounded-xl border bg-card p-8 text-sm text-muted-foreground">
          Loading audit log…
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load audit log
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={listQuery.data?.data ?? []}
            storageKey="audit-log"
            emptyTitle="No audit entries"
            emptyDescription="Try widening the date range or clearing filters."
          />
          <PaginationControls
            page={listQuery.data?.meta.page ?? 1}
            totalPages={listQuery.data?.meta.totalPages ?? 1}
            onPageChange={(nextPage) => setParam('page', String(nextPage))}
          />
        </>
      )}

      {selected ? (
        <DiffDialog log={selected} onClose={() => setSelected(null)} />
      ) : null}
    </div>
  );
}
