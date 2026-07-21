import type { AuthUser } from '@repo/types';
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import {
  approvalsApi,
  dashboardApi,
  notificationsApi,
} from '../api/business';
import {
  Card,
  EmptyState,
  ErrorState,
  formatMoney,
  LoadingState,
  RefreshScroll,
  Screen,
} from '../components/ui';
import { canApprove, type MoreDestination, type PrimaryTab } from '../navigation/role-nav';
import { colors } from '../theme';

export function HomeScreen({
  user,
  onNavigateTab,
  onOpenMoreItem,
}: {
  user: AuthUser;
  onNavigateTab: (tab: PrimaryTab) => void;
  onOpenMoreItem: (item: MoreDestination) => void;
}) {
  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => dashboardApi.summary(),
  });
  const inventoryQuery = useQuery({
    queryKey: ['dashboard', 'inventory'],
    queryFn: () => dashboardApi.inventory(),
  });
  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.unreadCount,
  });
  const pendingApprovalsQuery = useQuery({
    queryKey: ['approvals', 'pending-count'],
    queryFn: () =>
      approvalsApi.listRequests({ status: 'PENDING', pageSize: 1 }),
    enabled: canApprove(user.role),
  });

  const refreshing =
    summaryQuery.isRefetching ||
    inventoryQuery.isRefetching ||
    unreadQuery.isRefetching;

  return (
    <Screen title="Home">
      <RefreshScroll
        onRefresh={() => {
          void summaryQuery.refetch();
          void inventoryQuery.refetch();
          void unreadQuery.refetch();
          if (canApprove(user.role)) void pendingApprovalsQuery.refetch();
        }}
        refreshing={refreshing}
      >
        <Text style={styles.lede}>
          {user.organization.name} · {user.role}
        </Text>

        {summaryQuery.isLoading ? <LoadingState /> : null}
        {summaryQuery.isError ? (
          <ErrorState
            message={
              summaryQuery.error instanceof Error
                ? summaryQuery.error.message
                : 'Failed to load dashboard'
            }
            onRetry={() => void summaryQuery.refetch()}
          />
        ) : null}

        {summaryQuery.data ? (
          <View style={styles.kpiGrid}>
            <Kpi
              label="Revenue"
              value={formatMoney(
                summaryQuery.data.totalRevenue,
                summaryQuery.data.currency,
              )}
            />
            <Kpi label="Orders" value={String(summaryQuery.data.totalOrders)} />
            <Kpi
              label="New customers"
              value={String(summaryQuery.data.newCustomers)}
            />
            <Kpi
              label="Inventory value"
              value={formatMoney(
                summaryQuery.data.inventoryValue,
                summaryQuery.data.currency,
              )}
            />
            <Kpi
              label="Pending approvals"
              value={String(summaryQuery.data.pendingApprovals)}
            />
            <Kpi
              label="Unread"
              value={String(unreadQuery.data?.count ?? 0)}
            />
          </View>
        ) : null}

        {inventoryQuery.data ? (
          <Card>
            <Text style={styles.sectionTitle}>Stock alerts</Text>
            <Text style={styles.sectionBody}>
              Low stock: {inventoryQuery.data.lowStock.length} · Out of stock:{' '}
              {inventoryQuery.data.outOfStock.length}
            </Text>
            {inventoryQuery.data.lowStock.slice(0, 3).map((item) => (
              <Text key={`${item.productId}-${item.branchId}`} style={styles.alertLine}>
                {item.sku} @ {item.branchName}: {item.availableQuantity} left
              </Text>
            ))}
            {!inventoryQuery.data.lowStock.length &&
            !inventoryQuery.data.outOfStock.length ? (
              <Text style={styles.sectionBody}>No stock alerts right now.</Text>
            ) : null}
          </Card>
        ) : null}

        <Text style={styles.sectionTitle}>Shortcuts</Text>
        <View style={styles.shortcuts}>
          <Shortcut label="Inventory" onPress={() => onNavigateTab('Inventory')} />
          <Shortcut label="Orders" onPress={() => onNavigateTab('Orders')} />
          {canApprove(user.role) ? (
            <Shortcut
              label={`Approvals${
                pendingApprovalsQuery.data?.meta.total
                  ? ` (${pendingApprovalsQuery.data.meta.total})`
                  : ''
              }`}
              onPress={() => onNavigateTab('Approvals')}
            />
          ) : null}
          <Shortcut
            label="Products"
            onPress={() => onOpenMoreItem('Products')}
          />
          <Shortcut
            label="Customers"
            onPress={() => onOpenMoreItem('Customers')}
          />
          <Shortcut
            label="Notifications"
            onPress={() => onOpenMoreItem('Notifications')}
          />
        </View>

        {!summaryQuery.data &&
        !summaryQuery.isLoading &&
        !summaryQuery.isError ? (
          <EmptyState title="No dashboard data" />
        ) : null}
      </RefreshScroll>
    </Screen>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card style={styles.kpi}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
    </Card>
  );
}

function Shortcut({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} style={styles.shortcut}>
      <Text style={styles.shortcutText}>{label}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  alertLine: { color: colors.muted, fontSize: 13 },
  kpi: { flexBasis: '47%', flexGrow: 1 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  kpiValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  lede: { color: colors.muted, fontSize: 14, marginBottom: 4 },
  sectionBody: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  shortcut: { flexBasis: '47%', flexGrow: 1 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  shortcutText: { color: colors.primaryText, fontSize: 15, fontWeight: '700' },
});
