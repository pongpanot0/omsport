import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import type { Env } from '../../config/env.schema';
import { RealtimeEmitter } from '../realtime/realtime.emitter';

const MAX_ATTEMPTS = 8;
const BATCH_SIZE = 25;

type OutboxRow = {
  id: string;
  organization_id: string;
  event_type: string;
  event_version: number;
  payload: unknown;
  attempts: number;
};

@Injectable()
export class OutboxDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxDispatcher.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly emitter: RealtimeEmitter,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit() {
    if (this.config.get('NODE_ENV') === 'test') return;
    const pollMs = this.config.get('OUTBOX_POLL_MS', { infer: true });
    this.timer = setInterval(() => {
      void this.tick();
    }, pollMs);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.dispatchBatch();
    } catch (error) {
      this.logger.error('Outbox dispatch failed', error as Error);
    } finally {
      this.running = false;
    }
  }

  async dispatchBatch() {
    const claimed = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<OutboxRow[]>`
        SELECT id, organization_id, event_type, event_version, payload, attempts
        FROM outbox_events
        WHERE processed_at IS NULL
          AND available_at <= NOW()
          AND attempts < ${MAX_ATTEMPTS}
        ORDER BY available_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${BATCH_SIZE}
      `;

      for (const row of rows) {
        await tx.outboxEvent.update({
          where: { id: row.id },
          data: {
            attempts: row.attempts + 1,
            availableAt: new Date(Date.now() + 60_000),
          },
        });
      }
      return rows;
    });

    for (const row of claimed) {
      try {
        const payload = row.payload as Record<string, unknown>;
        await this.emitter.emit({
          organizationId: row.organization_id,
          eventType: row.event_type,
          eventVersion: row.event_version,
          payload,
          userIds: Array.isArray(payload.userIds)
            ? (payload.userIds as string[])
            : undefined,
        });
        await this.prisma.outboxEvent.update({
          where: { id: row.id },
          data: { processedAt: new Date(), lastError: null },
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown outbox error';
        const attempts = row.attempts + 1;
        const delayMs = Math.min(60_000, 2 ** attempts * 1000);
        await this.prisma.outboxEvent.update({
          where: { id: row.id },
          data: {
            lastError: message.slice(0, 1000),
            availableAt: new Date(Date.now() + delayMs),
          },
        });
        this.logger.warn(
          `Outbox event ${row.id} failed (attempt ${attempts}): ${message}`,
        );
      }
    }
  }
}
