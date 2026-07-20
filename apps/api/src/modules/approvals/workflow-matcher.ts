import {
  ApprovalStepConditionsSchema,
  type ApprovalStepConditions,
  type Role,
} from '@repo/types';

export const ROLE_RANK: Record<Role, number> = {
  STAFF: 1,
  MANAGER: 2,
  ADMIN: 3,
  OWNER: 4,
};

/** Higher roles can satisfy lower required roles (OWNER > ADMIN > MANAGER > STAFF). */
export function roleSatisfies(actor: Role, required: Role): boolean {
  return ROLE_RANK[actor] >= ROLE_RANK[required];
}

/** All roles whose rank is >= the required role's rank. */
export function rolesSatisfying(required: Role): Role[] {
  return (Object.keys(ROLE_RANK) as Role[]).filter((role) =>
    roleSatisfies(role, required),
  );
}

/** Parse step conditions stored as JSON; invalid or missing payloads mean "no conditions". */
export function parseStepConditions(
  value: unknown,
): ApprovalStepConditions | null {
  if (value === null || value === undefined) return null;
  const parsed = ApprovalStepConditionsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export interface OrderConditionContext {
  /** Order total as a decimal string. */
  total: string;
  branchId: string;
}

export function stepConditionsMatch(
  conditions: ApprovalStepConditions | null | undefined,
  ctx: OrderConditionContext,
): boolean {
  if (!conditions) return true;
  const total = Number(ctx.total);
  if (conditions.minAmount !== undefined && total < Number(conditions.minAmount)) {
    return false;
  }
  if (conditions.maxAmount !== undefined && total > Number(conditions.maxAmount)) {
    return false;
  }
  if (
    conditions.branchIds &&
    conditions.branchIds.length > 0 &&
    !conditions.branchIds.includes(ctx.branchId)
  ) {
    return false;
  }
  return true;
}

export interface MatchableStep {
  sequence: number;
  conditions?: unknown;
}

/**
 * First step (by sequence) whose conditions match the order.
 * Falls back to the first step when no conditions match, so a request is always startable.
 */
export function findStartingStep<T extends MatchableStep>(
  steps: T[],
  ctx: OrderConditionContext,
): T | null {
  const sorted = [...steps].sort((a, b) => a.sequence - b.sequence);
  if (sorted.length === 0) return null;
  const matched = sorted.find((step) =>
    stepConditionsMatch(parseStepConditions(step.conditions), ctx),
  );
  return matched ?? sorted[0] ?? null;
}

/**
 * Next step after `currentSequence` whose conditions match the order,
 * skipping non-applicable steps. Null means the workflow is complete.
 */
export function findNextStep<T extends MatchableStep>(
  steps: T[],
  currentSequence: number,
  ctx: OrderConditionContext,
): T | null {
  const sorted = [...steps].sort((a, b) => a.sequence - b.sequence);
  return (
    sorted.find(
      (step) =>
        step.sequence > currentSequence &&
        stepConditionsMatch(parseStepConditions(step.conditions), ctx),
    ) ?? null
  );
}

/** Sequences must be unique, contiguous, and start at 1. */
export function validateStepSequences(
  steps: Array<{ sequence: number }>,
): boolean {
  if (steps.length === 0) return false;
  const sorted = steps.map((s) => s.sequence).sort((a, b) => a - b);
  return sorted.every((value, index) => value === index + 1);
}
