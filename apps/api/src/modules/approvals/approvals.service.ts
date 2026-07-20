import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ApprovalDecisionInputSchema,
  CreateApprovalWorkflowSchema,
  ListApprovalsQuerySchema,
  RejectApprovalInputSchema,
  UpdateApprovalWorkflowSchema,
  buildPaginationMeta,
  type ApprovalDecisionInput,
  type CreateApprovalWorkflowInput,
  type ListApprovalsQuery,
  type RejectApprovalInput,
  type Role,
  type UpdateApprovalWorkflowInput,
} from '@repo/types';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { AuditLogService } from '../../common/audit/audit-log.service';
import {
  assertBranchAccess,
  resolveAccessibleBranchIds,
} from '../../common/tenant/access';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import { toDecimalString } from '../../common/utils/money';
import { PrismaService, type TenantTx } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OutboxService } from '../outbox/outbox.service';
import { OrdersService } from '../orders/orders.service';
import {
  findNextStep,
  findStartingStep,
  parseStepConditions,
  roleSatisfies,
  rolesSatisfying,
  validateStepSequences,
  type OrderConditionContext,
} from './workflow-matcher';

const DEFAULT_WORKFLOW_NAME = 'Default Order Approval';
const ORG_WIDE_ROLES: Role[] = ['OWNER', 'ADMIN'];

type OrderForApproval = {
  id: string;
  orderNumber: string;
  branchId: string;
  total: Prisma.Decimal | string;
  currency: string;
};

