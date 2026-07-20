import { Suspense } from 'react';
import { ProductDetailClient } from '@/features/products/components/product-detail-client';

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <ProductDetailClient productId={id} />
    </Suspense>
  );
}
