import { z } from 'zod';
import { AiMessageRoleSchema } from './enums';

export { AiMessageRoleSchema };
export type { AiMessageRole } from './enums';

export const CreateAiConversationSchema = z.object({
  title: z.string().trim().max(200).optional(),
});
export type CreateAiConversationInput = z.infer<
  typeof CreateAiConversationSchema
>;

export const CreateAiMessageSchema = z.object({
  content: z.string().trim().min(1).max(4000),
});
export type CreateAiMessageInput = z.infer<typeof CreateAiMessageSchema>;

export const AiProvenanceSchema = z.object({
  source: z.string(),
  period: z
    .object({
      from: z.string(),
      to: z.string(),
    })
    .optional(),
  tools: z.array(z.string()).optional(),
  mode: z.enum(['deterministic', 'llm']).default('deterministic'),
});
export type AiProvenance = z.infer<typeof AiProvenanceSchema>;

export const AiMessageSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  conversationId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  role: AiMessageRoleSchema,
  content: z.string(),
  intent: z.string().nullable().optional(),
  context: z.unknown().nullable().optional(),
  provenance: AiProvenanceSchema.nullable().optional(),
  provider: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  createdAt: z.coerce.date(),
});
export type AiMessage = z.infer<typeof AiMessageSchema>;

export const AiConversationSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  userId: z.string().uuid(),
  title: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  messages: z.array(AiMessageSchema).optional(),
});
export type AiConversation = z.infer<typeof AiConversationSchema>;

export const AiInsightResponseSchema = z.object({
  conversation: AiConversationSchema,
  userMessage: AiMessageSchema,
  assistantMessage: AiMessageSchema,
});
export type AiInsightResponse = z.infer<typeof AiInsightResponseSchema>;
