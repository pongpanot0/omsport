'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type { Notification } from '@repo/types';
import {
  notificationsApi,
  type ListNotificationsParams,
} from '@/lib/business-api';

export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (params: ListNotificationsParams) =>
    [...notificationKeys.lists(), params] as const,
  unreadCount: () => [...notificationKeys.all, 'unread-count'] as const,
};

export function useNotifications(params: ListNotificationsParams) {
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: () => notificationsApi.list(params),
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: notificationsApi.unreadCount,
    // Realtime events invalidate this; polling is just a safety net.
    refetchInterval: 60_000,
  });
}

export function useMarkNotificationRead(
  options?: Omit<UseMutationOptions<Notification, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: notificationsApi.markRead,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useMarkAllNotificationsRead(
  options?: Omit<UseMutationOptions<{ ok: boolean }, Error, void>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}
