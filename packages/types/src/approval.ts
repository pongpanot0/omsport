import { z } from 'zod';
import {
  ApprovalDecisionTypeSchema,
  ApprovalEntityTypeSchema,
  ApprovalRequestStatusSchema,
  RoleSchema,
} from './enums';
import {
  DecimalStringSchema,
  PaginationQuerySchema,
  PositiveIntSchema,
} from './pagination';

export {
  ApprovalEntityTypeSchema,
  ApprovalRequestStatusSchema,
  ApprovalDecisionTypeSchema,
};
export type {
  ApprovalEntityType,
  ApprovalRequestStatus,
  ApprovalDecisionType,
} from './enums';

export const ApprovalStepConditionsSchema = z
  .object({
    minAmount: DecimalStringSchema.optional(),
    maxAmount: DecimalStringSchema.optional(),
    branchIds: z.array(z.string().uuid()).optional(),
  })
  .strict();
export type ApprovalStepConditions = z.infer<
  typeof ApprovalStepConditionsSchema
>;

export const ApprovalStepInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  sequence: PositiveIntSchema,
  requiredRole: RoleSchema,
  minimumApprovals: z.coerce.number().int().min(1).max(10).default(1),
  conditions: ApprovalStepConditionsSchema.optional().nullable(),
});
export type ApprovalStepInput = z.infer<typeof ApprovalStepInputSchema>;

export const CreateApprovalWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  entityType: ApprovalEntityTypeSchema.default('ORDER'),
  priority: z.coerce.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
  steps: z.array(ApprovalStepInputSchema).min(1),
});
export type CreateApprovalWorkflowInput = z.infer<
  typeof CreateApprovalWorkflowSchema
>;

export const UpdateApprovalWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  priority: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
  steps: z.array(ApprovalStepInputSchema).min(1).optional(),
});
export type UpdateApprovalWorkflowInput = z.infer<
  typeof UpdateApprovalWorkflowSchema
>;

export const ListApprovalsQuerySchema = PaginationQuerySchema.extend({
  status: ApprovalRequestStatusSchema.optional(),
  entityType: ApprovalEntityTypeSchema.optional(),
  sortBy: z.enum(['createdAt', 'status', 'updatedAt']).default('createdAt'),
});
export type ListApprovalsQuery = z.infer<typeof ListApprovalsQuerySchema>;

export const ApprovalDecisionInputSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});
export type ApprovalDecisionInput = z.infer<typeof ApprovalDecisionInputSchema>;

export const RejectApprovalInputSchema = z.object({
  comment: z.string().trim().min(1).max(1000),
});
export type RejectApprovalInput = z.infer<typeof RejectApprovalInputSchema>;

export const ApprovalStepSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  workflowId: z.string().uuid(),
  sequence: z.number().int(),
  name: z.string(),
  requiredRole: RoleSchema,
  minimumApprovals: z.number().int(),
  conditions: ApprovalStepConditionsSchema.nullable().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type ApprovalStep = z.infer<typeof ApprovalStepSchema>;

export const ApprovalWorkflowSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  name: z.string(),
  entityType: ApprovalEntityTypeSchema,
  priority: z.number().int(),
  isActive: z.boolean(),
  version: z.number().int(),
  steps: z.array(ApprovalStepSchema).optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type ApprovalWorkflow = z.infer<typeof ApprovalWorkflowSchema>;

export const ApprovalDecisionSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  requestId: z.string().uuid(),
  stepId: z.string().uuid(),
  decidedById: z.string().uuid(),
  decision: ApprovalDecisionTypeSchema,
  comment: z.string().nullable(),
  createdAt: z.coerce.date(),
  decidedBy: z
    .object({
      id: z.string().uuid(),
      firstName: z.string(),
      lastName: z.string(),
    })
    .optional(),
});
export type ApprovalDecision = z.infer<typeof ApprovalDecisionSchema>;

export const ApprovalRequestSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  workflowId: z.string().uuid(),
  workflowVersion: z.number().int(),
  entityType: ApprovalEntityTypeSchema,
  entityId: z.string().uuid(),
  status: ApprovalRequestStatusSchema,
  currentStepId: z.string().uuid().nullable(),
  currentSequence: z.number().int(),
  requestedById: z.string().uuid(),
  finalizedById: z.string().uuid().nullable(),
  finalizedAt: z.coerce.date().nullable(),
  comment: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  workflow: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      entityType: ApprovalEntityTypeSchema,
    })
    .optional(),
  requestedBy: z
    .object({
      id: z.string().uuid(),
      firstName: z.string(),
      lastName: z.string(),
    })
    .optional(),
  entity: z
    .object({
      orderNumber: z.string().optional(),
      total: DecimalStringSchema.optional(),
      currency: z.string().optional(),
      customerName: z.string().optional(),
      branchName: z.string().optional(),
    })
    .optional(),
  decisions: z.array(ApprovalDecisionSchema).optional(),
  steps: z.array(ApprovalStepSchema).optional(),
});
export type ApprovalRequest = z.infer<typeof ApprovalRequestSchema>;
