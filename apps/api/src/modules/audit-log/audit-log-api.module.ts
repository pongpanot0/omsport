import { Module } from '@nestjs/common';
import { AuditLogQueryService } from './audit-log-query.service';
import { AuditLogController } from './audit-log.controller';

/**
 * Read-side audit log API. The write-side AuditLogService lives in
 * common/audit (AuditModule) and is intentionally separate.
 */
@Module({
  controllers: [AuditLogController],
  providers: [AuditLogQueryService],
})
export class AuditLogApiModule {}
