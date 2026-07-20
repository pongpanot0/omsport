import { z } from 'zod';
import { PaginationQuerySchema } from './pagination';

export const AuditLogSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().uuid().nullable(),
  beforeData: z.unknown().nullable(),
  afterData: z.unknown().nullable(),
  ipAddress: z.string().nullable(),
  correlationId: z.string().nullable().optional(),
  requestId: z.string().nullable().optional(),
  createdAt: z.coerce.date(),
  user: z
    .object({
      id: z.string().uuid(),
      firstName: z.string(),
      lastName: z.string(),
      email: z.string().optional(),
    })
    .nullable()
    .optional(),
});
export type AuditLog = z.infer<typeof AuditLogSchema>;

export const ListAuditLogsQuerySchema = PaginationQuerySchema.extend({
  entityType: z.string().optional(),
  entityId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  action: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  sortBy: z.enum(['createdAt']).default('createdAt'),
});
export type ListAuditLogsQuery = z.infer<typeof ListAuditLogsQuerySchema>;
