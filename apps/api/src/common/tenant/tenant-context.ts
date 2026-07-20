import { AsyncLocalStorage } from 'node:async_hooks';
import type { Role } from '@repo/types';

export interface TenantStore {
  userId: string;
  organizationId: string;
  role: Role;
  email: string;
}

export const tenantStorage = new AsyncLocalStorage<TenantStore>();

export function getTenantContext(): TenantStore | undefined {
  return tenantStorage.getStore();
}

export function requireTenantContext(): TenantStore {
  const ctx = tenantStorage.getStore();
  if (!ctx) {
    throw new Error('Tenant context is not available');
  }
  return ctx;
}
