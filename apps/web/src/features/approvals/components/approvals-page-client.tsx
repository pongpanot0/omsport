'use client';

import type { ApprovalRequest } from '@repo/types';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckSquare, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ActivityTimeline } from '@/components/shared/activity-timeline';
import { FormModal } from '@/components/shared/form-modal';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  EmptyState,
  FilterDropdown,
  PageHeader,
  PaginationControls,
} from '@/components/shared/filter-dropdown';
import { ApiError } from '@/lib/api-client';
import {
  useApprovalRequest,
  useApprovalRequests,
  useApproveRequest,
  useRejectRequest,
} from '@/features/approvals/hooks/use-approvals';

type DecisionState = {
  request: ApprovalRequest;
  decision: 'approve' | 'reject';
} | null;

function formatMoney(value: string | undefined, currency: string | undefined) {
  if (value === undefined) return '—';
  return `${Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency ?? ''}`.trim();
}

function requesterName(request: ApprovalRequest) {
  if (!request.requestedBy) return 'Unknown';
  return `${request.requestedBy.firstName} ${request.requestedBy.lastName}`;
}

function RequestDetailDialog({
  requestId,
  onClose,
}: {
  requestId: string;
  onClose: () => void;
}) {
  const detailQuery = useApprovalRequest(requestId);
  const request = detailQuery.data;

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Approval request"
      description={request?.workflow?.name}
      className="max-w-lg"
    >
      {detailQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : detailQuery.isError || !request ? (
        <p className="text-sm text-destructive">Failed to load request.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Order</p>
              <Link
                href={`/orders/${request.entityId}`}
                className="font-medium text-primary hover:underline"
              >
                {request.entity?.orderNumber ?? request.entityId.slice(0, 8)}
              </Link>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Status</p>
              <StatusBadge status={request.status} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Customer</p>
              <p className="font-medium">
                {request.entity?.customerName ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Amount</p>
              <p className="font-medium">
                {formatMoney(request.entity?.total, request.entity?.currency)}
              </p>
            </div>
          </div>

          {request.steps?.length ? (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Workflow steps
              </p>
              <ActivityTimeline
                items={request.steps.map((step) => {
                  const decided = request.decisions?.filter(
                    (d) => d.stepId === step.id,
                  );
                  const isCurrent =
                    request.status === 'PENDING' &&
                    step.sequence === request.currentSequence;
                  return {
                    id: step.id,
                    title: `${step.sequence}. ${step.name}`,
                    description: (
                      <span>
                        Requires {step.requiredRole} ·{' '}
                        {decided?.length ?? 0}/{step.minimumApprovals} approvals
                        {isCurrent ? ' · current step' : ''}
                      </span>
                    ),
                    variant: isCurrent
                      ? 'default'
                      : step.sequence < request.currentSequence ||
                          request.status === 'APPROVED'
                        ? 'success'
                        : 'muted',
                  };
                })}
              />
            </div>
          ) : null}

          {request.decisions?.length ? (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Decisions
              </p>
              <ActivityTimeline
                items={request.decisions.map((decision) => ({
                  id: decision.id,
                  title: `${
                    decision.decidedBy
                      ? `${decision.decidedBy.firstName} ${decision.decidedBy.lastName}`
                      : 'Someone'
                  } ${decision.decision === 'APPROVED' ? 'approved' : 'rejected'}`,
                  description: decision.comment ?? undefined,
                  timestamp: decision.createdAt,
                  variant:
                    decision.decision === 'APPROVED' ? 'success' : 'danger',
                }))}
              />
            </div>
          ) : null}
        </div>
      )}
    </FormModal>
  );
}

