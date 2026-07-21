import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text } from 'react-native';
import { branchesApi } from '../api/business';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  MetaRow,
  RefreshScroll,
  Screen,
  StatusPill,
} from '../components/ui';
import { colors } from '../theme';

export function BranchesScreen({ onBack }: { onBack: () => void }) {
  const branchesQuery = useQuery({
    queryKey: ['branches', 'list'],
    queryFn: () => branchesApi.list({ pageSize: 100 }),
  });

  return (
    <Screen onBack={onBack} title="Branches">
      {branchesQuery.isLoading ? <LoadingState /> : null}
      {branchesQuery.isError ? (
        <ErrorState
          message={
            branchesQuery.error instanceof Error
              ? branchesQuery.error.message
              : 'Failed to load branches'
          }
          onRetry={() => void branchesQuery.refetch()}
        />
      ) : null}
      {!branchesQuery.isLoading && !branchesQuery.isError ? (
        <RefreshScroll
          onRefresh={() => void branchesQuery.refetch()}
          refreshing={branchesQuery.isRefetching}
        >
          {(branchesQuery.data?.data ?? []).map((branch) => (
            <Card key={branch.id}>
              <Text style={styles.code}>{branch.code}</Text>
              <Text style={styles.name}>{branch.name}</Text>
              <StatusPill status={branch.isActive ? 'ACTIVE' : 'INACTIVE'} />
              <MetaRow label="City" value={branch.city ?? '—'} />
              <MetaRow label="Phone" value={branch.phone ?? '—'} />
              <MetaRow label="Address" value={branch.address ?? '—'} />
            </Card>
          ))}
          {!branchesQuery.data?.data.length ? (
            <EmptyState title="No branches" />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { color: colors.primaryText, fontSize: 12, fontWeight: '700' },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
