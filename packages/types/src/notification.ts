import { z } from 'zod';
import { PaginationQuerySchema } from './pagination';

export const NotificationSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  userId: z.string().uuid(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  entityType: z.string().nullable(),
  entityId: z.string().uuid().nullable(),
  isRead: z.boolean(),
  readAt: z.coerce.date().nullable(),
  metadata: z.record(z.unknown()).nullable().optional(),
  createdAt: z.coerce.date(),
});
export type Notification = z.infer<typeof NotificationSchema>;

export const ListNotificationsQuerySchema = PaginationQuerySchema.extend({
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      if (typeof v === 'boolean') return v;
      return v === 'true';
    }),
  sortBy: z.enum(['createdAt']).default('createdAt'),
});
export type ListNotificationsQuery = z.infer<
  typeof ListNotificationsQuerySchema
>;

export const UnreadCountSchema = z.object({
  count: z.number().int().nonnegative(),
});
export type UnreadCount = z.infer<typeof UnreadCountSchema>;

export const SocketEventEnvelopeSchema = z.object({
  eventType: z.string(),
  eventVersion: z.number().int().default(1),
  organizationId: z.string().uuid(),
  occurredAt: z.string(),
  payload: z.record(z.unknown()),
});
export type SocketEventEnvelope = z.infer<typeof SocketEventEnvelopeSchema>;
