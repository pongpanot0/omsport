import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TenantTx } from '../../database/prisma.service';
import { requireTenantContext } from '../tenant/tenant-context';

const REDACT_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'tokenHash',
  'refreshToken',
  'accessToken',
  'secret',
]);

function redact(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = REDACT_KEYS.has(k) ? '[REDACTED]' : redact(v);
  }
  return out;
}

@Injectable()
export class AuditLogService {
  async record(
    tx: TenantTx,
    input: {
      action: string;
      entityType: string;
      entityId?: string | null;
      beforeData?: unknown;
      afterData?: unknown;
      ipAddress?: string | null;
      correlationId?: string | null;
      requestId?: string | null;
      userId?: string | null;
    },
  ) {
    const tenant = requireTenantContext();
    return tx.auditLog.create({
      data: {
        organizationId: tenant.organizationId,
        userId: input.userId ?? tenant.userId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        beforeData:
          input.beforeData === undefined
            ? Prisma.JsonNull
            : (redact(input.beforeData) as Prisma.InputJsonValue),
        afterData:
          input.afterData === undefined
            ? Prisma.JsonNull
            : (redact(input.afterData) as Prisma.InputJsonValue),
        ipAddress: input.ipAddress ?? null,
        correlationId: input.correlationId ?? null,
        requestId: input.requestId ?? null,
      },
    });
  }
}
