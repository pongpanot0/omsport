'use client';

import { cn } from '@/lib/utils';

export type TimelineItem = {
  id: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  timestamp?: Date | string;
  variant?: 'default' | 'success' | 'danger' | 'muted';
};

const dotStyles: Record<NonNullable<TimelineItem['variant']>, string> = {
  default: 'bg-primary',
  success: 'bg-emerald-500',
  danger: 'bg-red-500',
  muted: 'bg-muted-foreground/40',
};

export function ActivityTimeline({
  items,
  emptyMessage = 'No activity yet.',
}: {
  items: TimelineItem[];
  emptyMessage?: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <ol className="relative space-y-5 border-l pl-5">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            className={cn(
              'absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-background',
              dotStyles[item.variant ?? 'default'],
            )}
          />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-medium leading-tight">{item.title}</p>
            {item.timestamp ? (
              <time className="text-xs text-muted-foreground">
                {new Date(item.timestamp).toLocaleString()}
              </time>
            ) : null}
          </div>
          {item.description ? (
            <div className="mt-1 text-sm text-muted-foreground">
              {item.description}
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
