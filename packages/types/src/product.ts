import { z } from 'zod';
import { ProductStatusSchema } from './enums';
import { DecimalStringSchema, NonNegativeIntSchema, PaginationQuerySchema } from './pagination';

export const CategorySchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  parentId: z.string().uuid().nullable(),
  deletedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Category = z.infer<typeof CategorySchema>;

export const CreateCategorySchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
});
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const UpdateCategorySchema = CreateCategorySchema.partial();
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;

export const ProductSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  categoryId: z.string().uuid().nullable(),
  sku: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  unit: z.string(),
  costPrice: DecimalStringSchema,
  sellPrice: DecimalStringSchema,
  imageUrl: z.string().url().nullable(),
  status: ProductStatusSchema,
  deletedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  category: CategorySchema.pick({ id: true, name: true }).nullable().optional(),
  totalStock: z.number().int().optional(),
});
export type Product = z.infer<typeof ProductSchema>;

export const CreateProductSchema = z.object({
  sku: z.string().min(1).max(60),
  name: z.string().min(1).max(200),
  description: z.string().max(5000).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  unit: z.string().min(1).max(30).default('unit'),
  costPrice: DecimalStringSchema.default('0'),
  sellPrice: DecimalStringSchema.default('0'),
  imageUrl: z.string().url().optional().nullable(),
  status: ProductStatusSchema.default('ACTIVE'),
});
export type CreateProductInput = z.infer<typeof CreateProductSchema>;

export const UpdateProductSchema = CreateProductSchema.partial();
export type UpdateProductInput = z.infer<typeof UpdateProductSchema>;

export const ListProductsQuerySchema = PaginationQuerySchema.extend({
  status: ProductStatusSchema.optional(),
  categoryId: z.string().uuid().optional(),
  sortBy: z
    .enum(['sku', 'name', 'sellPrice', 'status', 'createdAt'])
    .default('createdAt'),
});
export type ListProductsQuery = z.infer<typeof ListProductsQuerySchema>;

export const InventorySchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  productId: z.string().uuid(),
  branchId: z.string().uuid(),
  quantityOnHand: z.number().int(),
  reservedQuantity: z.number().int(),
  availableQuantity: z.number().int(),
  reorderLevel: z.number().int(),
  updatedAt: z.coerce.date(),
  branch: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      code: z.string(),
    })
    .optional(),
});
export type Inventory = z.infer<typeof InventorySchema>;

export const AdjustInventorySchema = z.object({
  quantityDelta: z.number().int(),
  reason: z.string().min(1).max(255),
  reorderLevel: NonNegativeIntSchema.optional(),
});
export type AdjustInventoryInput = z.infer<typeof AdjustInventorySchema>;

export const InventoryMovementSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  productId: z.string().uuid(),
  branchId: z.string().uuid(),
  orderId: z.string().uuid().nullable(),
  type: z.string(),
  quantity: z.number().int(),
  quantityBefore: z.number().int(),
  quantityAfter: z.number().int(),
  reservedBefore: z.number().int(),
  reservedAfter: z.number().int(),
  reason: z.string().nullable(),
  reference: z.string().nullable(),
  createdById: z.string().uuid(),
  createdAt: z.coerce.date(),
});
export type InventoryMovement = z.infer<typeof InventoryMovementSchema>;
