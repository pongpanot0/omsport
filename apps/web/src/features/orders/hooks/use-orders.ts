'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type {
  CreateOrderInput,
  ListOrdersQuery,
  Order,
  OrderStatusHistory,
} from '@repo/types';
import { ordersApi } from '@/lib/business-api';

export const orderKeys = {
  all: ['orders'] as const,
  lists: () => [...orderKeys.all, 'list'] as const,
  list: (params: Partial<ListOrdersQuery>) =>
    [...orderKeys.lists(), params] as const,
  details: () => [...orderKeys.all, 'detail'] as const,
  detail: (id: string) => [...orderKeys.details(), id] as const,
  history: (id: string) => [...orderKeys.detail(id), 'history'] as const,
};

export function useOrders(params: Partial<ListOrdersQuery>) {
  return useQuery({
    queryKey: orderKeys.list(params),
    queryFn: () => ordersApi.list(params),
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: orderKeys.detail(id),
    queryFn: () => ordersApi.get(id),
    enabled: !!id,
  });
}

export function useOrderHistory(id: string) {
  return useQuery({
    queryKey: orderKeys.history(id),
    queryFn: () => ordersApi.history(id) as Promise<OrderStatusHistory[]>,
    enabled: !!id,
  });
}

export function useCreateOrder(
  options?: Omit<
    UseMutationOptions<Order, Error, CreateOrderInput>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ordersApi.create,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: orderKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

type TransitionVars = {
  action: (id: string, comment?: string) => Promise<Order>;
  comment?: string;
};

export function useOrderTransition(
  orderId: string,
  options?: Omit<
    UseMutationOptions<Order, Error, TransitionVars>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ action, comment }: TransitionVars) =>
      action(orderId, comment),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({
        queryKey: orderKeys.detail(orderId),
      });
      void queryClient.invalidateQueries({
        queryKey: orderKeys.history(orderId),
      });
      void queryClient.invalidateQueries({ queryKey: orderKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}
