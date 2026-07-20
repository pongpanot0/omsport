'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type {
  Category,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@repo/types';
import { productsApi } from '@/lib/business-api';

export const categoryKeys = {
  all: ['categories'] as const,
  lists: () => [...categoryKeys.all, 'list'] as const,
};

export function useCategories() {
  return useQuery({
    queryKey: categoryKeys.lists(),
    queryFn: () => productsApi.categories(),
  });
}

export function useCreateCategory(
  options?: Omit<
    UseMutationOptions<Category, Error, CreateCategoryInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: productsApi.createCategory,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: categoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      options?.onSuccess?.(...args);
    },
  });
}

export function useUpdateCategory(
  options?: Omit<
    UseMutationOptions<
      Category,
      Error,
      { id: string; body: UpdateCategoryInput }
    >,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ id, body }) => productsApi.updateCategory(id, body),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: categoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      options?.onSuccess?.(...args);
    },
  });
}

export function useDeleteCategory(
  options?: Omit<UseMutationOptions<Category, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (id) => productsApi.removeCategory(id),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: categoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      options?.onSuccess?.(...args);
    },
  });
}
