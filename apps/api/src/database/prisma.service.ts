import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { requireTenantContext } from '../common/tenant/tenant-context';

export type TenantTx = Prisma.TransactionClient;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Run work inside a transaction with RLS tenant GUC set.
   * Prefer `forCurrentTenant` for authenticated request handlers.
   */
  async withTenant<T>(
    organizationId: string,
    fn: (tx: TenantTx) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SELECT set_config('app.current_org_id', $1, true)`,
        organizationId,
      );
      return fn(tx);
    });
  }

  /** Uses the AsyncLocalStorage tenant from the authenticated request. */
  async forCurrentTenant<T>(fn: (tx: TenantTx) => Promise<T>): Promise<T> {
    const { organizationId } = requireTenantContext();
    return this.withTenant(organizationId, fn);
  }
}
