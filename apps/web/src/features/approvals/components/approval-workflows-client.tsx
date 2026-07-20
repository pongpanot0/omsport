'use client';

import type {
  ApprovalWorkflow,
  CreateApprovalWorkflowInput,
  Role,
} from '@repo/types';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FormModal } from '@/components/shared/form-modal';
import { EmptyState, PageHeader } from '@/components/shared/filter-dropdown';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import {
  useApprovalWorkflows,
  useCreateApprovalWorkflow,
  useDeleteApprovalWorkflow,
  useUpdateApprovalWorkflow,
} from '@/features/approvals/hooks/use-approvals';

const ROLES: Role[] = ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'];

type StepForm = {
  name: string;
  requiredRole: Role;
  minimumApprovals: string;
  minAmount: string;
  maxAmount: string;
};

type WorkflowForm = {
  name: string;
  priority: string;
  isActive: boolean;
  steps: StepForm[];
};

const emptyStep: StepForm = {
  name: '',
  requiredRole: 'MANAGER',
  minimumApprovals: '1',
  minAmount: '',
  maxAmount: '',
};

const emptyForm: WorkflowForm = {
  name: '',
  priority: '0',
  isActive: true,
  steps: [{ ...emptyStep }],
};

function toDecimal(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (Number.isNaN(num)) return undefined;
  return num.toFixed(2);
}

function formToInput(form: WorkflowForm): CreateApprovalWorkflowInput {
  return {
    name: form.name.trim(),
    entityType: 'ORDER',
    priority: Number(form.priority) || 0,
    isActive: form.isActive,
    steps: form.steps.map((step, index) => {
      const minAmount = toDecimal(step.minAmount);
      const maxAmount = toDecimal(step.maxAmount);
      return {
        name: step.name.trim(),
        sequence: index + 1,
        requiredRole: step.requiredRole,
        minimumApprovals: Math.max(1, Number(step.minimumApprovals) || 1),
        conditions:
          minAmount || maxAmount
            ? { minAmount, maxAmount }
            : null,
      };
    }),
  };
}

function workflowToForm(workflow: ApprovalWorkflow): WorkflowForm {
  return {
    name: workflow.name,
    priority: String(workflow.priority),
    isActive: workflow.isActive,
    steps: (workflow.steps ?? [])
      .slice()
      .sort((a, b) => a.sequence - b.sequence)
      .map((step) => ({
        name: step.name,
        requiredRole: step.requiredRole,
        minimumApprovals: String(step.minimumApprovals),
        minAmount: step.conditions?.minAmount ?? '',
        maxAmount: step.conditions?.maxAmount ?? '',
      })),
  };
}

