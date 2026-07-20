import { Suspense } from 'react';
import { ApprovalsPageClient } from '@/features/approvals/components/approvals-page-client';

export default function ApprovalsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <ApprovalsPageClient />
    </Suspense>
  );
}