export function ApprovalsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get('page') ?? '1');
  const status = (searchParams.get('status') ?? 'PENDING') as
    | 'PENDING'
    | 'APPROVED'
    | 'REJECTED'
    | 'CANCELLED';

  const [decisionState, setDecisionState] = useState<DecisionState>(null);
  const [comment, setComment] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    router.push(`/approvals?${next.toString()}`);
  };

  const listQuery = useApprovalRequests({ page, pageSize: 20, status });

  const closeDecision = () => {
    setDecisionState(null);
    setComment('');
  };

  const approveMutation = useApproveRequest({
    onSuccess: () => {
      toast.success('Request approved');
      closeDecision();
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to approve',
      );
    },
  });

  const rejectMutation = useRejectRequest({
    onSuccess: () => {
      toast.success('Request rejected');
      closeDecision();
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to reject',
      );
    },
  });

  const submitDecision = () => {
    if (!decisionState) return;
    if (decisionState.decision === 'approve') {
      approveMutation.mutate({
        id: decisionState.request.id,
        comment: comment.trim() || undefined,
      });
    } else {
      if (!comment.trim()) {
        toast.error('A comment is required when rejecting');
        return;
      }
      rejectMutation.mutate({
        id: decisionState.request.id,
        comment: comment.trim(),
      });
    }
  };

  const requests = listQuery.data?.data ?? [];
  const deciding = approveMutation.isPending || rejectMutation.isPending;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Approvals"
        description="Requests waiting for your decision"
        actions={
          <FilterDropdown
            label="Status"
            value={status}
            onChange={(value) => setParam('status', value)}
            options={[
              { label: 'Pending', value: 'PENDING' },
              { label: 'Approved', value: 'APPROVED' },
              { label: 'Rejected', value: 'REJECTED' },
              { label: 'Cancelled', value: 'CANCELLED' },
            ]}
          />
        }
      />

      {listQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load approval requests
        </div>
      ) : requests.length === 0 ? (
        <EmptyState
          title={status === 'PENDING' ? 'Queue is clear' : 'No requests'}
          description={
            status === 'PENDING'
              ? 'There are no requests waiting for your approval right now.'
              : 'No approval requests match this filter.'
          }
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {requests.map((request) => (
              <div
                key={request.id}
                className="flex flex-col rounded-xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/orders/${request.entityId}`}
                      className="truncate text-sm font-semibold text-primary hover:underline"
                    >
                      {request.entity?.orderNumber ??
                        `Order ${request.entityId.slice(0, 8)}`}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {request.workflow?.name ?? 'Approval workflow'} · step{' '}
                      {request.currentSequence}
                    </p>
                  </div>
                  <StatusBadge status={request.status} />
                </div>

                <dl className="mt-4 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Customer</dt>
                    <dd className="font-medium">
                      {request.entity?.customerName ?? '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Amount</dt>
                    <dd className="font-semibold">
                      {formatMoney(
                        request.entity?.total,
                        request.entity?.currency,
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Requested by</dt>
                    <dd>{requesterName(request)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Requested</dt>
                    <dd>{new Date(request.createdAt).toLocaleDateString()}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex gap-2 border-t pt-4">
                  {request.status === 'PENDING' ? (
                    <>
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() =>
                          setDecisionState({ request, decision: 'approve' })
                        }
                      >
                        <CheckSquare className="h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-1"
                        onClick={() =>
                          setDecisionState({ request, decision: 'reject' })
                        }
                      >
                        Reject
                      </Button>
                    </>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDetailId(request.id)}
                  >
                    <Eye className="h-4 w-4" />
                    Detail
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <PaginationControls
            page={listQuery.data?.meta.page ?? 1}
            totalPages={listQuery.data?.meta.totalPages ?? 1}
            onPageChange={(nextPage) => setParam('page', String(nextPage))}
          />
        </>
      )}

      <FormModal
        open={!!decisionState}
        onOpenChange={(open) => !open && closeDecision()}
        title={
          decisionState?.decision === 'approve'
            ? 'Approve request'
            : 'Reject request'
        }
        description={
          decisionState
            ? `${decisionState.request.entity?.orderNumber ?? 'Order'} · ${formatMoney(
                decisionState.request.entity?.total,
                decisionState.request.entity?.currency,
              )}`
            : undefined
        }
      >
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>
              Comment
              {decisionState?.decision === 'reject' ? ' (required)' : ' (optional)'}
            </Label>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                decisionState?.decision === 'reject'
                  ? 'Explain why this request is rejected…'
                  : 'Add a note for the audit trail…'
              }
              rows={3}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={closeDecision}>
              Cancel
            </Button>
            <Button
              variant={
                decisionState?.decision === 'reject' ? 'destructive' : 'default'
              }
              disabled={deciding}
              onClick={submitDecision}
            >
              {deciding
                ? 'Working…'
                : decisionState?.decision === 'approve'
                  ? 'Approve'
                  : 'Reject'}
            </Button>
          </div>
        </div>
      </FormModal>

      {detailId ? (
        <RequestDetailDialog
          requestId={detailId}
          onClose={() => setDetailId(null)}
        />
      ) : null}
    </div>
  );
}
