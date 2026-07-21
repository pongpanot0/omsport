import type {
  CreateCustomerInput,
  CreateCustomerNoteInput,
  CreateOrderInput,
  CreateCategoryInput,
  CreateProductInput,
  Customer,
  CustomerNote,
  ActivityLog,
  ListCustomersQuery,
  ListOrdersQuery,
  ListProductsQuery,
  Order,
  PaginationMeta,
  Product,
  UpdateCategoryInput,
  UpdateCustomerInput,
  UpdateOrderInput,
  UpdateProductInput,
  Branch,
  CreateBranchInput,
  Category,
  Inventory,
  InventoryMovement,
  AdjustInventoryInput,
  AiConversation,
  AiInsightResponse,
  AiMessage,
  ApprovalRequest,
  ApprovalWorkflow,
  AuditLog,
  CreateAiConversationInput,
  CreateApprovalWorkflowInput,
  DashboardInventory,
  DashboardOrders,
  DashboardRevenue,
  DashboardSummary,
  Notification,
  UnreadCount,
  UpdateApprovalWorkflowInput,
  UpdateBranchInput,
} from '@repo/types';
import { apiClient } from '@/lib/api-client';

type Paginated<T> = { data: T[]; meta: PaginationMeta };

export type InventoryRow = Inventory & {
  branch: { id: string; name: string; code: string };
  product: { id: string; name: string; sku: string };
};

