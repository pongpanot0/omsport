import { Suspense } from 'react';
import { NotificationsPageClient } from '@/features/notifications/components/notifications-page-client';

export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <NotificationsPageClient />
    </Suspense>
  );
}
