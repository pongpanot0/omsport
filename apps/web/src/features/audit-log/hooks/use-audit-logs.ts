'use client';

import { useQuery } from '@tanstack/react-query';
import { auditLogsApi, type ListAuditLogsParams } from '@/lib/business-api';

export const auditLogKeys = {
  all: ['audit-logs'] as const,
  lists: () => [...auditLogKeys.all, 'list'] as const,
  list: (params: ListAuditLogsParams) =>
    [...auditLogKeys.lists(), params] as const,
};

export function useAuditLogs(params: ListAuditLogsParams) {
  return useQuery({
    queryKey: auditLogKeys.list(params),
    queryFn: () => auditLogsApi.list(params),
  });
}
