import { Request, Response } from 'express';
import { PERMISSIONS, hasPermission } from '../auth/rbac';
import { auditService } from '../services/audit.service';
import { errorResponse, successResponse } from '../utils/responses';
import { logger } from '../utils/logger';
import { getDomainErrorStatus } from '../utils/domainErrors';

const parseDate = (value: unknown) => {
  if (typeof value !== 'string' || !value.trim()) {
    return undefined;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Fecha inválida: ${value}`);
  }

  return date;
};

class AuditController {
  async getAuditLogs(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      if (!hasPermission(req.user, PERMISSIONS.AUDIT_VIEW)) {
        return errorResponse(res, 'No tienes permisos para ver auditoría', 403);
      }

      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 50);

      if (!Number.isInteger(page) || page < 1) {
        return errorResponse(res, 'El parámetro page debe ser un entero positivo', 400);
      }

      if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
        return errorResponse(res, 'El parámetro limit debe estar entre 1 y 200', 400);
      }

      const result = await auditService.listAuditLogs(
        {
          actorId: typeof req.query.actorId === 'string' ? req.query.actorId : undefined,
          action: typeof req.query.action === 'string' ? req.query.action : undefined,
          entity: typeof req.query.entity === 'string' ? req.query.entity : undefined,
          entityId: typeof req.query.entityId === 'string' ? req.query.entityId : undefined,
          clanId: typeof req.query.clanId === 'string' ? req.query.clanId : undefined,
          eventId: typeof req.query.eventId === 'string' ? req.query.eventId : undefined,
          result: typeof req.query.result === 'string' ? req.query.result : undefined,
          from: parseDate(req.query.from),
          to: parseDate(req.query.to),
          page,
          limit,
        },
        req.user
      );

      return successResponse(res, result, 'Auditoría obtenida correctamente');
    } catch (error: any) {
      const status = getDomainErrorStatus(error);
      if (status >= 500) {
        logger.error('Error in getAuditLogs', error);
      }
      return errorResponse(res, error.message || 'Error al obtener auditoría', status);
    }
  }
}

export const auditController = new AuditController();
