'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type {
  AdjustInventoryInput,
  CreateProductInput,
  Inventory,
  ListProductsQuery,
  Product,
  UpdateProductInput,
} from '@repo/types';
import { productsApi } from '@/lib/business-api';

export const productKeys = {
  all: ['products'] as const,
  lists: () => [...productKeys.all, 'list'] as const,
  list: (params: Partial<ListProductsQuery>) =>
    [...productKeys.lists(), params] as const,
  details: () => [...productKeys.all, 'detail'] as const,
  detail: (id: string) => [...productKeys.details(), id] as const,
  orders: (id: string) => [...productKeys.detail(id), 'orders'] as const,
  movements: (productId: string, branchId: string) =>
    [...productKeys.detail(productId), 'movements', branchId] as const,
};

export function useProducts(params: Partial<ListProductsQuery>) {
  return useQuery({
    queryKey: productKeys.list(params),
    queryFn: () => productsApi.list(params),
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: productKeys.detail(id),
    queryFn: () => productsApi.get(id),
    enabled: !!id,
  });
}

export function useProductOrders(
  id: string,
  params: Record<string, unknown> = { pageSize: 20 },
) {
  return useQuery({
    queryKey: [...productKeys.orders(id), params],
    queryFn: () => productsApi.orders(id, params),
    enabled: !!id,
  });
}

export function useProductMovements(productId: string, branchId: string) {
  return useQuery({
    queryKey: productKeys.movements(productId, branchId),
    queryFn: () => productsApi.movements(productId, branchId),
    enabled: !!productId && !!branchId,
  });
}

export { useCategories } from '@/features/categories/hooks/use-categories';

export function useProductActivity(id: string) {
  return useQuery({
    queryKey: [...productKeys.detail(id), 'activity'],
    queryFn: () => productsApi.activity(id),
    enabled: !!id,
  });
}

export function useCreateProduct(
  options?: Omit<
    UseMutationOptions<Product, Error, CreateProductInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: productsApi.create,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useUpdateProduct(
  id: string,
  options?: Omit<
    UseMutationOptions<Product, Error, UpdateProductInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (body: UpdateProductInput) => productsApi.update(id, body),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.detail(id) });
      void queryClient.invalidateQueries({
        queryKey: [...productKeys.detail(id), 'activity'],
      });
      options?.onSuccess?.(...args);
    },
  });
}

export function useDeleteProduct(
  options?: Omit<UseMutationOptions<Product, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (id: string) => productsApi.remove(id),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useAdjustInventory(
  productId: string,
  branchId: string,
  options?: Omit<
    UseMutationOptions<Inventory, Error, AdjustInventoryInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (input: AdjustInventoryInput) =>
      productsApi.adjustInventory(productId, branchId, input),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({
        queryKey: productKeys.detail(productId),
      });
      void queryClient.invalidateQueries({
        queryKey: productKeys.movements(productId, branchId),
      });
      options?.onSuccess?.(...args);
    },
  });
}
