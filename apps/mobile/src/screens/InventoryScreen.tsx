import type { AuthUser } from '@repo/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiError } from '../api/client';
import { inventoryApi, type InventoryRow } from '../api/business';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  PrimaryButton,
  RefreshScroll,
  Screen,
  SearchField,
} from '../components/ui';
import { canAdjustStock } from '../navigation/role-nav';
import { colors } from '../theme';

export function InventoryScreen({ user }: { user: AuthUser }) {
  const queryClient = useQueryClient();
  const inventoryQuery = useQuery({
    queryKey: ['inventory', 'list'],
    queryFn: inventoryApi.list,
  });
  const [branchId, setBranchId] = useState('');
  const [search, setSearch] = useState('');
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);
  const [quantityDelta, setQuantityDelta] = useState('');
  const [reason, setReason] = useState('');
  const allowAdjust = canAdjustStock(user.role);

  const adjustMutation = useMutation({
    mutationFn: ({
      row,
      delta,
      note,
    }: {
      row: InventoryRow;
      delta: number;
      note: string;
    }) =>
      inventoryApi.adjust(row.productId, row.branchId, {
        quantityDelta: delta,
        reason: note,
      }),
    onSuccess: async () => {
      setAdjusting(null);
      setQuantityDelta('');
      setReason('');
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      Alert.alert('Stock adjusted');
    },
    onError: (error) => {
      Alert.alert(
        'Adjust failed',
        error instanceof ApiError ? error.message : 'Please try again.',
      );
    },
  });

  const branches = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const row of inventoryQuery.data ?? []) {
      map.set(row.branch.id, row.branch);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [inventoryQuery.data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (inventoryQuery.data ?? []).filter((row) => {
      if (branchId && row.branchId !== branchId) return false;
      if (!q) return true;
      return (
        row.product.sku.toLowerCase().includes(q) ||
        row.product.name.toLowerCase().includes(q) ||
        row.branch.name.toLowerCase().includes(q)
      );
    });
  }, [branchId, inventoryQuery.data, search]);

  return (
    <Screen title="Inventory">
      <SearchField
        onChangeText={setSearch}
        placeholder="Search SKU, product, branch"
        value={search}
      />
      <View style={styles.chips}>
        <Chip
          active={!branchId}
          label="All branches"
          onPress={() => setBranchId('')}
        />
        {branches.map((branch) => (
          <Chip
            active={branchId === branch.id}
            key={branch.id}
            label={branch.name}
            onPress={() => setBranchId(branch.id)}
          />
        ))}
      </View>

      {inventoryQuery.isLoading ? <LoadingState /> : null}
      {inventoryQuery.isError ? (
        <ErrorState
          message={
            inventoryQuery.error instanceof Error
              ? inventoryQuery.error.message
              : 'Failed to load inventory'
          }
          onRetry={() => void inventoryQuery.refetch()}
        />
      ) : null}

      {!inventoryQuery.isLoading && !inventoryQuery.isError ? (
        <RefreshScroll
          onRefresh={() => void inventoryQuery.refetch()}
          refreshing={inventoryQuery.isRefetching}
        >
          {rows.map((row) => {
            const low = row.availableQuantity <= row.reorderLevel;
            return (
              <Card key={row.id}>
                <Text style={styles.sku}>{row.product.sku}</Text>
                <Text style={styles.name}>{row.product.name}</Text>
                <Text style={styles.meta}>{row.branch.name}</Text>
                <View style={styles.counts}>
                  <Count label="On hand" value={row.quantityOnHand} />
                  <Count label="Reserved" value={row.reservedQuantity} />
                  <Count
                    label="Available"
                    value={row.availableQuantity}
                    warn={low}
                  />
                </View>
                {allowAdjust ? (
                  <PrimaryButton
                    label="Adjust stock"
                    onPress={() => setAdjusting(row)}
                    tone="muted"
                  />
                ) : null}
              </Card>
            );
          })}
          {!rows.length ? (
            <EmptyState
              body="Try another branch or search term."
              title="No inventory rows"
            />
          ) : null}
        </RefreshScroll>
      ) : null}

      <Modal
        animationType="slide"
        onRequestClose={() => setAdjusting(null)}
        transparent
        visible={!!adjusting}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Adjust stock</Text>
            <Text style={styles.meta}>
              {adjusting?.product.sku} · {adjusting?.branch.name}
            </Text>
            <TextInput
              keyboardType="number-pad"
              onChangeText={setQuantityDelta}
              placeholder="Quantity delta (+/-)"
              style={styles.input}
              value={quantityDelta}
            />
            <TextInput
              onChangeText={setReason}
              placeholder="Reason"
              style={styles.input}
              value={reason}
            />
            <PrimaryButton
              disabled={adjustMutation.isPending}
              label={adjustMutation.isPending ? 'Saving…' : 'Save adjustment'}
              onPress={() => {
                if (!adjusting) return;
                const delta = Number(quantityDelta);
                if (!Number.isInteger(delta) || delta === 0) {
                  Alert.alert('Enter a non-zero integer delta');
                  return;
                }
                if (!reason.trim()) {
                  Alert.alert('Reason is required');
                  return;
                }
                adjustMutation.mutate({
                  row: adjusting,
                  delta,
                  note: reason.trim(),
                });
              }}
            />
            <PrimaryButton
              label="Cancel"
              onPress={() => setAdjusting(null)}
              tone="muted"
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Count({
  label,
  value,
  warn,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <View style={styles.count}>
      <Text style={styles.countLabel}>{label}</Text>
      <Text style={[styles.countValue, warn && styles.warn]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  count: { flex: 1 },
  countLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  counts: { flexDirection: 'row', gap: 8, marginVertical: 8 },
  countValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 15,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  meta: { color: colors.muted, fontSize: 13 },
  modalBackdrop: {
    backgroundColor: 'rgba(15,23,42,0.45)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    gap: 8,
    padding: 20,
  },
  modalTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  sku: { color: colors.primaryText, fontSize: 12, fontWeight: '700' },
  warn: { color: colors.danger },
});
