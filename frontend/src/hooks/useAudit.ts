import { useQuery } from '@tanstack/react-query';
import { auditService, type AuditFilters } from '../services/auditService';

export function useAuditLogs(filters: AuditFilters) {
  return useQuery({
    queryKey: ['audit', filters],
    queryFn: () => auditService.getAuditLogs(filters),
  });
}
