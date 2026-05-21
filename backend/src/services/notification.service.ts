import {
  ClanIntegrationProvider,
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationEventType,
  Prisma,
  UserRole,
} from '@prisma/client';
import { prisma } from '../config/database';
import { AuthUser } from '../types';
import { clanIntegrationService } from './clanIntegration.service';
import { logger } from '../utils/logger';
import { metricsService } from './metrics.service';

type NotificationPayload = {
  title: string;
  message?: string;
  url?: string;
  metadata?: Record<string, unknown>;
};

type NotificationSettingInput = {
  eventType: NotificationEventType;
  channel: NotificationChannel;
  enabled: boolean;
};

class NotificationService {
  private validateSetting(input: NotificationSettingInput) {
    if (!Object.values(NotificationEventType).includes(input.eventType)) {
      throw new Error('Tipo de notificación inválido');
    }

    if (!Object.values(NotificationChannel).includes(input.channel)) {
      throw new Error('Canal de notificación inválido');
    }
  }

  async getClanNotificationCenter(clanId: string) {
    const [settings, deliveries] = await Promise.all([
      prisma.notificationSetting.findMany({
        where: { clanId },
        orderBy: [{ eventType: 'asc' }, { channel: 'asc' }],
      }),
      prisma.notificationDelivery.findMany({
        where: { clanId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          triggeredBy: {
            select: {
              id: true,
              nickname: true,
            },
          },
        },
      }),
    ]);

    return {
      settings,
      deliveries,
      supported: {
        eventTypes: Object.values(NotificationEventType),
        channels: Object.values(NotificationChannel),
      },
    };
  }

