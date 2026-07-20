'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type {
  CreateCustomerInput,
  CreateCustomerNoteInput,
  Customer,
  CustomerNote,
  ListCustomersQuery,
} from '@repo/types';
import { customersApi } from '@/lib/business-api';

export const customerKeys = {
  all: ['customers'] as const,
  lists: () => [...customerKeys.all, 'list'] as const,
  list: (params: Partial<ListCustomersQuery>) =>
    [...customerKeys.lists(), params] as const,
  details: () => [...customerKeys.all, 'detail'] as const,
  detail: (id: string) => [...customerKeys.details(), id] as const,
  notes: (id: string) => [...customerKeys.detail(id), 'notes'] as const,
  activity: (id: string) => [...customerKeys.detail(id), 'activity'] as const,
  orders: (id: string) => [...customerKeys.detail(id), 'orders'] as const,
};

export function useCustomers(params: Partial<ListCustomersQuery>) {
  return useQuery({
    queryKey: customerKeys.list(params),
    queryFn: () => customersApi.list(params),
  });
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: () => customersApi.get(id),
    enabled: !!id,
  });
}

export function useCustomerNotes(id: string) {
  return useQuery({
    queryKey: customerKeys.notes(id),
    queryFn: () => customersApi.notes(id),
    enabled: !!id,
  });
}

export function useCustomerActivity(id: string) {
  return useQuery({
    queryKey: customerKeys.activity(id),
    queryFn: () => customersApi.activity(id),
    enabled: !!id,
  });
}

export function useCustomerOrders(
  id: string,
  params: Record<string, unknown> = { pageSize: 50 },
) {
  return useQuery({
    queryKey: [...customerKeys.orders(id), params],
    queryFn: () => customersApi.orders(id, params),
    enabled: !!id,
  });
}

export function useCreateCustomer(
  options?: Omit<
    UseMutationOptions<Customer, Error, CreateCustomerInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: customersApi.create,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useDeleteCustomer(
  options?: Omit<UseMutationOptions<Customer, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (id: string) => customersApi.remove(id),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

export function useAddCustomerNote(
  customerId: string,
  options?: Omit<UseMutationOptions<CustomerNote, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (body: string) =>
      customersApi.addNote(customerId, {
        body,
      } satisfies CreateCustomerNoteInput),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({
        queryKey: customerKeys.notes(customerId),
      });
      void queryClient.invalidateQueries({
        queryKey: customerKeys.activity(customerId),
      });
      options?.onSuccess?.(...args);
    },
  });
}
