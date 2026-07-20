'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import type { Notification, SocketEventEnvelope } from '@repo/types';
import { notificationKeys } from '@/features/notifications/hooks/use-notifications';
import { useAuthStore } from '@/stores/auth-store';

// Socket.io lives on the API origin, not under the /api/v1 prefix.
const SOCKET_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'
).replace(/\/api\/v\d+\/?$/, '');

type NotificationEnvelope = SocketEventEnvelope & {
  payload: { notification?: Notification };
};

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!accessToken) return;

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });

    const invalidateNotifications = () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    };

    socket.on('notification.created', (envelope: NotificationEnvelope) => {
      invalidateNotifications();
      const notification = envelope?.payload?.notification;
      if (notification?.title) {
        toast.info(notification.title, {
          description: notification.body,
        });
      }
    });

    socket.on('notification.updated', invalidateNotifications);

    return () => {
      socket.disconnect();
    };
  }, [accessToken, queryClient]);

  return <>{children}</>;
}
