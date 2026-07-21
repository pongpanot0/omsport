import type { Role } from '@repo/types';

export type PrimaryTab =
  | 'Home'
  | 'Inventory'
  | 'Orders'
  | 'Approvals'
  | 'More';

export type MoreDestination =
  | 'Products'
  | 'Customers'
  | 'Branches'
  | 'Notifications'
  | 'Categories';

export type AppScreen =
  | { name: 'tab'; tab: PrimaryTab }
  | { name: 'orderDetail'; orderId: string }
  | { name: 'productDetail'; productId: string }
  | { name: 'customerDetail'; customerId: string }
  | { name: 'approvalDetail'; requestId: string }
  | { name: 'moreItem'; item: MoreDestination };

const APPROVER_ROLES: Role[] = ['OWNER', 'ADMIN', 'MANAGER'];

export function canApprove(role: Role) {
  return APPROVER_ROLES.includes(role);
}

export function canAdjustStock(role: Role) {
  return APPROVER_ROLES.includes(role);
}

export function primaryTabsForRole(role: Role): PrimaryTab[] {
  if (canApprove(role)) {
    return ['Home', 'Inventory', 'Orders', 'Approvals', 'More'];
  }
  return ['Home', 'Inventory', 'Orders', 'More'];
}

export const moreItems: Array<{
  item: MoreDestination;
  title: string;
  description: string;
}> = [
  {
    item: 'Products',
    title: 'Products',
    description: 'Catalog, SKUs, and pricing',
  },
  {
    item: 'Customers',
    title: 'Customers',
    description: 'Customer directory',
  },
  {
    item: 'Branches',
    title: 'Branches',
    description: 'Branch locations',
  },
  {
    item: 'Notifications',
    title: 'Notifications',
    description: 'Alerts and updates',
  },
  {
    item: 'Categories',
    title: 'Categories',
    description: 'Product categories',
  },
];

/** Surfaces intentionally kept web-only for now. */
export const webOnlyFeatures = [
  'AI Assistant',
  'Full Audit log explorer',
  'Approval workflow settings builder',
  'Complex product create with MinIO upload',
  'Inventory CSV import',
] as const;
