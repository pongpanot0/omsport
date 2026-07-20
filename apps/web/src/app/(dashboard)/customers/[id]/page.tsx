import { Suspense } from 'react';
import { CustomerDetailClient } from '@/features/customers/components/customer-detail-client';

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <CustomerDetailClient customerId={id} />
    </Suspense>
  );
}
