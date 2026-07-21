'use client';

import {
  Bell,
  Building2,
  CheckSquare,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Package,
  ScrollText,
  Settings,
  ShoppingCart,
  Sparkles,
  Tags,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { authApi } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';

type Role = 'OWNER' | 'ADMIN' | 'MANAGER' | 'STAFF';

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Role[];
};

const nav: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/customers', label: 'Customers', icon: Users },
  { href: '/products', label: 'Products', icon: Package },
  { href: '/categories', label: 'Categories', icon: Tags },
  { href: '/inventory', label: 'Inventory', icon: Package },
  { href: '/branches', label: 'Branches', icon: GitBranch },
  { href: '/orders', label: 'Orders', icon: ShoppingCart },
  {
    href: '/approvals',
    label: 'Approvals',
    icon: CheckSquare,
    roles: ['OWNER', 'ADMIN', 'MANAGER'],
  },
  { href: '/notifications', label: 'Notifications', icon: Bell },
  {
    href: '/audit-log',
    label: 'Audit Log',
    icon: ScrollText,
    roles: ['OWNER', 'ADMIN', 'MANAGER'],
  },
  { href: '/assistant', label: 'Assistant', icon: Sparkles },
  {
    href: '/settings/approval-workflows',
    label: 'Settings',
    icon: Settings,
    roles: ['OWNER', 'ADMIN'],
  },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);

  const role = user?.role as Role | undefined;
  const visibleNav = nav.filter(
    (item) => !item.roles || (role && item.roles.includes(role)),
  );

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    }
    clearSession();
    router.push('/login');
  };

  return (
    <div className="flex min-h-screen bg-muted/30">
      <aside className="hidden w-64 shrink-0 border-r bg-background md:flex md:flex-col">
        <div className="flex h-14 items-center gap-2 border-b px-4">
          <Building2 className="h-5 w-5 text-primary" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Business Ops</p>
            <p className="truncate text-xs text-muted-foreground">
              {user?.organization.name ?? 'Workspace'}
            </p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t p-3">
          <div className="mb-2 px-2">
            <p className="truncate text-sm font-medium">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {user?.email}
            </p>
            <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-primary">
              {user?.role}
            </p>
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start gap-2"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b bg-background px-4 md:px-6">
          <div className="md:hidden">
            <p className="text-sm font-semibold">Business Ops</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
