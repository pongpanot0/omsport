import type { Order, OrderStatus } from '@repo/types';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ordersApi } from '../api/business';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  formatDate,
  formatMoney,
  LoadingState,
  MetaRow,
  RefreshScroll,
  Screen,
  StatusPill,
} from '../components/ui';
import { colors } from '../theme';

const STATUS_FILTERS: Array<OrderStatus | 'ALL'> = [
  'ALL',
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PROCESSING',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
];

export function OrdersScreen({
  onOpenOrder,
}: {
  onOpenOrder: (orderId: string) => void;
}) {
  const [status, setStatus] = useState<OrderStatus | 'ALL'>('ALL');
  const ordersQuery = useQuery({
    queryKey: ['orders', 'list', status],
    queryFn: () =>
      ordersApi.list({
        pageSize: 50,
        ...(status === 'ALL' ? {} : { status }),
      }),
  });

  const orders = ordersQuery.data?.data ?? [];

  return (
    <Screen title="Orders">
      <View style={styles.chips}>
        {STATUS_FILTERS.map((item) => (
          <Chip
            active={status === item}
            key={item}
            label={item === 'ALL' ? 'All' : item.replaceAll('_', ' ')}
            onPress={() => setStatus(item)}
          />
        ))}
      </View>

      {ordersQuery.isLoading ? <LoadingState /> : null}
      {ordersQuery.isError ? (
        <ErrorState
          message={
            ordersQuery.error instanceof Error
              ? ordersQuery.error.message
              : 'Failed to load orders'
          }
          onRetry={() => void ordersQuery.refetch()}
        />
      ) : null}

      {!ordersQuery.isLoading && !ordersQuery.isError ? (
        <RefreshScroll
          onRefresh={() => void ordersQuery.refetch()}
          refreshing={ordersQuery.isRefetching}
        >
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              onPress={() => onOpenOrder(order.id)}
              order={order}
            />
          ))}
          {!orders.length ? (
            <EmptyState title="No orders" body="Nothing matches this filter." />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

export function OrderDetailScreen({
  orderId,
  onBack,
}: {
  orderId: string;
  onBack: () => void;
}) {
  const orderQuery = useQuery({
    queryKey: ['orders', 'detail', orderId],
    queryFn: () => ordersApi.get(orderId),
  });
  const historyQuery = useQuery({
    queryKey: ['orders', 'history', orderId],
    queryFn: () => ordersApi.history(orderId),
  });

  const order = orderQuery.data;

  return (
    <Screen onBack={onBack} title={order?.orderNumber ?? 'Order'}>
      {orderQuery.isLoading ? <LoadingState /> : null}
      {orderQuery.isError ? (
        <ErrorState
          message={
            orderQuery.error instanceof Error
              ? orderQuery.error.message
              : 'Failed to load order'
          }
          onRetry={() => void orderQuery.refetch()}
        />
      ) : null}

      {order ? (
        <RefreshScroll
          onRefresh={() => {
            void orderQuery.refetch();
            void historyQuery.refetch();
          }}
          refreshing={orderQuery.isRefetching || historyQuery.isRefetching}
        >
          <Card>
            <StatusPill status={order.status} />
            <MetaRow
              label="Customer"
              value={order.customer?.name ?? order.customerId}
            />
            <MetaRow
              label="Branch"
              value={order.branch?.name ?? order.branchId}
            />
            <MetaRow
              label="Total"
              value={formatMoney(order.total, order.currency)}
            />
            <MetaRow label="Created" value={formatDate(order.createdAt)} />
            {order.notes ? <MetaRow label="Notes" value={order.notes} /> : null}
          </Card>

          <Text style={styles.section}>Line items</Text>
          {(order.items ?? []).map((item) => (
            <Card key={item.id}>
              <Text style={styles.itemTitle}>
                {item.nameSnapshot} · {item.skuSnapshot}
              </Text>
              <Text style={styles.meta}>
                Qty {item.quantity} · {formatMoney(item.unitPrice, order.currency)}{' '}
                · {formatMoney(item.lineSubtotal, order.currency)}
              </Text>
            </Card>
          ))}
          {!order.items?.length ? (
            <EmptyState title="No line items on this order" />
          ) : null}

          <Text style={styles.section}>Status history</Text>
          {(historyQuery.data ?? []).map((entry) => (
            <Card key={entry.id}>
              <Text style={styles.itemTitle}>
                {entry.fromStatus ?? '—'} → {entry.toStatus}
              </Text>
              <Text style={styles.meta}>{formatDate(entry.createdAt)}</Text>
              {entry.comment ? (
                <Text style={styles.meta}>{entry.comment}</Text>
              ) : null}
            </Card>
          ))}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

function OrderCard({
  order,
  onPress,
}: {
  order: Order;
  onPress: () => void;
}) {
  const subtitle = useMemo(
    () =>
      [
        order.customer?.name,
        order.branch?.name,
        formatMoney(order.total, order.currency),
      ]
        .filter(Boolean)
        .join(' · '),
    [order],
  );

  return (
    <Card onPress={onPress}>
      <View style={styles.row}>
        <Text style={styles.orderNumber}>{order.orderNumber}</Text>
        <StatusPill status={order.status} />
      </View>
      <Text style={styles.meta}>{subtitle}</Text>
      <Text style={styles.meta}>{formatDate(order.createdAt)}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  itemTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 13 },
  orderNumber: { color: colors.text, flex: 1, fontSize: 16, fontWeight: '800' },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  section: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 8,
  },
});
