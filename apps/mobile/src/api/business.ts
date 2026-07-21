import type {
  AdjustInventoryInput,
  ApprovalRequest,
  Branch,
  Category,
  Customer,
  DashboardInventory,
  DashboardSummary,
  Inventory,
  ListCustomersQuery,
  ListOrdersQuery,
  ListProductsQuery,
  Notification,
  Order,
  OrderStatusHistory,
  PaginationMeta,
  Product,
  UnreadCount,
} from '@repo/types';
import { apiClient } from './client';

type Paginated<T> = { data: T[]; meta: PaginationMeta };

export type InventoryRow = Inventory & {
  branch: { id: string; name: string; code: string };
  product: { id: string; name: string; sku: string };
};

function toQuery(params: Record<string, unknown>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const dashboardApi = {
  summary: (params: { branchId?: string } = {}) =>
    apiClient<DashboardSummary>(`/dashboard/summary${toQuery(params)}`),
  inventory: (params: { branchId?: string } = {}) =>
    apiClient<DashboardInventory>(`/dashboard/inventory${toQuery(params)}`),
};

export const branchesApi = {
  list: (params: Record<string, unknown> = { pageSize: 100 }) =>
    apiClient<Paginated<Branch>>(`/branches${toQuery(params)}`),
};

export const inventoryApi = {
  list: () => apiClient<InventoryRow[]>('/inventory'),
  adjust: (
    productId: string,
    branchId: string,
    body: AdjustInventoryInput,
  ) =>
    apiClient<Inventory>(`/inventory/${productId}/${branchId}/adjustments`, {
      method: 'POST',
      body,
    }),
};

export const ordersApi = {
  list: (params: Partial<ListOrdersQuery> = {}) =>
    apiClient<Paginated<Order>>(`/orders${toQuery(params)}`),
  get: (id: string) => apiClient<Order>(`/orders/${id}`),
  history: (id: string) =>
    apiClient<OrderStatusHistory[]>(`/orders/${id}/history`),
};

export type ListApprovalRequestsParams = {
  page?: number;
  pageSize?: number;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
};

export const approvalsApi = {
  listRequests: (params: ListApprovalRequestsParams = {}) =>
    apiClient<Paginated<ApprovalRequest>>(
      `/approvals/requests${toQuery(params)}`,
    ),
  getRequest: (id: string) =>
    apiClient<ApprovalRequest>(`/approvals/requests/${id}`),
  approve: (id: string, comment?: string) =>
    apiClient<ApprovalRequest>(`/approvals/requests/${id}/approve`, {
      method: 'POST',
      body: { comment: comment || undefined },
    }),
  reject: (id: string, comment: string) =>
    apiClient<ApprovalRequest>(`/approvals/requests/${id}/reject`, {
      method: 'POST',
      body: { comment },
    }),
};

export const productsApi = {
  list: (params: Partial<ListProductsQuery> = {}) =>
    apiClient<Paginated<Product>>(`/products${toQuery(params)}`),
  get: (id: string) =>
    apiClient<Product & { inventories?: Inventory[] }>(`/products/${id}`),
  categories: () => apiClient<Category[]>('/categories'),
};

export const customersApi = {
  list: (params: Partial<ListCustomersQuery> = {}) =>
    apiClient<Paginated<Customer>>(`/customers${toQuery(params)}`),
  get: (id: string) => apiClient<Customer>(`/customers/${id}`),
};

export type ListNotificationsParams = {
  page?: number;
  pageSize?: number;
  unreadOnly?: boolean;
};

export const notificationsApi = {
  list: (params: ListNotificationsParams = {}) =>
    apiClient<Paginated<Notification>>(`/notifications${toQuery(params)}`),
  unreadCount: () => apiClient<UnreadCount>('/notifications/unread-count'),
  markRead: (id: string) =>
    apiClient<Notification>(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () =>
    apiClient<{ ok: boolean }>('/notifications/read-all', { method: 'PATCH' }),
};
