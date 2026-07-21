'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type { AdjustInventoryInput, Inventory } from '@repo/types';
import {
  productsApi,
  type InventoryImportResult,
  type InventoryRow,
} from '@/lib/business-api';
import { productKeys } from '@/features/products/hooks/use-products';

export const inventoryKeys = {
  all: ['inventory'] as const,
  list: () => [...inventoryKeys.all, 'list'] as const,
};

export function useInventory() {
  return useQuery({
    queryKey: inventoryKeys.list(),
    queryFn: productsApi.listInventory,
  });
}

export function useInventoryAdjustment(
  options?: Omit<
    UseMutationOptions<
      Inventory,
      Error,
      { productId: string; branchId: string; body: AdjustInventoryInput }
    >,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ productId, branchId, body }) =>
      productsApi.adjustInventory(productId, branchId, body),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useInventoryImport(
  options?: Omit<UseMutationOptions<InventoryImportResult, Error, File>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: productsApi.importInventory,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export type { InventoryRow };