type StepRow = {
  id: string;
  organizationId: string;
  workflowId: string;
  sequence: number;
  name: string;
  requiredRole: Role;
  minimumApprovals: number;
  conditions: unknown;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly audit: AuditLogService,
    private readonly outbox: OutboxService,
    private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => OrdersService))
    private readonly orders: OrdersService,
  ) {}

  // ---------------------------------------------------------------------------
  // Workflow CRUD (OWNER/ADMIN enforced at controller level)
  // ---------------------------------------------------------------------------

  async listWorkflows() {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const rows = await tx.approvalWorkflow.findMany({
        where: { organizationId: tenant.organizationId },
        include: { steps: { orderBy: { sequence: 'asc' } } },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      });
      return rows.map((w) => this.serializeWorkflow(w));
    });
  }

  async createWorkflow(raw: unknown) {
    const input = CreateApprovalWorkflowSchema.parse(
      raw,
    ) as CreateApprovalWorkflowInput;
    this.assertValidSteps(input.steps);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const workflow = await tx.approvalWorkflow.create({
        data: {
          organizationId: tenant.organizationId,
          name: input.name,
          entityType: input.entityType,
          priority: input.priority,
          isActive: input.isActive,
          version: 1,
          steps: {
            create: input.steps.map((step) => ({
              organizationId: tenant.organizationId,
              sequence: step.sequence,
              name: step.name,
              requiredRole: step.requiredRole,
              minimumApprovals: step.minimumApprovals,
              conditions:
                step.conditions === null || step.conditions === undefined
                  ? Prisma.JsonNull
                  : (step.conditions as Prisma.InputJsonValue),
            })),
          },
        },
        include: { steps: { orderBy: { sequence: 'asc' } } },
      });

      await this.audit.record(tx, {
        action: 'approval_workflow.created',
        entityType: 'approval_workflow',
        entityId: workflow.id,
        afterData: this.serializeWorkflow(workflow),
      });
      await this.activity.record(tx, {
        action: 'approval_workflow.created',
        entityType: 'approval_workflow',
        entityId: workflow.id,
        summary: `Created approval workflow ${workflow.name}`,
      });

      return this.serializeWorkflow(workflow);
    });
  }

  async getWorkflow(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const workflow = await tx.approvalWorkflow.findFirst({
        where: { id, organizationId: tenant.organizationId },
        include: { steps: { orderBy: { sequence: 'asc' } } },
      });
      if (!workflow) throw new NotFoundException('Workflow not found');
      return this.serializeWorkflow(workflow);
    });
  }

  async updateWorkflow(id: string, raw: unknown) {
    const input = UpdateApprovalWorkflowSchema.parse(
      raw,
    ) as UpdateApprovalWorkflowInput;
    if (input.steps) this.assertValidSteps(input.steps);
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.approvalWorkflow.findFirst({
        where: { id, organizationId: tenant.organizationId },
        include: { steps: { orderBy: { sequence: 'asc' } } },
      });
      if (!existing) throw new NotFoundException('Workflow not found');

      if (input.steps) {
        // Steps cannot be replaced while requests are in flight (their
        // currentStepId would dangle) or after decisions reference them
        // (FK restrict). Create a new workflow instead.
        const pendingCount = await tx.approvalRequest.count({
          where: { workflowId: id, status: 'PENDING' },
        });
        if (pendingCount > 0) {
          throw new ConflictException(
            'Cannot replace steps while approval requests are pending for this workflow',
          );
        }
        const decidedCount = await tx.approvalDecision.count({
          where: { step: { workflowId: id } },
        });
        if (decidedCount > 0) {
          throw new ConflictException(
            'Cannot replace steps of a workflow with recorded decisions; create a new workflow instead',
          );
        }
        await tx.approvalStep.deleteMany({ where: { workflowId: id } });
      }

      const workflow = await tx.approvalWorkflow.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.priority !== undefined
            ? { priority: input.priority }
            : {}),
          ...(input.isActive !== undefined
            ? { isActive: input.isActive }
            : {}),
          ...(input.steps
            ? {
                version: existing.version + 1,
                steps: {
                  create: input.steps.map((step) => ({
                    organizationId: tenant.organizationId,
                    sequence: step.sequence,
                    name: step.name,
                    requiredRole: step.requiredRole,
                    minimumApprovals: step.minimumApprovals,
                    conditions:
                      step.conditions === null || step.conditions === undefined
                        ? Prisma.JsonNull
                        : (step.conditions as Prisma.InputJsonValue),
                  })),
                },
              }
            : {}),
        },
        include: { steps: { orderBy: { sequence: 'asc' } } },
      });

      await this.audit.record(tx, {
        action: 'approval_workflow.updated',
        entityType: 'approval_workflow',
        entityId: id,
        beforeData: this.serializeWorkflow(existing),
        afterData: this.serializeWorkflow(workflow),
      });
      await this.activity.record(tx, {
        action: 'approval_workflow.updated',
        entityType: 'approval_workflow',
        entityId: id,
        summary: `Updated approval workflow ${workflow.name}`,
      });

      return this.serializeWorkflow(workflow);
    });
  }

  /** Soft-deactivate: pending requests keep their workflow snapshot. */
  async deleteWorkflow(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const existing = await tx.approvalWorkflow.findFirst({
        where: { id, organizationId: tenant.organizationId },
      });
      if (!existing) throw new NotFoundException('Workflow not found');

      const workflow = await tx.approvalWorkflow.update({
        where: { id },
        data: { isActive: false },
        include: { steps: { orderBy: { sequence: 'asc' } } },
      });

      await this.audit.record(tx, {
        action: 'approval_workflow.deactivated',
        entityType: 'approval_workflow',
        entityId: id,
        beforeData: { isActive: existing.isActive },
        afterData: { isActive: false },
      });
      await this.activity.record(tx, {
        action: 'approval_workflow.deactivated',
        entityType: 'approval_workflow',
        entityId: id,
        summary: `Deactivated approval workflow ${workflow.name}`,
      });

      return this.serializeWorkflow(workflow);
    });
  }

  // ---------------------------------------------------------------------------
  // Requests
  // ---------------------------------------------------------------------------

  async listRequests(rawQuery: unknown) {
    const query = ListApprovalsQuerySchema.parse(rawQuery) as ListApprovalsQuery;
    const tenant = requireTenantContext();
    const status = query.status ?? 'PENDING';

    return this.prisma.forCurrentTenant(async (tx) => {
      const accessible = await resolveAccessibleBranchIds(tx, tenant);

      const where: Prisma.ApprovalRequestWhereInput = {
        organizationId: tenant.organizationId,
        status,
        ...(query.entityType ? { entityType: query.entityType } : {}),
      };

      // Branch scope: MANAGER/STAFF only see requests for orders in accessible branches.
      if (accessible !== null) {
        const orders = await tx.order.findMany({
          where: {
            organizationId: tenant.organizationId,
            branchId: { in: accessible },
          },
          select: { id: true },
        });
        where.entityId = { in: orders.map((o) => o.id) };
      }

      // Queue view: only requests the actor can act on, and never their own.
      if (status === 'PENDING') {
        const satisfiable = (
          ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'] as Role[]
        ).filter((required) => roleSatisfies(tenant.role, required));
        const steps = await tx.approvalStep.findMany({
          where: {
            organizationId: tenant.organizationId,
            requiredRole: { in: satisfiable },
          },
          select: { id: true },
        });
        where.currentStepId = { in: steps.map((s) => s.id) };
        where.requestedById = { not: tenant.userId };
      }

      const [total, rows] = await Promise.all([
        tx.approvalRequest.count({ where }),
        tx.approvalRequest.findMany({
          where,
          include: {
            workflow: {
              select: { id: true, name: true, entityType: true },
            },
            requestedBy: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
          orderBy: { [query.sortBy]: query.sortOrder },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);

      const entitySummaries = await this.loadOrderSummaries(
        tx,
        rows.filter((r) => r.entityType === 'ORDER').map((r) => r.entityId),
      );

      return {
        data: rows.map((row) =>
          this.serializeRequest(row, {
            entity: entitySummaries.get(row.entityId),
          }),
        ),
        meta: buildPaginationMeta(total, query.page, query.pageSize),
      };
    });
  }

  async getRequest(id: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      const request = await tx.approvalRequest.findFirst({
        where: { id, organizationId: tenant.organizationId },
        include: {
          workflow: {
            select: { id: true, name: true, entityType: true },
          },
          requestedBy: {
            select: { id: true, firstName: true, lastName: true },
          },
          decisions: {
            include: {
              decidedBy: {
                select: { id: true, firstName: true, lastName: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      if (!request) throw new NotFoundException('Approval request not found');

      const order = await this.requireAccessibleOrder(tx, request.entityId);
      const steps = await tx.approvalStep.findMany({
        where: { workflowId: request.workflowId },
        orderBy: { sequence: 'asc' },
      });

      return this.serializeRequest(request, {
        entity: this.buildOrderSummary(order),
        steps: steps as StepRow[],
        decisions: request.decisions,
      });
    });
  }

  async approve(requestId: string, raw: unknown) {
    const input = ApprovalDecisionInputSchema.parse(
      raw ?? {},
    ) as ApprovalDecisionInput;
    return this.decide(requestId, 'APPROVED', input.comment ?? null);
  }

  async reject(requestId: string, raw: unknown) {
    const input = RejectApprovalInputSchema.parse(raw) as RejectApprovalInput;
    return this.decide(requestId, 'REJECTED', input.comment);
  }

  private async decide(
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    comment: string | null,
  ) {
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) => {
      // Serialize concurrent decisions on the same request.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM approval_requests
        WHERE id = ${requestId}::uuid
          AND organization_id = ${tenant.organizationId}::uuid
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException('Approval request not found');
      }

      const request = await tx.approvalRequest.findFirst({
        where: { id: requestId, organizationId: tenant.organizationId },
        include: { decisions: true },
      });
      if (!request) throw new NotFoundException('Approval request not found');

      if (request.status !== 'PENDING' || !request.currentStepId) {
        throw new ConflictException(
          `Approval request is already ${request.status.toLowerCase()}`,
        );
      }
      if (request.requestedById === tenant.userId) {
        throw new ForbiddenException('You cannot approve your own request');
      }

      const currentStep = await tx.approvalStep.findFirst({
        where: {
          id: request.currentStepId,
          organizationId: tenant.organizationId,
        },
      });
      if (!currentStep) {
        throw new ConflictException('Current approval step no longer exists');
      }
      if (!roleSatisfies(tenant.role, currentStep.requiredRole as Role)) {
        throw new ForbiddenException(
          `This step requires role ${currentStep.requiredRole} or above`,
        );
      }

      const alreadyDecided = request.decisions.some(
        (d) =>
          d.stepId === request.currentStepId &&
          d.decidedById === tenant.userId,
      );
      if (alreadyDecided) {
        throw new ConflictException('You have already decided on this step');
      }

      const order = await this.requireAccessibleOrder(tx, request.entityId);

      await tx.approvalDecision.create({
        data: {
          organizationId: tenant.organizationId,
          requestId: request.id,
          stepId: currentStep.id,
          decidedById: tenant.userId,
          decision,
          comment,
        },
      });

      if (decision === 'REJECTED') {
        const updated = await this.finalizeRequest(tx, {
          request,
          order,
          status: 'REJECTED',
          comment,
        });
        return this.serializeRequest(updated, {
          entity: this.buildOrderSummary(order),
        });
      }

      // APPROVED: check whether the current step has enough approvals.
      const approvalsOnStep = await tx.approvalDecision.count({
        where: {
          requestId: request.id,
          stepId: currentStep.id,
          decision: 'APPROVED',
        },
      });
      if (approvalsOnStep < currentStep.minimumApprovals) {
        const updated = await tx.approvalRequest.update({
          where: { id: request.id },
          data: { updatedAt: new Date() },
        });
        await this.audit.record(tx, {
          action: 'approval_request.decision_recorded',
          entityType: 'approval_request',
          entityId: request.id,
          afterData: { decision, stepId: currentStep.id, approvalsOnStep },
        });
        return this.serializeRequest(updated, {
          entity: this.buildOrderSummary(order),
        });
      }

      const steps = (await tx.approvalStep.findMany({
        where: { workflowId: request.workflowId },
        orderBy: { sequence: 'asc' },
      })) as StepRow[];
      const ctx = this.orderConditionContext(order);
      const nextStep = findNextStep(steps, currentStep.sequence, ctx);

      if (nextStep) {
        const updated = await tx.approvalRequest.update({
          where: { id: request.id },
          data: {
            currentStepId: nextStep.id,
            currentSequence: nextStep.sequence,
          },
        });

        await this.notifyReviewersForStep(tx, {
          requestId: request.id,
          step: nextStep,
          order,
          requestedById: request.requestedById,
        });
        await this.audit.record(tx, {
          action: 'approval_request.step_advanced',
          entityType: 'approval_request',
          entityId: request.id,
          afterData: {
            fromSequence: currentStep.sequence,
            toSequence: nextStep.sequence,
          },
        });
        await this.activity.record(tx, {
          action: 'approval.step_advanced',
          entityType: 'order',
          entityId: order.id,
          summary: `Approval for ${order.orderNumber} advanced to step ${nextStep.sequence} (${nextStep.name})`,
        });

        return this.serializeRequest(updated, {
          entity: this.buildOrderSummary(order),
        });
      }

      const updated = await this.finalizeRequest(tx, {
        request,
        order,
        status: 'APPROVED',
        comment,
      });
      return this.serializeRequest(updated, {
        entity: this.buildOrderSummary(order),
      });
    });
  }

  private async finalizeRequest(
    tx: TenantTx,
    input: {
      request: { id: string; requestedById: string };
      order: OrderForApproval & { organizationId: string };
      status: 'APPROVED' | 'REJECTED';
      comment: string | null;
    },
  ) {
    const tenant = requireTenantContext();
    const { request, order, status, comment } = input;

    const updated = await tx.approvalRequest.update({
      where: { id: request.id },
      data: {
        status,
        currentStepId: null,
        finalizedById: tenant.userId,
        finalizedAt: new Date(),
        comment,
      },
    });

    await this.orders.finalizeFromApproval(tx, order.id, status, comment);

    const verb = status === 'APPROVED' ? 'approved' : 'rejected';
    await this.notifications.notifyUsers(tx, {
      userIds: [request.requestedById],
      type: `approval.${verb}`,
      title: `Order ${order.orderNumber} ${verb}`,
      body: comment
        ? `Your order ${order.orderNumber} was ${verb}: ${comment}`
        : `Your order ${order.orderNumber} was ${verb}.`,
      entityType: 'order',
      entityId: order.id,
      dedupeKey: `approval:${request.id}:final`,
    });

    await this.audit.record(tx, {
      action: `approval_request.${verb}`,
      entityType: 'approval_request',
      entityId: request.id,
      afterData: { status, comment, orderId: order.id },
    });
    await this.activity.record(tx, {
      action: `approval.${verb}`,
      entityType: 'order',
      entityId: order.id,
      summary: `Order ${order.orderNumber} ${verb} via approval workflow`,
    });
    await this.outbox.enqueue(tx, {
      eventType: `approval.${verb}`,
      aggregateType: 'approval_request',
      aggregateId: request.id,
      payload: {
        requestId: request.id,
        entityType: 'ORDER',
        entityId: order.id,
        status,
        decidedById: tenant.userId,
        comment,
      },
    });

    return updated;
  }

  // ---------------------------------------------------------------------------
  // Request creation (called by OrdersService.submit inside its transaction)
  // ---------------------------------------------------------------------------

  async createRequestForOrder(tx: TenantTx, order: OrderForApproval) {
    const tenant = requireTenantContext();

    const existing = await tx.approvalRequest.findFirst({
      where: {
        organizationId: tenant.organizationId,
        entityType: 'ORDER',
        entityId: order.id,
        status: 'PENDING',
      },
    });
    if (existing) {
      throw new ConflictException(
        'An approval request is already pending for this order',
      );
    }

    const workflow = await this.resolveWorkflowForOrder(tx);
    const ctx = this.orderConditionContext(order);
    const startingStep = findStartingStep(workflow.steps as StepRow[], ctx);
    if (!startingStep) {
      throw new ConflictException('Approval workflow has no steps');
    }

    const request = await tx.approvalRequest.create({
      data: {
        organizationId: tenant.organizationId,
        workflowId: workflow.id,
        workflowVersion: workflow.version,
        entityType: 'ORDER',
        entityId: order.id,
        status: 'PENDING',
        currentStepId: startingStep.id,
        currentSequence: startingStep.sequence,
        requestedById: tenant.userId,
      },
    });

    await this.notifyReviewersForStep(tx, {
      requestId: request.id,
      step: startingStep,
      order,
      requestedById: tenant.userId,
    });

    await this.audit.record(tx, {
      action: 'approval_request.created',
      entityType: 'approval_request',
      entityId: request.id,
      afterData: {
        workflowId: workflow.id,
        orderId: order.id,
        startingSequence: startingStep.sequence,
      },
    });
    await this.activity.record(tx, {
      action: 'approval.requested',
      entityType: 'order',
      entityId: order.id,
      summary: `Approval requested for order ${order.orderNumber}`,
    });
    await this.outbox.enqueue(tx, {
      eventType: 'approval.requested',
      aggregateType: 'approval_request',
      aggregateId: request.id,
      payload: {
        requestId: request.id,
        entityType: 'ORDER',
        entityId: order.id,
        workflowId: workflow.id,
        requestedById: tenant.userId,
      },
    });

    return request;
  }

  /**
   * Cancel any pending request for an order (called by OrdersService.cancel
   * inside its transaction). No-op when nothing is pending.
   */
  async cancelPendingRequestForOrder(
    tx: TenantTx,
    order: { id: string; orderNumber: string },
  ) {
    const tenant = requireTenantContext();

    const pending = await tx.approvalRequest.findFirst({
      where: {
        organizationId: tenant.organizationId,
        entityType: 'ORDER',
        entityId: order.id,
        status: 'PENDING',
      },
    });
    if (!pending) return null;

    const cancelled = await tx.approvalRequest.update({
      where: { id: pending.id },
      data: {
        status: 'CANCELLED',
        currentStepId: null,
        finalizedById: tenant.userId,
        finalizedAt: new Date(),
      },
    });

    await this.audit.record(tx, {
      action: 'approval_request.cancelled',
      entityType: 'approval_request',
      entityId: pending.id,
      beforeData: { status: 'PENDING' },
      afterData: { status: 'CANCELLED', orderId: order.id },
    });
    await this.activity.record(tx, {
      action: 'approval.cancelled',
      entityType: 'order',
      entityId: order.id,
      summary: `Approval request for ${order.orderNumber} cancelled with the order`,
    });
    await this.outbox.enqueue(tx, {
      eventType: 'approval.cancelled',
      aggregateType: 'approval_request',
      aggregateId: pending.id,
      payload: {
        requestId: pending.id,
        entityType: 'ORDER',
        entityId: order.id,
        cancelledById: tenant.userId,
      },
    });

    return cancelled;
  }

  /** Highest-priority active ORDER workflow, or an idempotent default single-step MANAGER workflow. */
  private async resolveWorkflowForOrder(tx: TenantTx) {
    const tenant = requireTenantContext();

    const workflow = await tx.approvalWorkflow.findFirst({
      where: {
        organizationId: tenant.organizationId,
        entityType: 'ORDER',
        isActive: true,
        steps: { some: {} },
      },
      include: { steps: { orderBy: { sequence: 'asc' } } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
    if (workflow) return workflow;

    const fallback = await tx.approvalWorkflow.findFirst({
      where: {
        organizationId: tenant.organizationId,
        entityType: 'ORDER',
        name: DEFAULT_WORKFLOW_NAME,
      },
      include: { steps: { orderBy: { sequence: 'asc' } } },
    });
    if (fallback) {
      if (!fallback.isActive) {
        await tx.approvalWorkflow.update({
          where: { id: fallback.id },
          data: { isActive: true },
        });
      }
      if (fallback.steps.length > 0) return fallback;
    }

    return tx.approvalWorkflow.create({
      data: {
        organizationId: tenant.organizationId,
        name: DEFAULT_WORKFLOW_NAME,
        entityType: 'ORDER',
        priority: 0,
        isActive: true,
        version: 1,
        steps: {
          create: {
            organizationId: tenant.organizationId,
            sequence: 1,
            name: 'Manager approval',
            requiredRole: 'MANAGER',
            minimumApprovals: 1,
            conditions: Prisma.JsonNull,
          },
        },
      },
      include: { steps: { orderBy: { sequence: 'asc' } } },
    });
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private async notifyReviewersForStep(
    tx: TenantTx,
    input: {
      requestId: string;
      step: { id: string; requiredRole: Role | string; name: string };
      order: OrderForApproval;
      requestedById: string;
    },
  ) {
    const tenant = requireTenantContext();
    const reviewerRoles = rolesSatisfying(input.step.requiredRole as Role);
    const orgWide = reviewerRoles.filter((r) => ORG_WIDE_ROLES.includes(r));
    const branchScoped = reviewerRoles.filter(
      (r) => !ORG_WIDE_ROLES.includes(r),
    );

    const reviewers = await tx.user.findMany({
      where: {
        organizationId: tenant.organizationId,
        status: 'ACTIVE',
        id: { not: input.requestedById },
        OR: [
          ...(orgWide.length > 0 ? [{ role: { in: orgWide } }] : []),
          ...(branchScoped.length > 0
            ? [
                {
                  role: { in: branchScoped },
                  userBranches: { some: { branchId: input.order.branchId } },
                },
              ]
            : []),
        ],
      },
      select: { id: true },
    });
    if (reviewers.length === 0) return;

    await this.notifications.notifyUsers(tx, {
      userIds: reviewers.map((u) => u.id),
      type: 'approval.pending',
      title: `Approval needed: ${input.order.orderNumber}`,
      body: `Order ${input.order.orderNumber} (${toDecimalString(
        input.order.total as never,
      )} ${input.order.currency}) is waiting for ${input.step.name}.`,
      entityType: 'approval_request',
      entityId: input.requestId,
      dedupeKey: `approval:${input.requestId}:step:${input.step.id}`,
    });
  }

  private async requireAccessibleOrder(tx: TenantTx, orderId: string) {
    const tenant = requireTenantContext();
    const accessible = await resolveAccessibleBranchIds(tx, tenant);
    const order = await tx.order.findFirst({
      where: { id: orderId, organizationId: tenant.organizationId },
      include: {
        customer: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });
    if (!order || !assertBranchAccess(accessible, order.branchId)) {
      throw new NotFoundException('Approval request not found');
    }
    return order;
  }

  private async loadOrderSummaries(tx: TenantTx, orderIds: string[]) {
    const map = new Map<
      string,
      ReturnType<ApprovalsService['buildOrderSummary']>
    >();
    if (orderIds.length === 0) return map;
    const tenant = requireTenantContext();
    const orders = await tx.order.findMany({
      where: {
        id: { in: orderIds },
        organizationId: tenant.organizationId,
      },
      include: {
        customer: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });
    for (const order of orders) {
      map.set(order.id, this.buildOrderSummary(order));
    }
    return map;
  }

  private buildOrderSummary(order: {
    orderNumber: string;
    total: Prisma.Decimal | string;
    currency: string;
    customer?: { name: string } | null;
    branch?: { name: string } | null;
  }) {
    return {
      orderNumber: order.orderNumber,
      total: toDecimalString(order.total as never),
      currency: order.currency,
      customerName: order.customer?.name,
      branchName: order.branch?.name,
    };
  }

  private orderConditionContext(
    order: OrderForApproval,
  ): OrderConditionContext {
    return {
      total: toDecimalString(order.total as never),
      branchId: order.branchId,
    };
  }

  private assertValidSteps(steps: Array<{ sequence: number }>) {
    if (!validateStepSequences(steps)) {
      throw new BadRequestException(
        'Step sequences must be unique, contiguous, and start at 1',
      );
    }
  }

  private serializeWorkflow(workflow: {
    id: string;
    organizationId: string;
    name: string;
    entityType: string;
    priority: number;
    isActive: boolean;
    version: number;
    createdAt: Date;
    updatedAt: Date;
    steps?: Array<StepRow | Record<string, unknown>>;
  }) {
    return {
      id: workflow.id,
      organizationId: workflow.organizationId,
      name: workflow.name,
      entityType: workflow.entityType,
      priority: workflow.priority,
      isActive: workflow.isActive,
      version: workflow.version,
      createdAt: workflow.createdAt,
      updatedAt: workflow.updatedAt,
      steps: workflow.steps?.map((step) =>
        this.serializeStep(step as StepRow),
      ),
    };
  }

  private serializeStep(step: StepRow) {
    return {
      id: step.id,
      organizationId: step.organizationId,
      workflowId: step.workflowId,
      sequence: step.sequence,
      name: step.name,
      requiredRole: step.requiredRole,
      minimumApprovals: step.minimumApprovals,
      conditions: parseStepConditions(step.conditions),
      createdAt: step.createdAt,
      updatedAt: step.updatedAt,
    };
  }

  private serializeRequest(
    request: {
      id: string;
      organizationId: string;
      workflowId: string;
      workflowVersion: number;
      entityType: string;
      entityId: string;
      status: string;
      currentStepId: string | null;
      currentSequence: number;
      requestedById: string;
      finalizedById: string | null;
      finalizedAt: Date | null;
      comment: string | null;
      createdAt: Date;
      updatedAt: Date;
      workflow?: { id: string; name: string; entityType: string };
      requestedBy?: { id: string; firstName: string; lastName: string };
    },
    extras?: {
      entity?: ReturnType<ApprovalsService['buildOrderSummary']>;
      steps?: StepRow[];
      decisions?: Array<{
        id: string;
        organizationId: string;
        requestId: string;
        stepId: string;
        decidedById: string;
        decision: string;
        comment: string | null;
        createdAt: Date;
        decidedBy?: { id: string; firstName: string; lastName: string };
      }>;
    },
  ) {
    return {
      id: request.id,
      organizationId: request.organizationId,
      workflowId: request.workflowId,
      workflowVersion: request.workflowVersion,
      entityType: request.entityType,
      entityId: request.entityId,
      status: request.status,
      currentStepId: request.currentStepId,
      currentSequence: request.currentSequence,
      requestedById: request.requestedById,
      finalizedById: request.finalizedById,
      finalizedAt: request.finalizedAt,
      comment: request.comment,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      workflow: request.workflow,
      requestedBy: request.requestedBy,
      entity: extras?.entity,
      steps: extras?.steps?.map((step) => this.serializeStep(step)),
      decisions: extras?.decisions?.map((d) => ({
        id: d.id,
        organizationId: d.organizationId,
        requestId: d.requestId,
        stepId: d.stepId,
        decidedById: d.decidedById,
        decision: d.decision,
        comment: d.comment,
        createdAt: d.createdAt,
        decidedBy: d.decidedBy,
      })),
    };
  }
}
