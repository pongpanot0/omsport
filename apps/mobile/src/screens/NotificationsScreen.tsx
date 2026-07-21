import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { notificationsApi } from '../api/business';
import {
  Card,
  EmptyState,
  ErrorState,
  formatDate,
  LoadingState,
  RefreshScroll,
  Screen,
} from '../components/ui';
import { colors } from '../theme';

export function NotificationsScreen({ onBack }: { onBack: () => void }) {
  const queryClient = useQueryClient();
  const listQuery = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => notificationsApi.list({ pageSize: 50 }),
  });

  const markRead = useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => {
      Alert.alert(
        'Unable to mark read',
        error instanceof ApiError ? error.message : 'Please try again.',
      );
    },
  });

  const markAll = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      Alert.alert('All notifications marked read');
    },
    onError: (error) => {
      Alert.alert(
        'Unable to mark all read',
        error instanceof ApiError ? error.message : 'Please try again.',
      );
    },
  });

  return (
    <Screen
      onBack={onBack}
      right={
        <Pressable
          disabled={markAll.isPending}
          onPress={() => markAll.mutate()}
        >
          <Text style={styles.readAll}>
            {markAll.isPending ? '…' : 'Read all'}
          </Text>
        </Pressable>
      }
      title="Notifications"
    >
      {listQuery.isLoading ? <LoadingState /> : null}
      {listQuery.isError ? (
        <ErrorState
          message={
            listQuery.error instanceof Error
              ? listQuery.error.message
              : 'Failed to load notifications'
          }
          onRetry={() => void listQuery.refetch()}
        />
      ) : null}
      {!listQuery.isLoading && !listQuery.isError ? (
        <RefreshScroll
          onRefresh={() => void listQuery.refetch()}
          refreshing={listQuery.isRefetching}
        >
          {(listQuery.data?.data ?? []).map((item) => (
            <Card
              key={item.id}
              onPress={() => {
                if (!item.isRead) markRead.mutate(item.id);
              }}
              style={!item.isRead ? styles.unread : undefined}
            >
              <View style={styles.row}>
                <Text style={styles.title}>{item.title}</Text>
                {!item.isRead ? <View style={styles.dot} /> : null}
              </View>
              <Text style={styles.body}>{item.body}</Text>
              <Text style={styles.meta}>{formatDate(item.createdAt)}</Text>
            </Card>
          ))}
          {!listQuery.data?.data.length ? (
            <EmptyState title="No notifications" />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.text, fontSize: 14, lineHeight: 20 },
  dot: {
    backgroundColor: colors.primary,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  meta: { color: colors.muted, fontSize: 12 },
  readAll: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  title: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '800' },
  unread: { borderColor: colors.primarySoft },
});
