'use client';

import { useQuery } from '@tanstack/react-query';
import {
  dashboardApi,
  type DashboardRangeParams,
  type DashboardRevenueParams,
} from '@/lib/business-api';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: (params: DashboardRangeParams) =>
    [...dashboardKeys.all, 'summary', params] as const,
  revenue: (params: DashboardRevenueParams) =>
    [...dashboardKeys.all, 'revenue', params] as const,
  orders: (params: DashboardRangeParams) =>
    [...dashboardKeys.all, 'orders', params] as const,
  inventory: (params: { branchId?: string }) =>
    [...dashboardKeys.all, 'inventory', params] as const,
};

export function useDashboardSummary(params: DashboardRangeParams) {
  return useQuery({
    queryKey: dashboardKeys.summary(params),
    queryFn: () => dashboardApi.summary(params),
  });
}

export function useDashboardRevenue(params: DashboardRevenueParams) {
  return useQuery({
    queryKey: dashboardKeys.revenue(params),
    queryFn: () => dashboardApi.revenue(params),
  });
}

export function useDashboardOrders(params: DashboardRangeParams) {
  return useQuery({
    queryKey: dashboardKeys.orders(params),
    queryFn: () => dashboardApi.orders(params),
  });
}

export function useDashboardInventory(params: { branchId?: string }) {
  return useQuery({
    queryKey: dashboardKeys.inventory(params),
    queryFn: () => dashboardApi.inventory(params),
  });
}
