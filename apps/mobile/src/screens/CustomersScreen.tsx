import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { customersApi } from '../api/business';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  MetaRow,
  RefreshScroll,
  Screen,
  SearchField,
  StatusPill,
} from '../components/ui';
import { colors } from '../theme';

export function CustomersScreen({
  onBack,
  onOpenCustomer,
}: {
  onBack: () => void;
  onOpenCustomer: (customerId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const customersQuery = useQuery({
    queryKey: ['customers', 'list', search],
    queryFn: () =>
      customersApi.list({
        pageSize: 50,
        search: search.trim() || undefined,
      }),
  });

  return (
    <Screen onBack={onBack} title="Customers">
      <SearchField
        onChangeText={setSearch}
        placeholder="Search customers"
        value={search}
      />
      {customersQuery.isLoading ? <LoadingState /> : null}
      {customersQuery.isError ? (
        <ErrorState
          message={
            customersQuery.error instanceof Error
              ? customersQuery.error.message
              : 'Failed to load customers'
          }
          onRetry={() => void customersQuery.refetch()}
        />
      ) : null}
      {!customersQuery.isLoading && !customersQuery.isError ? (
        <RefreshScroll
          contentContainerStyle={styles.list}
          onRefresh={() => void customersQuery.refetch()}
          refreshing={customersQuery.isRefetching}
        >
          {(customersQuery.data?.data ?? []).map((customer) => (
            <Card
              key={customer.id}
              onPress={() => onOpenCustomer(customer.id)}
            >
              <Text style={styles.code}>{customer.customerCode}</Text>
              <Text style={styles.name}>{customer.name}</Text>
              <Text style={styles.meta}>
                {[customer.email, customer.phone].filter(Boolean).join(' · ') ||
                  customer.customerType}
              </Text>
              <StatusPill status={customer.status} />
            </Card>
          ))}
          {!customersQuery.data?.data.length ? (
            <EmptyState title="No customers found" />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

export function CustomerDetailScreen({
  customerId,
  onBack,
}: {
  customerId: string;
  onBack: () => void;
}) {
  const customerQuery = useQuery({
    queryKey: ['customers', 'detail', customerId],
    queryFn: () => customersApi.get(customerId),
  });
  const customer = customerQuery.data;

  return (
    <Screen onBack={onBack} title={customer?.name ?? 'Customer'}>
      {customerQuery.isLoading ? <LoadingState /> : null}
      {customerQuery.isError ? (
        <ErrorState
          message={
            customerQuery.error instanceof Error
              ? customerQuery.error.message
              : 'Failed to load customer'
          }
          onRetry={() => void customerQuery.refetch()}
        />
      ) : null}
      {customer ? (
        <RefreshScroll
          onRefresh={() => void customerQuery.refetch()}
          refreshing={customerQuery.isRefetching}
        >
          <Card>
            <StatusPill status={customer.status} />
            <MetaRow label="Code" value={customer.customerCode} />
            <MetaRow label="Type" value={customer.customerType} />
            <MetaRow label="Email" value={customer.email ?? '—'} />
            <MetaRow label="Phone" value={customer.phone ?? '—'} />
            <MetaRow label="Company" value={customer.companyName ?? '—'} />
            <MetaRow label="Tax ID" value={customer.taxId ?? '—'} />
            <MetaRow label="Address" value={customer.address ?? '—'} />
          </Card>
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { color: colors.primaryText, fontSize: 12, fontWeight: '700' },
  list: { marginTop: 10 },
  meta: { color: colors.muted, fontSize: 13 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
