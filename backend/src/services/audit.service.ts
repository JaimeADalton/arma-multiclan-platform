import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/database';
import { AuthUser } from '../types';

export interface AuditFilters {
  actorId?: string;
  action?: string;
  entity?: string;
  entityId?: string;
  clanId?: string;
  eventId?: string;
  result?: string;
  from?: Date;
  to?: Date;
  page?: number;
  limit?: number;
}

class AuditService {
  async listAuditLogs(filters: AuditFilters, requester: AuthUser) {
    const page = Math.max(filters.page || 1, 1);
    const limit = Math.min(Math.max(filters.limit || 50, 1), 200);
    const where: Prisma.AuditLogWhereInput = {};

    if (requester.role !== UserRole.ADMIN) {
      if (!requester.clanId) {
        throw new Error('No perteneces a un clan');
      }
      where.clanId = requester.clanId;
    } else if (filters.clanId) {
      where.clanId = filters.clanId;
    }

    if (filters.actorId) where.userId = filters.actorId;
    if (filters.action) where.action = { contains: filters.action, mode: 'insensitive' };
    if (filters.entity) where.entity = { equals: filters.entity, mode: 'insensitive' };
    if (filters.entityId) where.entityId = filters.entityId;
    if (filters.eventId) where.eventId = filters.eventId;
    if (filters.result) where.result = { equals: filters.result, mode: 'insensitive' };

    if (filters.from || filters.to) {
      where.createdAt = {
        ...(filters.from ? { gte: filters.from } : {}),
        ...(filters.to ? { lte: filters.to } : {}),
      };
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              nickname: true,
              role: true,
              clanId: true,
            },
          },
          clan: {
            select: {
              id: true,
              name: true,
              tag: true,
            },
          },
          event: {
            select: {
              id: true,
              name: true,
              scheduledDate: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }
}

export const auditService = new AuditService();
