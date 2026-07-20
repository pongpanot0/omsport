import { Suspense } from 'react';
import { OrderDetailClient } from '@/features/orders/components/order-detail-client';

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <OrderDetailClient orderId={id} />
    </Suspense>
  );
}
