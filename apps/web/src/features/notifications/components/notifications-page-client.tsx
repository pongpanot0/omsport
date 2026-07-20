'use client';

import { Check } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  EmptyState,
  FilterDropdown,
  PageHeader,
  PaginationControls,
} from '@/components/shared/filter-dropdown';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
} from '@/features/notifications/hooks/use-notifications';

export function NotificationsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get('page') ?? '1');
  const filter = searchParams.get('filter') ?? '';

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    router.push(`/notifications?${next.toString()}`);
  };

  const listQuery = useNotifications({
    page,
    pageSize: 20,
    unreadOnly: filter === 'unread' || undefined,
  });
  const unreadQuery = useUnreadCount();

  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead({
    onSuccess: () => toast.success('All notifications marked as read'),
  });

  const notifications = listQuery.data?.data ?? [];
  const unread = unreadQuery.data?.count ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Notifications"
        description={
          unread > 0
            ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}`
            : 'You are all caught up'
        }
        actions={
          <div className="flex items-end gap-3">
            <FilterDropdown
              label="Show"
              value={filter}
              onChange={(value) => setParam('filter', value)}
              options={[
                { label: 'All', value: '' },
                { label: 'Unread only', value: 'unread' },
              ]}
            />
            {unread > 0 ? (
              <Button
                variant="outline"
                disabled={markAllRead.isPending}
                onClick={() => markAllRead.mutate()}
              >
                <Check className="h-4 w-4" />
                Mark all read
              </Button>
            ) : null}
          </div>
        }
      />

      {listQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : listQuery.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load notifications
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          title="No notifications"
          description={
            filter === 'unread'
              ? 'Everything has been read.'
              : 'Notifications about approvals, orders, and stock will appear here.'
          }
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                className={cn(
                  'flex items-start gap-3 border-b px-5 py-4 last:border-b-0',
                  !notification.isRead && 'bg-primary/5',
                )}
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    notification.isRead ? 'bg-transparent' : 'bg-primary',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="text-sm font-medium">{notification.title}</p>
                    <time className="text-xs text-muted-foreground">
                      {new Date(notification.createdAt).toLocaleString()}
                    </time>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {notification.body}
                  </p>
                </div>
                {!notification.isRead ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-xs"
                    disabled={markRead.isPending}
                    onClick={() => markRead.mutate(notification.id)}
                  >
                    Mark read
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
          <PaginationControls
            page={listQuery.data?.meta.page ?? 1}
            totalPages={listQuery.data?.meta.totalPages ?? 1}
            onPageChange={(nextPage) => setParam('page', String(nextPage))}
          />
        </>
      )}
    </div>
  );
}