function StepsEditor({
  steps,
  onChange,
}: {
  steps: StepForm[];
  onChange: (steps: StepForm[]) => void;
}) {
  const update = (index: number, patch: Partial<StepForm>) => {
    onChange(steps.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  return (
    <div className="space-y-3">
      {steps.map((step, index) => (
        <div key={index} className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Step {index + 1}
            </p>
            {steps.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-muted-foreground"
                onClick={() => onChange(steps.filter((_, i) => i !== index))}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Step name</Label>
              <Input
                required
                value={step.name}
                placeholder="e.g. Manager review"
                onChange={(e) => update(index, { name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Required role</Label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={step.requiredRole}
                onChange={(e) =>
                  update(index, { requiredRole: e.target.value as Role })
                }
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Min approvals</Label>
              <Input
                type="number"
                min={1}
                max={10}
                value={step.minimumApprovals}
                onChange={(e) =>
                  update(index, { minimumApprovals: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Min amount (optional)</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={step.minAmount}
                placeholder="No minimum"
                onChange={(e) => update(index, { minAmount: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Max amount (optional)</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={step.maxAmount}
                placeholder="No maximum"
                onChange={(e) => update(index, { maxAmount: e.target.value })}
              />
            </div>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => onChange([...steps, { ...emptyStep }])}
      >
        <Plus className="h-4 w-4" />
        Add step
      </Button>
    </div>
  );
}

export function ApprovalWorkflowsClient() {
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const allowed = role === 'OWNER' || role === 'ADMIN';

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ApprovalWorkflow | null>(null);
  const [deleting, setDeleting] = useState<ApprovalWorkflow | null>(null);
  const [form, setForm] = useState<WorkflowForm>(emptyForm);

  useEffect(() => {
    if (role && !allowed) {
      router.replace('/dashboard');
    }
  }, [role, allowed, router]);

  const listQuery = useApprovalWorkflows();

  const createMutation = useCreateApprovalWorkflow({
    onSuccess: () => {
      toast.success('Workflow created');
      setCreateOpen(false);
      setForm(emptyForm);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to create workflow',
      );
    },
  });

  const updateMutation = useUpdateApprovalWorkflow({
    onSuccess: () => {
      toast.success('Workflow updated');
      setEditing(null);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to update workflow',
      );
    },
  });

  const deleteMutation = useDeleteApprovalWorkflow({
    onSuccess: () => {
      toast.success('Workflow deactivated');
      setDeleting(null);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Failed to deactivate workflow',
      );
    },
  });

  if (!allowed) {
    return null;
  }

  const workflows = listQuery.data ?? [];

  const openCreate = () => {
    setForm(emptyForm);
    setCreateOpen(true);
  };

  const openEdit = (workflow: ApprovalWorkflow) => {
    setForm(workflowToForm(workflow));
    setEditing(workflow);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = formToInput(form);
    if (editing) {
      updateMutation.mutate({
        id: editing.id,
        body: {
          name: input.name,
          priority: input.priority,
          isActive: input.isActive,
          steps: input.steps,
        },
      });
    } else {
      createMutation.mutate(input);
    }
  };

  const formOpen = createOpen || !!editing;
  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Approval workflows"
        description="Define who must approve orders and in what sequence"
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New workflow
          </Button>
        }
      />

      {listQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load workflows
        </div>
      ) : workflows.length === 0 ? (
        <EmptyState
          title="No workflows yet"
          description="Create a workflow to route orders through an approval chain."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New workflow
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {workflows.map((workflow) => (
            <div
              key={workflow.id}
              className="rounded-xl border bg-card p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold">{workflow.name}</h2>
                    <Badge variant={workflow.isActive ? 'success' : 'outline'}>
                      {workflow.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {workflow.entityType} · priority {workflow.priority} ·
                    version {workflow.version}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEdit(workflow)}
                  >
                    Edit
                  </Button>
                  {workflow.isActive ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleting(workflow)}
                    >
                      Deactivate
                    </Button>
                  ) : null}
                </div>
              </div>

              {workflow.steps?.length ? (
                <ol className="mt-4 flex flex-wrap items-center gap-2">
                  {workflow.steps
                    .slice()
                    .sort((a, b) => a.sequence - b.sequence)
                    .map((step, index, all) => (
                      <li key={step.id} className="flex items-center gap-2">
                        <div className="rounded-lg border bg-muted/40 px-3 py-1.5">
                          <p className="text-xs font-medium">{step.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {step.requiredRole} · needs {step.minimumApprovals}
                            {step.conditions?.minAmount
                              ? ` · ≥ ${Number(step.conditions.minAmount).toLocaleString()}`
                              : ''}
                            {step.conditions?.maxAmount
                              ? ` · ≤ ${Number(step.conditions.maxAmount).toLocaleString()}`
                              : ''}
                          </p>
                        </div>
                        {index < all.length - 1 ? (
                          <span className="text-muted-foreground">→</span>
                        ) : null}
                      </li>
                    ))}
                </ol>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <FormModal
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        title={editing ? 'Edit workflow' : 'Create workflow'}
        description={
          editing
            ? 'Steps are replaced atomically and bump the workflow version.'
            : 'Orders matching this workflow will require the steps below.'
        }
        className="max-h-[85vh] max-w-lg overflow-y-auto"
      >
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label>Name</Label>
              <Input
                required
                value={form.name}
                placeholder="e.g. High value orders"
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Input
                type="number"
                min={0}
                max={1000}
                value={form.priority}
                onChange={(e) =>
                  setForm((f) => ({ ...f, priority: e.target.value }))
                }
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={form.isActive}
              onChange={(e) =>
                setForm((f) => ({ ...f, isActive: e.target.checked }))
              }
            />
            Active
          </label>

          <div className="space-y-2">
            <Label>Approval steps</Label>
            <StepsEditor
              steps={form.steps}
              onChange={(steps) => setForm((f) => ({ ...f, steps }))}
            />
          </div>

          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Create workflow'}
          </Button>
        </form>
      </FormModal>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Deactivate workflow?"
        description={`"${deleting?.name}" will stop matching new orders. Existing requests keep their workflow version.`}
        confirmLabel="Deactivate"
        loading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </div>
  );
}
