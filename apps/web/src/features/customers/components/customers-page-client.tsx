'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { Customer } from '@repo/types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import {
  useCreateCustomer,
  useCustomers,
  useDeleteCustomer,
} from '@/features/customers/hooks/use-customers';

export function CustomersPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get('page') ?? '1');
  const search = searchParams.get('search') ?? '';
  const status = searchParams.get('status') ?? '';
  const customerType = searchParams.get('customerType') ?? '';

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    customerType: 'INDIVIDUAL',
  });

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    router.push(`/customers?${next.toString()}`);
  };

  const listQuery = useCustomers({
    page,
    pageSize: 20,
    search: search || undefined,
    status: (status || undefined) as never,
    customerType: (customerType || undefined) as never,
  });

  const createMutation = useCreateCustomer({
    onSuccess: () => {
      toast.success('Customer created');
      setCreateOpen(false);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to create');
    },
  });

  const deleteMutation = useDeleteCustomer({
    onSuccess: () => {
      toast.success('Customer archived');
      setDeleteId(null);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to delete');
    },
  });

  const columns = useMemo<ColumnDef<Customer>[]>(
    () => [
      {
        accessorKey: 'customerCode',
        header: 'Customer Code',
      },
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <Link
            href={`/customers/${row.original.id}`}
            className="font-medium text-primary hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        accessorKey: 'companyName',
        header: 'Company',
        cell: ({ row }) => row.original.companyName ?? '—',
      },
      { accessorKey: 'phone', header: 'Phone', cell: ({ row }) => row.original.phone ?? '—' },
      { accessorKey: 'email', header: 'Email', cell: ({ row }) => row.original.email ?? '—' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'createdAt',
        header: 'Created Date',
        cell: ({ row }) =>
          new Date(row.original.createdAt).toLocaleDateString(),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href={`/customers/${row.original.id}`}>View</Link>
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
        title="Customers"
        description="CRM records for your organization"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New customer
          </Button>
        }
      />

      <div className="grid items-end gap-3 md:grid-cols-4">
        <SearchInput
          value={search}
          onChange={(value) => setParam('search', value)}
          placeholder="Search code, name, email…"
          className="md:col-span-2"
        />
        <FilterDropdown
          label="Status"
          value={status}
          onChange={(value) => setParam('status', value)}
          options={[
            { label: 'All', value: '' },
            { label: 'Active', value: 'ACTIVE' },
            { label: 'Inactive', value: 'INACTIVE' },
            { label: 'Blocked', value: 'BLOCKED' },
          ]}
        />
        <FilterDropdown
          label="Type"
          value={customerType}
          onChange={(value) => setParam('customerType', value)}
          options={[
            { label: 'All', value: '' },
            { label: 'Individual', value: 'INDIVIDUAL' },
            { label: 'Company', value: 'COMPANY' },
          ]}
        />
      </div>

      {listQuery.isLoading ? (
        <div className="rounded-xl border bg-card p-8 text-sm text-muted-foreground">
          Loading customers…
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load customers
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={listQuery.data?.data ?? []}
            storageKey="customers"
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
        title="Create customer"
        description="Add a new CRM record"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate({
              name: form.name,
              companyName: form.companyName || null,
              email: form.email || null,
              phone: form.phone || null,
              customerType: form.customerType as 'INDIVIDUAL' | 'COMPANY',
              status: 'ACTIVE',
            });
          }}
        >
          <div className="space-y-2">
            <Label>Name</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label>Company</Label>
            <Input
              value={form.companyName}
              onChange={(e) =>
                setForm((f) => ({ ...f, companyName: e.target.value }))
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, email: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input
                value={form.phone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, phone: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={form.customerType}
              onChange={(e) =>
                setForm((f) => ({ ...f, customerType: e.target.value }))
              }
            >
              <option value="INDIVIDUAL">Individual</option>
              <option value="COMPANY">Company</option>
            </select>
          </div>
          <Button type="submit" className="w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating…' : 'Create'}
          </Button>
        </form>
      </FormModal>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Archive customer?"
        description="This soft-deletes the customer while preserving order history."
        confirmLabel="Archive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
      />
    </div>
  );
}
