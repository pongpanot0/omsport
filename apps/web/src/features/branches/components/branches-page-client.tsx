'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Branch } from '@repo/types';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable } from '@/components/shared/data-table';
import { FormModal } from '@/components/shared/form-modal';
import { PageHeader } from '@/components/shared/filter-dropdown';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';
import {
  useBranches,
  useCreateBranch,
  useDeleteBranch,
  useUpdateBranch,
} from '@/features/branches/hooks/use-branches';

const blankForm = { name: '', code: '', address: '', city: '', phone: '' };

export function BranchesPageClient() {
  const branchesQuery = useBranches({ pageSize: 100 });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [removing, setRemoving] = useState<Branch | null>(null);
  const [form, setForm] = useState(blankForm);
  const createMutation = useCreateBranch();
  const updateMutation = useUpdateBranch();
  const deleteMutation = useDeleteBranch();

  const showError = (error: unknown) =>
    toast.error(error instanceof ApiError ? error.message : 'Branch action failed');
  const closeForm = () => {
    setOpen(false);
    setEditing(null);
    setForm(blankForm);
  };

  const columns = useMemo<ColumnDef<Branch>[]>(
    () => [
      { accessorKey: 'name', header: 'Branch' },
      { accessorKey: 'code', header: 'Code' },
      { accessorKey: 'city', header: 'City', cell: ({ row }) => row.original.city ?? '—' },
      { accessorKey: 'phone', header: 'Phone', cell: ({ row }) => row.original.phone ?? '—' },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => row.original.isActive ? 'Active' : 'Inactive',
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => {
              setEditing(row.original);
              setForm({
                name: row.original.name,
                code: row.original.code,
                address: row.original.address ?? '',
                city: row.original.city ?? '',
                phone: row.original.phone ?? '',
              });
              setOpen(true);
            }}>Edit</Button>
            <Button size="sm" variant="ghost" onClick={() => setRemoving(row.original)}>
              {row.original.isActive ? 'Deactivate' : 'Delete'}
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
        title="Branches"
        description="Manage operational locations and branch-level access."
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New branch</Button>}
      />
      <DataTable
        columns={columns}
        data={branchesQuery.data?.data ?? []}
        storageKey="branches"
        emptyTitle="No branches"
        emptyDescription="Create a branch to organize inventory and orders."
      />
      <FormModal open={open} onOpenChange={(next) => !next && closeForm()} title={editing ? 'Edit branch' : 'New branch'} description="Branch codes are unique within your organization.">
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const body = {
            name: form.name.trim(),
            code: form.code.trim().toUpperCase(),
            address: form.address.trim() || undefined,
            city: form.city.trim() || undefined,
            phone: form.phone.trim() || undefined,
          };
          if (editing) {
            updateMutation.mutate({ id: editing.id, body }, { onSuccess: () => { toast.success('Branch updated'); closeForm(); }, onError: showError });
          } else {
            createMutation.mutate(body, { onSuccess: () => { toast.success('Branch created'); closeForm(); }, onError: showError });
          }
        }}>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label>Name</Label><Input required value={form.name} onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))} /></div>
            <div className="space-y-2"><Label>Code</Label><Input required maxLength={20} value={form.code} onChange={(e) => setForm((current) => ({ ...current, code: e.target.value.toUpperCase() }))} /></div>
          </div>
          <div className="space-y-2"><Label>City</Label><Input value={form.city} onChange={(e) => setForm((current) => ({ ...current, city: e.target.value }))} /></div>
          <div className="space-y-2"><Label>Address</Label><Input value={form.address} onChange={(e) => setForm((current) => ({ ...current, address: e.target.value }))} /></div>
          <div className="space-y-2"><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm((current) => ({ ...current, phone: e.target.value }))} /></div>
          <Button className="w-full" type="submit" disabled={createMutation.isPending || updateMutation.isPending}>{editing ? 'Save changes' : 'Create branch'}</Button>
        </form>
      </FormModal>
      <ConfirmDialog open={!!removing} onOpenChange={(next) => !next && setRemoving(null)} title={`${removing?.isActive ? 'Deactivate' : 'Delete'} branch?`} description="Branches with inventory or orders are safely deactivated instead of deleted." confirmLabel={removing?.isActive ? 'Deactivate' : 'Delete'} loading={deleteMutation.isPending} onConfirm={() => removing && deleteMutation.mutate(removing.id, { onSuccess: () => { toast.success('Branch updated'); setRemoving(null); }, onError: showError })} />
    </div>
  );
}
