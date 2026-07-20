import { Suspense } from 'react';
import { AuditLogPageClient } from '@/features/audit-log/components/audit-log-page-client';

export default function AuditLogPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <AuditLogPageClient />
    </Suspense>
  );
}
