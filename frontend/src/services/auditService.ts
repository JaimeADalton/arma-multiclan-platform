import { api } from './api';
import type { ApiResponse, AuditLog } from '../types';

export interface AuditFilters {
  actorId?: string;
  action?: string;
  entity?: string;
  entityId?: string;
  clanId?: string;
  eventId?: string;
  result?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export const auditService = {
  getAuditLogs: async (
    filters: AuditFilters = {}
  ): Promise<{
    logs: AuditLog[];
    pagination: { page: number; limit: number; total: number; pages: number };
  }> => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        params.set(key, String(value));
      }
    });

    const response = await api.get<
      ApiResponse<{
        logs: AuditLog[];
        pagination: { page: number; limit: number; total: number; pages: number };
      }>
    >(`/admin/audit?${params.toString()}`);

    return response.data.data;
  },
};
