import { Suspense } from 'react';
import { CategoriesPageClient } from '@/features/categories/components/categories-page-client';

export default function CategoriesPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading categories…</div>
      }
    >
      <CategoriesPageClient />
    </Suspense>
  );
}
