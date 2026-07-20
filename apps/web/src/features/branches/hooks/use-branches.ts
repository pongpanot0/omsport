'use client';

import { useQuery } from '@tanstack/react-query';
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
