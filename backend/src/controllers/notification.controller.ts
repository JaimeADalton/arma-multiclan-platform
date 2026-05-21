import { NotificationChannel, NotificationEventType } from '@prisma/client';
import { Request, Response } from 'express';
import { notificationService } from '../services/notification.service';
import { errorResponse, successResponse } from '../utils/responses';
import { getDomainErrorStatus } from '../utils/domainErrors';
import { logger } from '../utils/logger';

class NotificationController {
  async getClanNotifications(req: Request, res: Response) {
    try {
      const result = await notificationService.getClanNotificationCenter(req.params.id as string);
      return successResponse(res, result, 'Notificaciones obtenidas correctamente');
    } catch (error: any) {
      const status = getDomainErrorStatus(error);
      if (status >= 500) logger.error('Error in getClanNotifications', error);
      return errorResponse(res, error.message || 'Error al obtener notificaciones', status);
    }
  }

  async saveClanNotifications(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const settings = Array.isArray(req.body.settings) ? req.body.settings : null;
      if (!settings) {
        return errorResponse(res, 'La lista settings es obligatoria', 400);
      }

      const normalizedSettings = settings.map((setting: {
        eventType?: string;
        channel?: string;
        enabled?: boolean;
      }) => ({
        eventType: setting.eventType as NotificationEventType,
        channel: setting.channel as NotificationChannel,
        enabled: Boolean(setting.enabled),
      }));

      const result = await notificationService.saveClanSettings(
        req.params.id as string,
        normalizedSettings,
        req.user.id
      );

      return successResponse(res, result, 'Notificaciones guardadas correctamente');
    } catch (error: any) {
      const status = getDomainErrorStatus(error);
      if (status >= 500) logger.error('Error in saveClanNotifications', error);
      return errorResponse(res, error.message || 'Error al guardar notificaciones', status);
    }
  }

  async retryDelivery(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const delivery = await notificationService.retryDelivery(req.params.id as string, req.user);
      return successResponse(res, { delivery }, 'Reintento ejecutado correctamente');
    } catch (error: any) {
      const status = getDomainErrorStatus(error);
      if (status >= 500) logger.error('Error in retryDelivery', error);
      return errorResponse(res, error.message || 'Error al reintentar notificación', status);
    }
  }
}

export const notificationController = new NotificationController();
