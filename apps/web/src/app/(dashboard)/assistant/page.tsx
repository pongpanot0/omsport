import { Suspense } from 'react';
import { AssistantPageClient } from '@/features/assistant/components/assistant-page-client';

export default function AssistantPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <AssistantPageClient />
    </Suspense>
  );
}
