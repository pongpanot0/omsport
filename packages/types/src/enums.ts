import { z } from 'zod';

export const RoleSchema = z.enum(['OWNER', 'ADMIN', 'MANAGER', 'STAFF']);
export type Role = z.infer<typeof RoleSchema>;

export const UserStatusSchema = z.enum(['ACTIVE', 'INVITED', 'DISABLED']);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const OrderStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PROCESSING',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const InventoryMovementTypeSchema = z.enum([
  'IN',
  'OUT',
  'ADJUSTMENT',
  'RESERVE',
  'RELEASE',
  'FULFILL',
]);
export type InventoryMovementType = z.infer<typeof InventoryMovementTypeSchema>;

export const PlanSchema = z.enum(['FREE', 'STARTER', 'PRO', 'ENTERPRISE']);
export type Plan = z.infer<typeof PlanSchema>;

export const CustomerTypeSchema = z.enum(['INDIVIDUAL', 'COMPANY']);
export type CustomerType = z.infer<typeof CustomerTypeSchema>;

export const CustomerStatusSchema = z.enum(['ACTIVE', 'INACTIVE', 'BLOCKED']);
export type CustomerStatus = z.infer<typeof CustomerStatusSchema>;

export const ProductStatusSchema = z.enum(['ACTIVE', 'DRAFT', 'ARCHIVED']);
export type ProductStatus = z.infer<typeof ProductStatusSchema>;

export const ApprovalEntityTypeSchema = z.enum(['ORDER']);
export type ApprovalEntityType = z.infer<typeof ApprovalEntityTypeSchema>;

export const ApprovalRequestStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
]);
export type ApprovalRequestStatus = z.infer<typeof ApprovalRequestStatusSchema>;

export const ApprovalDecisionTypeSchema = z.enum(['APPROVED', 'REJECTED']);
export type ApprovalDecisionType = z.infer<typeof ApprovalDecisionTypeSchema>;

export const AiMessageRoleSchema = z.enum(['USER', 'ASSISTANT', 'SYSTEM']);
export type AiMessageRole = z.infer<typeof AiMessageRoleSchema>;
