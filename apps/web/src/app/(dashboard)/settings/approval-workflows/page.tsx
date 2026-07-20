import { Suspense } from 'react';
import { ApprovalWorkflowsClient } from '@/features/approvals/components/approval-workflows-client';

export default function ApprovalWorkflowsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <ApprovalWorkflowsClient />
    </Suspense>
  );
}
