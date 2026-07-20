'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { RealtimeProvider } from '@/components/providers/realtime-provider';
import { authApi } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const setUser = useAuthStore((s) => s.setUser);
  const clearSession = useAuthStore((s) => s.clearSession);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: authApi.me,
    enabled: !!accessToken || !!user,
    retry: false,
  });

  useEffect(() => {
    if (meQuery.data) {
      setUser(meQuery.data);
    }
  }, [meQuery.data, setUser]);

  useEffect(() => {
    if (meQuery.isError) {
      clearSession();
      router.replace('/login');
    }
  }, [meQuery.isError, clearSession, router]);

  useEffect(() => {
    if (!accessToken && !user) {
      // Try silent refresh via cookie
      authApi
        .refresh()
        .then((data) => {
          useAuthStore.getState().setSession(data);
        })
        .catch(() => {
          router.replace('/login');
        });
    }
  }, [accessToken, user, router]);

  if (!user && meQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading workspace…
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <RealtimeProvider>
      <DashboardShell>{children}</DashboardShell>
    </RealtimeProvider>
  );
}
