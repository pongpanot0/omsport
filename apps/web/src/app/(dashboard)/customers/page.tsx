import { Suspense } from 'react';
import { CustomersPageClient } from '@/features/customers/components/customers-page-client';

export default function CustomersPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <CustomersPageClient />
    </Suspense>
  );
}
