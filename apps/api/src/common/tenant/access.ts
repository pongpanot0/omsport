import type { Role } from '@repo/types';
import type { TenantStore } from '../tenant/tenant-context';

const ORG_WIDE_ROLES: Role[] = ['OWNER', 'ADMIN'];

export function isOrgWideRole(role: Role): boolean {
  return ORG_WIDE_ROLES.includes(role);
}

export function canApproveOrders(role: Role): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER';
}

export function canAdjustInventory(role: Role): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER';
}

export function canManageCatalog(role: Role): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER';
}

/**
 * Returns branch IDs the actor may access.
 * OWNER/ADMIN: null means all branches.
 * MANAGER/STAFF: explicit list (may be empty).
 */
export async function resolveAccessibleBranchIds(
  tx: {
    userBranch: {
      findMany: (args: {
        where: { userId: string };
        select: { branchId: true };
      }) => Promise<{ branchId: string }[]>;
    };
  },
  tenant: TenantStore,
): Promise<string[] | null> {
  if (isOrgWideRole(tenant.role)) {
    return null;
  }
  const rows = await tx.userBranch.findMany({
    where: { userId: tenant.userId },
    select: { branchId: true },
  });
  return rows.map((r) => r.branchId);
}

export function assertBranchAccess(
  accessibleBranchIds: string[] | null,
  branchId: string,
): boolean {
  if (accessibleBranchIds === null) return true;
  return accessibleBranchIds.includes(branchId);
}
