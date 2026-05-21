import { Request, Response } from 'express';
import { clanIntegrationService } from '../services/clanIntegration.service';
import { errorResponse, successResponse } from '../utils/responses';
import { logger } from '../utils/logger';
import { getDomainErrorStatus } from '../utils/domainErrors';

class ClanIntegrationController {
  async list(req: Request, res: Response) {
    try {
      const clanId = req.params.id as string;
      const result = await clanIntegrationService.listIntegrations(clanId);
      return successResponse(res, result, 'Integraciones obtenidas correctamente');
    } catch (error: any) {
      const status = getDomainErrorStatus(error);
      if (status >= 500) logger.error('Error in list clan integrations', error);
      return errorResponse(res, error.message || 'Error al obtener integraciones', status);
    }
  }

  async save(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      if (typeof req.body.enabled !== 'boolean') {
        return errorResponse(res, 'El flag enabled es requerido', 400);
      }

      const result = await clanIntegrationService.saveIntegration(
        req.params.id as string,
        req.params.provider as string,
        {
          enabled: req.body.enabled,
          config: req.body.config || {},
          publicConfig: req.body.publicConfig || {},
        },
        req.user.id
      );

      return successResponse(res, result, 'Integración guardada correctamente');
    } catch (error: any) {
      const status = getDomainErrorStatus(error);
      if (status >= 500) logger.error('Error in save clan integration', error);
      return errorResponse(res, error.message || 'Error al guardar integración', status);
    }
  }

  async test(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const result = await clanIntegrationService.testIntegration(
        req.params.id as string,
        req.params.provider as string,
        req.body || {},
        req.user.id
      );

      return successResponse(res, result, 'Integración verificada correctamente');
    } catch (error: any) {
      const status = getDomainErrorStatus(error);
      if (status >= 500) logger.error('Error in test clan integration', error);
      return errorResponse(res, error.message || 'Error al verificar integración', status);
    }
  }
}

export const clanIntegrationController = new ClanIntegrationController();
