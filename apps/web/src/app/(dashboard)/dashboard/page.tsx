import { Suspense } from 'react';
import { DashboardPageClient } from '@/features/dashboard/components/dashboard-page-client';

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <DashboardPageClient />
    </Suspense>
  );
}
