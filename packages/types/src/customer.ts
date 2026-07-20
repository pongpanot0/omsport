import { z } from 'zod';
import { CustomerStatusSchema, CustomerTypeSchema } from './enums';
import { PaginationQuerySchema } from './pagination';

export const CustomerSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  branchId: z.string().uuid().nullable(),
  customerCode: z.string(),
  name: z.string(),
  companyName: z.string().nullable(),
  email: z.string().email().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  taxId: z.string().nullable(),
  customerType: CustomerTypeSchema,
  status: CustomerStatusSchema,
  deletedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Customer = z.infer<typeof CustomerSchema>;

export const CreateCustomerSchema = z.object({
  customerCode: z.string().min(1).max(40).optional(),
  name: z.string().min(1).max(150),
  companyName: z.string().max(150).optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  taxId: z.string().max(50).optional().nullable(),
  customerType: CustomerTypeSchema.default('INDIVIDUAL'),
  status: CustomerStatusSchema.default('ACTIVE'),
  branchId: z.string().uuid().optional().nullable(),
});
export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>;

export const UpdateCustomerSchema = CreateCustomerSchema.partial();
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>;

export const ListCustomersQuerySchema = PaginationQuerySchema.extend({
  status: CustomerStatusSchema.optional(),
  customerType: CustomerTypeSchema.optional(),
  branchId: z.string().uuid().optional(),
  sortBy: z
    .enum(['customerCode', 'name', 'companyName', 'email', 'status', 'createdAt'])
    .default('createdAt'),
});
export type ListCustomersQuery = z.infer<typeof ListCustomersQuerySchema>;

export const CreateCustomerNoteSchema = z.object({
  body: z.string().min(1).max(5000),
});
export type CreateCustomerNoteInput = z.infer<typeof CreateCustomerNoteSchema>;

export const CustomerNoteSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  customerId: z.string().uuid(),
  authorId: z.string().uuid(),
  body: z.string(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  author: z
    .object({
      id: z.string().uuid(),
      firstName: z.string(),
      lastName: z.string(),
    })
    .optional(),
});
export type CustomerNote = z.infer<typeof CustomerNoteSchema>;

export const ActivityLogSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().uuid().nullable(),
  summary: z.string(),
  metadata: z.unknown().nullable(),
  createdAt: z.coerce.date(),
  actor: z
    .object({
      id: z.string().uuid(),
      firstName: z.string(),
      lastName: z.string(),
    })
    .nullable()
    .optional(),
});
export type ActivityLog = z.infer<typeof ActivityLogSchema>;
