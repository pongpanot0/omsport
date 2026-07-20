import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CreateAiConversationSchema,
  CreateAiMessageSchema,
  type AiProvenance,
  type CreateAiConversationInput,
  type CreateAiMessageInput,
} from '@repo/types';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import { PrismaService, type TenantTx } from '../../database/prisma.service';
import { DashboardService } from '../dashboard/dashboard.service';
import {
  branchSales,
  currentMonthPeriod,
  lowStock,
  pendingApprovals,
  revenueSummary,
  topProducts,
  type AnalyticsToolResult,
} from './analytics-tools';
import {
  parseIntent,
  SUPPORTED_QUESTIONS,
  type AiIntent,
} from './intent-parser';
import { AI_PROVIDER, type LlmProvider } from './provider.adapter';

@Injectable()
export class AiAssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
    @Inject(AI_PROVIDER) private readonly provider: LlmProvider,
  ) {}

  async listConversations() {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) =>
      tx.aiConversation.findMany({
        where: {
          organizationId: tenant.organizationId,
          userId: tenant.userId,
        },
        orderBy: { updatedAt: 'desc' },
      }),
    );
  }

  async createConversation(raw: unknown) {
    const input = CreateAiConversationSchema.parse(
      raw ?? {},
    ) as CreateAiConversationInput;
    const tenant = requireTenantContext();

    return this.prisma.forCurrentTenant(async (tx) =>
      tx.aiConversation.create({
        data: {
          organizationId: tenant.organizationId,
          userId: tenant.userId,
          title: input.title || null,
        },
      }),
    );
  }

  async listMessages(conversationId: string) {
    const tenant = requireTenantContext();
    return this.prisma.forCurrentTenant(async (tx) => {
      await this.getOwnedConversation(tx, conversationId);
      return tx.aiMessage.findMany({
        where: {
          organizationId: tenant.organizationId,
          conversationId,
        },
        orderBy: { createdAt: 'asc' },
      });
    });
  }

  async sendMessage(conversationId: string, raw: unknown) {
    const input = CreateAiMessageSchema.parse(raw) as CreateAiMessageInput;
    const tenant = requireTenantContext();

    const conversation = await this.prisma.forCurrentTenant((tx) =>
      this.getOwnedConversation(tx, conversationId),
    );

    const intent = parseIntent(input.content);
    // Analytics tools run through DashboardService, which tenant-scopes every
    // query and enforces branch access via resolveAccessibleBranchIds.
    const { answer, provenance, context } = await this.answer(intent);

    return this.prisma.forCurrentTenant(async (tx) => {
      const userMessage = await tx.aiMessage.create({
        data: {
          organizationId: tenant.organizationId,
          conversationId,
          userId: tenant.userId,
          role: 'USER',
          content: input.content,
        },
      });

      const assistantMessage = await tx.aiMessage.create({
        data: {
          organizationId: tenant.organizationId,
          conversationId,
          userId: null,
          role: 'ASSISTANT',
          content: answer,
          intent,
          context: context === undefined ? undefined : (context as object),
          provenance: provenance as object,
          provider: this.provider.name,
          model: this.provider.model ?? null,
        },
      });

      const updatedConversation = await tx.aiConversation.update({
        where: { id: conversation.id },
        data: {
          // Touch updatedAt; adopt the first question as the title.
          title: conversation.title ?? this.deriveTitle(input.content),
        },
      });

      return {
        conversation: updatedConversation,
        userMessage,
        assistantMessage,
      };
    });
  }

  /**
   * Answers deterministically via allowlisted analytics tools. Free text is
   * never turned into SQL or executed — unknown questions get a polite
   * fallback listing what the assistant can do.
   */
  private async answer(
    intent: AiIntent,
  ): Promise<{ answer: string; provenance: AiProvenance; context?: unknown }> {
    if (intent === 'unsupported') {
      return {
        answer: [
          "I can't answer that yet. Here are the questions I can help with:",
          ...SUPPORTED_QUESTIONS.map((q) => `- ${q}`),
        ].join('\n'),
        provenance: {
          source: 'assistant',
          mode: 'deterministic',
        },
      };
    }

    const period = currentMonthPeriod();
    let result: AnalyticsToolResult;
    switch (intent) {
      case 'top_products':
        result = await topProducts(this.dashboard, period);
        break;
      case 'branch_sales':
        result = await branchSales(this.dashboard, period);
        break;
      case 'revenue_summary':
        result = await revenueSummary(this.dashboard, period);
        break;
      case 'low_stock':
        result = await lowStock(this.dashboard);
        break;
      case 'pending_approvals':
        result = await pendingApprovals(this.dashboard, period);
        break;
    }

    return {
      answer: result.answer,
      context: result.data,
      provenance: {
        source: result.source,
        period: {
          from: period.from.toISOString(),
          to: period.to.toISOString(),
        },
        tools: [result.tool],
        mode: 'deterministic',
      },
    };
  }

  private async getOwnedConversation(tx: TenantTx, conversationId: string) {
    const tenant = requireTenantContext();
    const conversation = await tx.aiConversation.findFirst({
      where: {
        id: conversationId,
        organizationId: tenant.organizationId,
        userId: tenant.userId,
      },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    return conversation;
  }

  private deriveTitle(content: string): string {
    const normalized = content.replace(/\s+/g, ' ').trim();
    return normalized.length > 60
      ? `${normalized.slice(0, 57)}...`
      : normalized;
  }
}
