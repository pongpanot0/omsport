import { Suspense } from 'react';
import { ProductsPageClient } from '@/features/products/components/products-page-client';

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <ProductsPageClient />
    </Suspense>
  );
}
