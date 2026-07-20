'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateBranchInput, UpdateBranchInput } from '@repo/types';
import { branchesApi } from '@/lib/business-api';

export const branchKeys = {
  all: ['branches'] as const,
  lists: () => [...branchKeys.all, 'list'] as const,
  list: (params: Record<string, unknown> = {}) =>
    [...branchKeys.lists(), params] as const,
};

export function useBranches(
  params: Record<string, unknown> = { pageSize: 100 },
) {
  return useQuery({
    queryKey: branchKeys.list(params),
    queryFn: () => branchesApi.list(params),
  });
}

export function useCreateBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: branchesApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: branchKeys.all }),
  });
}

export function useUpdateBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateBranchInput }) =>
      branchesApi.update(id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: branchKeys.all }),
  });
}

export function useDeleteBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => branchesApi.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: branchKeys.all }),
  });
}

export type BranchFormInput = CreateBranchInput & { isActive?: boolean };
