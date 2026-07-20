'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type {
  ApprovalRequest,
  ApprovalWorkflow,
  CreateApprovalWorkflowInput,
  UpdateApprovalWorkflowInput,
} from '@repo/types';
import {
  approvalsApi,
  type ListApprovalRequestsParams,
} from '@/lib/business-api';

export const approvalKeys = {
  all: ['approvals'] as const,
  workflows: () => [...approvalKeys.all, 'workflows'] as const,
  workflow: (id: string) => [...approvalKeys.workflows(), id] as const,
  requests: () => [...approvalKeys.all, 'requests'] as const,
  requestList: (params: ListApprovalRequestsParams) =>
    [...approvalKeys.requests(), 'list', params] as const,
  request: (id: string) => [...approvalKeys.requests(), 'detail', id] as const,
};

// Workflows

export function useApprovalWorkflows() {
  return useQuery({
    queryKey: approvalKeys.workflows(),
    queryFn: approvalsApi.listWorkflows,
  });
}

export function useApprovalWorkflow(id: string) {
  return useQuery({
    queryKey: approvalKeys.workflow(id),
    queryFn: () => approvalsApi.getWorkflow(id),
    enabled: !!id,
  });
}

export function useCreateApprovalWorkflow(
  options?: Omit<
    UseMutationOptions<ApprovalWorkflow, Error, CreateApprovalWorkflowInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: approvalsApi.createWorkflow,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: approvalKeys.workflows() });
      options?.onSuccess?.(...args);
    },
  });
}

type UpdateWorkflowVars = { id: string; body: UpdateApprovalWorkflowInput };

export function useUpdateApprovalWorkflow(
  options?: Omit<
    UseMutationOptions<ApprovalWorkflow, Error, UpdateWorkflowVars>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ id, body }: UpdateWorkflowVars) =>
      approvalsApi.updateWorkflow(id, body),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: approvalKeys.workflows() });
      options?.onSuccess?.(...args);
    },
  });
}

export function useDeleteApprovalWorkflow(
  options?: Omit<UseMutationOptions<ApprovalWorkflow, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: approvalsApi.deleteWorkflow,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: approvalKeys.workflows() });
      options?.onSuccess?.(...args);
    },
  });
}

// Requests

export function useApprovalRequests(params: ListApprovalRequestsParams) {
  return useQuery({
    queryKey: approvalKeys.requestList(params),
    queryFn: () => approvalsApi.listRequests(params),
  });
}

export function useApprovalRequest(id: string) {
  return useQuery({
    queryKey: approvalKeys.request(id),
    queryFn: () => approvalsApi.getRequest(id),
    enabled: !!id,
  });
}

type DecisionVars = { id: string; comment?: string };

export function useApproveRequest(
  options?: Omit<
    UseMutationOptions<ApprovalRequest, Error, DecisionVars>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ id, comment }: DecisionVars) =>
      approvalsApi.approve(id, comment),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: approvalKeys.requests() });
      options?.onSuccess?.(...args);
    },
  });
}

type RejectVars = { id: string; comment: string };

export function useRejectRequest(
  options?: Omit<
    UseMutationOptions<ApprovalRequest, Error, RejectVars>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ id, comment }: RejectVars) =>
      approvalsApi.reject(id, comment),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: approvalKeys.requests() });
      options?.onSuccess?.(...args);
    },
  });
}
