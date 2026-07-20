'use client';

import type { Category } from '@repo/types';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable } from '@/components/shared/data-table';
import { FormModal } from '@/components/shared/form-modal';
import { PageHeader } from '@/components/shared/filter-dropdown';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from '@/features/categories/hooks/use-categories';
import { ApiError } from '@/lib/api-client';

const INITIAL_FORM = {
  name: '',
  description: '',
};

export function CategoriesPageClient() {
  const [createOpen, setCreateOpen] = useState(false);
  const [editCategory, setEditCategory] = useState<Category | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const categoriesQuery = useCategories();

  const closeForm = () => {
    setCreateOpen(false);
    setEditCategory(null);
    setForm(INITIAL_FORM);
  };

  const createMutation = useCreateCategory({
    onSuccess: () => {
      toast.success('Category created');
      closeForm();
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to create category',
      );
    },
  });

  const updateMutation = useUpdateCategory({
    onSuccess: () => {
      toast.success('Category updated');
      closeForm();
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to update category',
      );
    },
  });

  const deleteMutation = useDeleteCategory({
    onSuccess: () => {
      toast.success('Category archived');
      setDeleteId(null);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to archive category',
      );
    },
  });

  const openEdit = (category: Category) => {
    setCreateOpen(false);
    setEditCategory(category);
    setForm({
      name: category.name,
      description: category.description ?? '',
    });
  };

  const columns = useMemo<ColumnDef<Category>[]>(
    () => [
      { accessorKey: 'name', header: 'Name' },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ row }) => row.original.description || '—',
      },
      {
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ row }) => new Date(row.original.createdAt).toLocaleString(),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => openEdit(row.original)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteId(row.original.id)}
            >
              Archive
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const isEditing = !!editCategory;
  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Categories"
        description="Organize your product catalog"
        actions={
          <Button
            onClick={() => {
              setEditCategory(null);
              setForm(INITIAL_FORM);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New category
          </Button>
        }
      />

      {categoriesQuery.isLoading ? (
        <div className="rounded-xl border bg-card p-8 text-sm text-muted-foreground">
          Loading categories…
        </div>
      ) : categoriesQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load categories
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={categoriesQuery.data ?? []}
          storageKey="categories"
          emptyTitle="No categories"
          emptyDescription="Create a category to organize your products."
        />
      )}

      <FormModal
        open={createOpen || isEditing}
        onOpenChange={(open) => !open && closeForm()}
        title={isEditing ? 'Edit category' : 'Create category'}
        description={
          isEditing
            ? 'Update this category’s details'
            : 'Add a category to organize your catalog'
        }
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (editCategory) {
              updateMutation.mutate({
                id: editCategory.id,
                body: {
                  name: form.name.trim(),
                  description: form.description.trim() || null,
                },
              });
              return;
            }

            createMutation.mutate({
              name: form.name.trim(),
              description: form.description.trim() || null,
            });
          }}
        >
          <div className="space-y-2">
            <Label>Name</Label>
            <Input
              required
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              rows={3}
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
          </div>
          <Button type="submit" className="w-full" disabled={isSaving}>
            {isSaving
              ? isEditing
                ? 'Saving…'
                : 'Creating…'
              : isEditing
                ? 'Save changes'
                : 'Create category'}
          </Button>
        </form>
      </FormModal>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Archive category?"
        description="This soft-deletes the category while preserving existing product records."
        confirmLabel="Archive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
      />
    </div>
  );
}
