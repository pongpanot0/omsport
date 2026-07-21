import type { ApprovalRequest } from '@repo/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiError } from '../api/client';
import { approvalsApi } from '../api/business';
import {
  Card,
  EmptyState,
  ErrorState,
  formatDate,
  formatMoney,
  LoadingState,
  MetaRow,
  PrimaryButton,
  RefreshScroll,
  Screen,
  StatusPill,
} from '../components/ui';
import { colors } from '../theme';

export function ApprovalsScreen({
  onOpenRequest,
}: {
  onOpenRequest: (requestId: string) => void;
}) {
  const listQuery = useQuery({
    queryKey: ['approvals', 'requests', 'PENDING'],
    queryFn: () =>
      approvalsApi.listRequests({ status: 'PENDING', pageSize: 50 }),
  });

  return (
    <Screen title="Approvals">
      {listQuery.isLoading ? <LoadingState /> : null}
      {listQuery.isError ? (
        <ErrorState
          message={
            listQuery.error instanceof Error
              ? listQuery.error.message
              : 'Failed to load approvals'
          }
          onRetry={() => void listQuery.refetch()}
        />
      ) : null}

      {!listQuery.isLoading && !listQuery.isError ? (
        <RefreshScroll
          onRefresh={() => void listQuery.refetch()}
          refreshing={listQuery.isRefetching}
        >
          {(listQuery.data?.data ?? []).map((request) => (
            <Card key={request.id} onPress={() => onOpenRequest(request.id)}>
              <View style={styles.row}>
                <Text style={styles.title}>
                  {request.entity?.orderNumber ?? request.entityId.slice(0, 8)}
                </Text>
                <StatusPill status={request.status} />
              </View>
              <Text style={styles.meta}>
                {request.entity?.customerName ?? 'Unknown customer'} ·{' '}
                {formatMoney(
                  request.entity?.total,
                  request.entity?.currency,
                )}
              </Text>
              <Text style={styles.meta}>
                Requested {formatDate(request.createdAt)}
              </Text>
            </Card>
          ))}
          {!listQuery.data?.data.length ? (
            <EmptyState
              body="You're caught up."
              title="No pending approvals"
            />
          ) : null}
        </RefreshScroll>
      ) : null}
    </Screen>
  );
}

export function ApprovalDetailScreen({
  requestId,
  onBack,
}: {
  requestId: string;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const detailQuery = useQuery({
    queryKey: ['approvals', 'request', requestId],
    queryFn: () => approvalsApi.getRequest(requestId),
  });
  const [decision, setDecision] = useState<'approve' | 'reject' | null>(null);
  const [comment, setComment] = useState('');

  const decideMutation = useMutation({
    mutationFn: async ({
      type,
      note,
    }: {
      type: 'approve' | 'reject';
      note: string;
    }) => {
      if (type === 'approve') {
        return approvalsApi.approve(requestId, note || undefined);
      }
      return approvalsApi.reject(requestId, note);
    },
    onSuccess: async () => {
      setDecision(null);
      setComment('');
      await queryClient.invalidateQueries({ queryKey: ['approvals'] });
      Alert.alert('Decision saved');
      onBack();
    },
    onError: (error) => {
      Alert.alert(
        'Decision failed',
        error instanceof ApiError ? error.message : 'Please try again.',
      );
    },
  });

  const request = detailQuery.data;

  return (
    <Screen onBack={onBack} title="Approval">
      {detailQuery.isLoading ? <LoadingState /> : null}
      {detailQuery.isError ? (
        <ErrorState
          message={
            detailQuery.error instanceof Error
              ? detailQuery.error.message
              : 'Failed to load request'
          }
          onRetry={() => void detailQuery.refetch()}
        />
      ) : null}

      {request ? (
        <RefreshScroll
          onRefresh={() => void detailQuery.refetch()}
          refreshing={detailQuery.isRefetching}
        >
          <RequestSummary request={request} />
          {request.status === 'PENDING' ? (
            <View style={styles.actions}>
              <PrimaryButton
                label="Approve"
                onPress={() => setDecision('approve')}
              />
              <PrimaryButton
                label="Reject"
                onPress={() => setDecision('reject')}
                tone="danger"
              />
            </View>
          ) : null}
        </RefreshScroll>
      ) : null}

      <Modal
        animationType="slide"
        onRequestClose={() => setDecision(null)}
        transparent
        visible={!!decision}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {decision === 'approve' ? 'Approve request' : 'Reject request'}
            </Text>
            <TextInput
              multiline
              onChangeText={setComment}
              placeholder={
                decision === 'reject'
                  ? 'Comment (required)'
                  : 'Comment (optional)'
              }
              style={styles.input}
              value={comment}
            />
            <PrimaryButton
              disabled={decideMutation.isPending}
              label={decideMutation.isPending ? 'Saving…' : 'Confirm'}
              onPress={() => {
                if (!decision) return;
                if (decision === 'reject' && !comment.trim()) {
                  Alert.alert('A comment is required to reject');
                  return;
                }
                decideMutation.mutate({
                  type: decision,
                  note: comment.trim(),
                });
              }}
              tone={decision === 'reject' ? 'danger' : 'primary'}
            />
            <PrimaryButton
              label="Cancel"
              onPress={() => setDecision(null)}
              tone="muted"
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function RequestSummary({ request }: { request: ApprovalRequest }) {
  return (
    <Card>
      <StatusPill status={request.status} />
      <MetaRow
        label="Order"
        value={request.entity?.orderNumber ?? request.entityId}
      />
      <MetaRow
        label="Customer"
        value={request.entity?.customerName ?? '—'}
      />
      <MetaRow
        label="Amount"
        value={formatMoney(request.entity?.total, request.entity?.currency)}
      />
      <MetaRow
        label="Branch"
        value={request.entity?.branchName ?? '—'}
      />
      <MetaRow
        label="Requested by"
        value={
          request.requestedBy
            ? `${request.requestedBy.firstName} ${request.requestedBy.lastName}`
            : '—'
        }
      />
      <MetaRow label="Workflow" value={request.workflow?.name ?? '—'} />
      <MetaRow label="Created" value={formatDate(request.createdAt)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 10 },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 15,
    minHeight: 96,
    paddingHorizontal: 12,
    paddingVertical: 12,
    textAlignVertical: 'top',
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
    gap: 10,
    padding: 20,
  },
  modalTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  title: { color: colors.text, flex: 1, fontSize: 16, fontWeight: '800' },
});