export type InventoryImportResult = {
  successCount: number;
  failureCount: number;
  failures: Array<{
    row: number;
    sku?: string;
    branchCode?: string;
    reason: string;
  }>;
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

export const branchesApi = {
  list: (params: Record<string, unknown> = {}) =>
    apiClient<Paginated<Branch>>(`/branches${toQuery(params)}`),
  create: (body: CreateBranchInput) =>
    apiClient<Branch>('/branches', { method: 'POST', body }),
  update: (id: string, body: UpdateBranchInput) =>
    apiClient<Branch>(`/branches/${id}`, { method: 'PATCH', body }),
  remove: (id: string) =>
    apiClient<Branch | { id: string; deleted: boolean }>(`/branches/${id}`, {
      method: 'DELETE',
    }),
};

export const uploadsApi = {
  uploadProductImage: (file: File) => {
    const body = new FormData();
    body.append('file', file);
    return apiClient<{ key: string; url: string }>('/uploads/product-image', {
      method: 'POST',
      body,
    });
  },
};

export const customersApi = {
  list: (params: Partial<ListCustomersQuery>) =>
    apiClient<Paginated<Customer>>(`/customers${toQuery(params)}`),
  get: (id: string) => apiClient<Customer>(`/customers/${id}`),
  create: (body: CreateCustomerInput) =>
    apiClient<Customer>('/customers', { method: 'POST', body }),
  update: (id: string, body: UpdateCustomerInput) =>
    apiClient<Customer>(`/customers/${id}`, { method: 'PATCH', body }),
  remove: (id: string) =>
    apiClient<Customer>(`/customers/${id}`, { method: 'DELETE' }),
  orders: (id: string, params: Record<string, unknown> = {}) =>
    apiClient<Paginated<Order>>(`/customers/${id}/orders${toQuery(params)}`),
  notes: (id: string) => apiClient<CustomerNote[]>(`/customers/${id}/notes`),
  addNote: (id: string, body: CreateCustomerNoteInput) =>
    apiClient<CustomerNote>(`/customers/${id}/notes`, { method: 'POST', body }),
  activity: (id: string) =>
    apiClient<ActivityLog[]>(`/customers/${id}/activity`),
};

export const productsApi = {
  list: (params: Partial<ListProductsQuery>) =>
    apiClient<Paginated<Product>>(`/products${toQuery(params)}`),
  get: (id: string) => apiClient<Product & { inventories?: Inventory[] }>(`/products/${id}`),
  create: (body: CreateProductInput) =>
    apiClient<Product>('/products', { method: 'POST', body }),
  update: (id: string, body: UpdateProductInput) =>
    apiClient<Product>(`/products/${id}`, { method: 'PATCH', body }),
  remove: (id: string) =>
    apiClient<Product>(`/products/${id}`, { method: 'DELETE' }),
  orders: (id: string, params: Record<string, unknown> = {}) =>
    apiClient<Paginated<Order>>(`/products/${id}/orders${toQuery(params)}`),
  categories: () => apiClient<Category[]>('/categories'),
  createCategory: (body: CreateCategoryInput) =>
    apiClient<Category>('/categories', { method: 'POST', body }),
  updateCategory: (id: string, body: UpdateCategoryInput) =>
    apiClient<Category>(`/categories/${id}`, { method: 'PATCH', body }),
  removeCategory: (id: string) =>
    apiClient<Category>(`/categories/${id}`, { method: 'DELETE' }),
  activity: (id: string) =>
    apiClient<ActivityLog[]>(`/products/${id}/activity`),
  listInventory: () => apiClient<InventoryRow[]>('/inventory'),
  adjustInventory: (
    productId: string,
    branchId: string,
    body: AdjustInventoryInput,
  ) =>
    apiClient<Inventory>(
      `/inventory/${productId}/${branchId}/adjustments`,
      { method: 'POST', body },
    ),
  importInventory: (file: File) => {
    const body = new FormData();
    body.append('file', file);
    return apiClient<InventoryImportResult>('/inventory/import', {
      method: 'POST',
      body,
    });
  },
  movements: (productId: string, branchId: string) =>
    apiClient<InventoryMovement[]>(
      `/inventory/${productId}/${branchId}/movements`,
    ),
};

export const ordersApi = {
  list: (params: Partial<ListOrdersQuery>) =>
    apiClient<Paginated<Order>>(`/orders${toQuery(params)}`),
  get: (id: string) => apiClient<Order>(`/orders/${id}`),
  create: (body: CreateOrderInput) =>
    apiClient<Order>('/orders', { method: 'POST', body }),
  update: (id: string, body: UpdateOrderInput) =>
    apiClient<Order>(`/orders/${id}`, { method: 'PATCH', body }),
  submit: (id: string, comment?: string) =>
    apiClient<Order>(`/orders/${id}/submit`, {
      method: 'POST',
      body: { comment },
    }),
  approve: (id: string, comment?: string) =>
    apiClient<Order>(`/orders/${id}/approve`, {
      method: 'POST',
      body: { comment },
    }),
  reject: (id: string, comment?: string) =>
    apiClient<Order>(`/orders/${id}/reject`, {
      method: 'POST',
      body: { comment },
    }),
  startProcessing: (id: string, comment?: string) =>
    apiClient<Order>(`/orders/${id}/start-processing`, {
      method: 'POST',
      body: { comment },
    }),
  complete: (id: string, comment?: string) =>
    apiClient<Order>(`/orders/${id}/complete`, {
      method: 'POST',
      body: { comment },
    }),
  cancel: (id: string, comment?: string) =>
    apiClient<Order>(`/orders/${id}/cancel`, {
      method: 'POST',
      body: { comment },
    }),
  history: (id: string) => apiClient(`/orders/${id}/history`),
};

/** Date-range filters serialized as ISO strings on the wire. */
export type DashboardRangeParams = {
  from?: string;
  to?: string;
  branchId?: string;
};

export type DashboardRevenueParams = DashboardRangeParams & {
  granularity?: 'day' | 'month';
  compare?: 'none' | 'previous_period' | 'previous_year';
};

export const dashboardApi = {
  summary: (params: DashboardRangeParams = {}) =>
    apiClient<DashboardSummary>(`/dashboard/summary${toQuery(params)}`),
  revenue: (params: DashboardRevenueParams = {}) =>
    apiClient<DashboardRevenue>(`/dashboard/revenue${toQuery(params)}`),
  orders: (params: DashboardRangeParams = {}) =>
    apiClient<DashboardOrders>(`/dashboard/orders${toQuery(params)}`),
  inventory: (params: { branchId?: string } = {}) =>
    apiClient<DashboardInventory>(`/dashboard/inventory${toQuery(params)}`),
};

export type ListApprovalRequestsParams = {
  page?: number;
  pageSize?: number;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  entityType?: 'ORDER';
  sortBy?: 'createdAt' | 'status' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
};

export const approvalsApi = {
  listWorkflows: () => apiClient<ApprovalWorkflow[]>('/approvals/workflows'),
  getWorkflow: (id: string) =>
    apiClient<ApprovalWorkflow>(`/approvals/workflows/${id}`),
  createWorkflow: (body: CreateApprovalWorkflowInput) =>
    apiClient<ApprovalWorkflow>('/approvals/workflows', {
      method: 'POST',
      body,
    }),
  updateWorkflow: (id: string, body: UpdateApprovalWorkflowInput) =>
    apiClient<ApprovalWorkflow>(`/approvals/workflows/${id}`, {
      method: 'PATCH',
      body,
    }),
  deleteWorkflow: (id: string) =>
    apiClient<ApprovalWorkflow>(`/approvals/workflows/${id}`, {
      method: 'DELETE',
    }),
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

export type ListNotificationsParams = {
  page?: number;
  pageSize?: number;
  unreadOnly?: boolean;
  sortOrder?: 'asc' | 'desc';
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

export type ListAuditLogsParams = {
  page?: number;
  pageSize?: number;
  entityType?: string;
  entityId?: string;
  userId?: string;
  action?: string;
  from?: string;
  to?: string;
  sortOrder?: 'asc' | 'desc';
};

export const auditLogsApi = {
  list: (params: ListAuditLogsParams = {}) =>
    apiClient<Paginated<AuditLog>>(`/audit-logs${toQuery(params)}`),
};

export const aiApi = {
  listConversations: () => apiClient<AiConversation[]>('/ai/conversations'),
  createConversation: (body: CreateAiConversationInput = {}) =>
    apiClient<AiConversation>('/ai/conversations', { method: 'POST', body }),
  listMessages: (conversationId: string) =>
    apiClient<AiMessage[]>(`/ai/conversations/${conversationId}/messages`),
  sendMessage: (conversationId: string, content: string) =>
    apiClient<AiInsightResponse>(
      `/ai/conversations/${conversationId}/messages`,
      { method: 'POST', body: { content } },
    ),
};
