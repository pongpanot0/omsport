'use client';

import { Badge } from '@/components/ui/badge';

const statusVariant: Record<
  string,
  'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'danger'
> = {
  ACTIVE: 'success',
  INACTIVE: 'secondary',
  BLOCKED: 'danger',
  DRAFT: 'secondary',
  ARCHIVED: 'outline',
  PENDING_APPROVAL: 'warning',
  APPROVED: 'success',
  PROCESSING: 'default',
  COMPLETED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'outline',
  PENDING: 'warning',
  LOW_STOCK: 'warning',
  OUT_OF_STOCK: 'danger',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={statusVariant[status] ?? 'outline'}>
      {status.replaceAll('_', ' ')}
    </Badge>
  );
}
