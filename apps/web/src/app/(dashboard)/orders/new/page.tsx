import { Suspense } from 'react';
import { CreateOrderClient } from '@/features/orders/components/create-order-client';

export default function NewOrderPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <CreateOrderClient />
    </Suspense>
  );
}