  async saveClanSettings(
    clanId: string,
    settings: NotificationSettingInput[],
    actorId?: string
  ) {
    if (!Array.isArray(settings)) {
      throw new Error('La lista de configuración de notificaciones es obligatoria');
    }

    for (const setting of settings) {
      this.validateSetting(setting);
    }

    await prisma.$transaction(async (tx) => {
      for (const setting of settings) {
        await tx.notificationSetting.upsert({
          where: {
            clanId_eventType_channel: {
              clanId,
              eventType: setting.eventType,
              channel: setting.channel,
            },
          },
          create: {
            clanId,
            eventType: setting.eventType,
            channel: setting.channel,
            enabled: setting.enabled,
          },
          update: {
            enabled: setting.enabled,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'NOTIFICATION_SETTINGS_UPDATED',
          entity: 'NotificationSetting',
          entityId: clanId,
          userId: actorId,
          clanId,
          result: 'SUCCESS',
          details: JSON.stringify({ count: settings.length }),
        },
      });
    });

    return this.getClanNotificationCenter(clanId);
  }

  async queueForClan(
    clanId: string | null | undefined,
    eventType: NotificationEventType,
    payload: NotificationPayload,
    triggeredById?: string
  ) {
    if (!clanId) {
      return [];
    }

    const settings = await prisma.notificationSetting.findMany({
      where: {
        clanId,
        eventType,
        enabled: true,
      },
    });

    if (settings.length === 0) {
      return [];
    }

    const deliveries = await prisma.$transaction(
      settings.map((setting) =>
        prisma.notificationDelivery.create({
          data: {
            clanId,
            eventType,
            channel: setting.channel,
            status: NotificationDeliveryStatus.PENDING,
            payload: payload as Prisma.InputJsonValue,
            triggeredById,
          },
        })
      )
    );

    for (const delivery of deliveries) {
      this.dispatchDelivery(delivery.id).catch((error) => {
        logger.warn('Notification dispatch failed after queue', {
          deliveryId: delivery.id,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }

    return deliveries;
  }

  async queueForClans(
    clanIds: Array<string | null | undefined>,
    eventType: NotificationEventType,
    payload: NotificationPayload,
    triggeredById?: string
  ) {
    const uniqueClanIds = Array.from(new Set(clanIds.filter((id): id is string => Boolean(id))));
    const deliveries = [];

    for (const clanId of uniqueClanIds) {
      deliveries.push(...(await this.queueForClan(clanId, eventType, payload, triggeredById)));
    }

    return deliveries;
  }

  private async sendDiscordWebhook(clanId: string, payload: NotificationPayload) {
    const integration = await prisma.clanIntegration.findUnique({
      where: {
        clanId_provider: {
          clanId,
          provider: ClanIntegrationProvider.DISCORD_WEBHOOK,
        },
      },
    });

    if (!integration?.enabled) {
      throw new Error('Discord webhook no está habilitado para este clan');
    }

    const config = await clanIntegrationService.getDecryptedConfig(
      clanId,
      ClanIntegrationProvider.DISCORD_WEBHOOK
    );
    const webhookUrl = typeof config?.webhookUrl === 'string' ? config.webhookUrl : null;

    if (!webhookUrl) {
      throw new Error('Discord webhook no está configurado');
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: payload.url
          ? `**${payload.title}**\n${payload.message || ''}\n${payload.url}`
          : `**${payload.title}**\n${payload.message || ''}`,
      }),
    });

    if (!response.ok && response.status !== 204) {
      const text = await response.text().catch(() => '');
      throw new Error(`Discord respondió ${response.status}: ${text.slice(0, 200)}`);
    }
  }

  private async sendEmail(clanId: string, payload: NotificationPayload) {
    const leaderEmails = await prisma.user.findMany({
      where: {
        clanId,
        role: UserRole.CLAN_LEADER,
        status: 'ACTIVE',
        email: { not: null },
      },
      select: {
        email: true,
      },
    });

    if (!process.env.SMTP_HOST || !process.env.SMTP_PORT || !process.env.SMTP_FROM) {
      throw new Error('SMTP no configurado');
    }

    if (leaderEmails.length === 0) {
      throw new Error('El clan no tiene líderes con email configurado');
    }

    logger.warn('SMTP transport pending infrastructure; notification email not sent', {
      clanId,
      recipients: leaderEmails.map((leader) => leader.email),
      title: payload.title,
    });
    throw new Error('Transporte SMTP pendiente de infraestructura');
  }

  async dispatchDelivery(deliveryId: string) {
    const delivery = await prisma.notificationDelivery.findUnique({
      where: { id: deliveryId },
    });

    if (!delivery) {
      throw new Error('Entrega de notificación no encontrada');
    }

    const payload = delivery.payload as NotificationPayload;

    try {
      if (delivery.channel === NotificationChannel.DISCORD_WEBHOOK) {
        await this.sendDiscordWebhook(delivery.clanId, payload);
      } else if (delivery.channel === NotificationChannel.EMAIL) {
        await this.sendEmail(delivery.clanId, payload);
      }

      return prisma.notificationDelivery.update({
        where: { id: deliveryId },
        data: {
          status: NotificationDeliveryStatus.SENT,
          attempts: { increment: 1 },
          lastError: null,
          sentAt: new Date(),
          nextRetryAt: null,
        },
      });
    } catch (error: any) {
      metricsService.recordNotificationFailure(delivery.channel);
      return prisma.notificationDelivery.update({
        where: { id: deliveryId },
        data: {
          status: NotificationDeliveryStatus.FAILED,
          attempts: { increment: 1 },
          lastError: error.message || 'Error al enviar notificación',
          nextRetryAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });
    }
  }

  async retryDelivery(deliveryId: string, requester: AuthUser) {
    const delivery = await prisma.notificationDelivery.findUnique({
      where: { id: deliveryId },
    });

    if (!delivery) {
      throw new Error('Entrega de notificación no encontrada');
    }

    if (requester.role !== UserRole.ADMIN && requester.clanId !== delivery.clanId) {
      throw new Error('No tienes permisos para reintentar esta notificación');
    }

    const result = await this.dispatchDelivery(deliveryId);

    await prisma.auditLog.create({
      data: {
        action: 'NOTIFICATION_RETRIED',
        entity: 'NotificationDelivery',
        entityId: deliveryId,
        userId: requester.id,
        clanId: delivery.clanId,
        result: result.status,
        details: JSON.stringify({ channel: delivery.channel, eventType: delivery.eventType }),
      },
    });

    return result;
  }
}

export const notificationService = new NotificationService();
