import { z } from 'zod';
import { OrderStatusSchema } from './enums';
import {
  DecimalStringSchema,
  NonNegativeIntSchema,
  PaginationQuerySchema,
  PositiveIntSchema,
} from './pagination';

export const OrderItemInputSchema = z.object({
  productId: z.string().uuid(),
  quantity: PositiveIntSchema,
  unitPrice: DecimalStringSchema.optional(),
});
export type OrderItemInput = z.infer<typeof OrderItemInputSchema>;

export const CreateOrderSchema = z.object({
  customerId: z.string().uuid(),
  branchId: z.string().uuid(),
  discountAmount: DecimalStringSchema.default('0'),
  taxRate: DecimalStringSchema.default('0'),
  notes: z.string().max(2000).optional().nullable(),
  items: z.array(OrderItemInputSchema).min(1),
});
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

export const UpdateOrderSchema = z.object({
  customerId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  discountAmount: DecimalStringSchema.optional(),
  taxRate: DecimalStringSchema.optional(),
  notes: z.string().max(2000).optional().nullable(),
  items: z.array(OrderItemInputSchema).min(1).optional(),
});
export type UpdateOrderInput = z.infer<typeof UpdateOrderSchema>;

export const ListOrdersQuerySchema = PaginationQuerySchema.extend({
  status: OrderStatusSchema.optional(),
  branchId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  sortBy: z
    .enum(['orderNumber', 'total', 'status', 'createdAt'])
    .default('createdAt'),
});
export type ListOrdersQuery = z.infer<typeof ListOrdersQuerySchema>;

export const OrderTransitionSchema = z.object({
  comment: z.string().max(1000).optional(),
});
export type OrderTransitionInput = z.infer<typeof OrderTransitionSchema>;

export const OrderItemSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  orderId: z.string().uuid(),
  productId: z.string().uuid(),
  skuSnapshot: z.string(),
  nameSnapshot: z.string(),
  quantity: NonNegativeIntSchema,
  unitPrice: DecimalStringSchema,
  lineSubtotal: DecimalStringSchema,
});
export type OrderItem = z.infer<typeof OrderItemSchema>;

export const OrderSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  branchId: z.string().uuid(),
  customerId: z.string().uuid(),
  orderNumber: z.string(),
  status: OrderStatusSchema,
  subtotal: DecimalStringSchema,
  discountAmount: DecimalStringSchema,
  taxRate: DecimalStringSchema,
  taxAmount: DecimalStringSchema,
  total: DecimalStringSchema,
  currency: z.string(),
  notes: z.string().nullable(),
  createdById: z.string().uuid(),
  approvedById: z.string().uuid().nullable(),
  approvedAt: z.coerce.date().nullable(),
  rejectedById: z.string().uuid().nullable(),
  rejectedAt: z.coerce.date().nullable(),
  cancelledAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  customer: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      customerCode: z.string(),
    })
    .optional(),
  branch: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      code: z.string(),
    })
    .optional(),
  items: z.array(OrderItemSchema).optional(),
});
export type Order = z.infer<typeof OrderSchema>;

export const OrderStatusHistorySchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  orderId: z.string().uuid(),
  fromStatus: OrderStatusSchema.nullable(),
  toStatus: OrderStatusSchema,
  changedById: z.string().uuid(),
  comment: z.string().nullable(),
  createdAt: z.coerce.date(),
  changedBy: z
    .object({
      id: z.string().uuid(),
      firstName: z.string(),
      lastName: z.string(),
    })
    .optional(),
});
export type OrderStatusHistory = z.infer<typeof OrderStatusHistorySchema>;
