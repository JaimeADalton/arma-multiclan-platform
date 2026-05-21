import {
  ClanIntegrationProvider,
  ClanIntegrationStatus,
  NotionSyncMode,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/database';
import { encrypt, decrypt } from '../utils/encryption';
import { notionIntegrationService } from './notionIntegration.service';

type JsonObject = Record<string, unknown>;

interface SaveIntegrationInput {
  enabled: boolean;
  config?: JsonObject;
  publicConfig?: JsonObject;
}

const providerDefinitions: Record<
  ClanIntegrationProvider,
  { label: string; enabled: boolean }
> = {
  [ClanIntegrationProvider.NOTION]: {
    label: 'Notion',
    enabled: true,
  },
  [ClanIntegrationProvider.DISCORD_WEBHOOK]: {
    label: 'Discord Webhook',
    enabled: true,
  },
  [ClanIntegrationProvider.GOOGLE_CALENDAR]: {
    label: 'Google Calendar',
    enabled: false,
  },
};

const trimString = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const maskSecret = (value: string | null) => {
  if (!value) return null;
  if (value.length <= 12) return '****';
  return `${value.slice(0, 8)}****${value.slice(-4)}`;
};

class ClanIntegrationService {
  private async ensureClan(clanId: string) {
    const clan = await prisma.clan.findUnique({
      where: { id: clanId },
      select: { id: true },
    });

    if (!clan) {
      throw new Error('Clan no encontrado');
    }
  }

  private normalizeProvider(provider: string) {
    const normalized = provider.toUpperCase();
    if (!(normalized in ClanIntegrationProvider)) {
      throw new Error('Proveedor de integración inválido');
    }

    return normalized as ClanIntegrationProvider;
  }

  private toPublicIntegration(
    provider: ClanIntegrationProvider,
    integration?: {
      enabled: boolean;
      publicConfig: unknown;
      status: ClanIntegrationStatus;
      lastTestAt: Date | null;
      lastError: string | null;
      updatedAt: Date;
    } | null
  ) {
    const definition = providerDefinitions[provider];
    return {
      provider,
      label: definition.label,
      providerAvailable: definition.enabled,
      enabled: integration?.enabled ?? false,
      status: integration?.status ?? ClanIntegrationStatus.UNCONFIGURED,
      publicConfig: (integration?.publicConfig as JsonObject | null) ?? {},
      lastTestAt: integration?.lastTestAt ?? null,
      lastError: integration?.lastError ?? null,
      updatedAt: integration?.updatedAt ?? null,
    };
  }

  async listIntegrations(clanId: string) {
    await this.ensureClan(clanId);

    const [records, notion] = await Promise.all([
      prisma.clanIntegration.findMany({
        where: { clanId },
      }),
      notionIntegrationService.getClanIntegration(clanId),
    ]);

    const byProvider = new Map(records.map((record) => [record.provider, record]));

    const integrations = Object.values(ClanIntegrationProvider).map((provider) => {
      if (provider === ClanIntegrationProvider.NOTION) {
        const record = byProvider.get(provider);
        return this.toPublicIntegration(provider, {
          enabled: notion.enabled,
          publicConfig: {
            hasToken: notion.hasToken,
            maskedToken: notion.maskedToken,
            parentPageId: notion.parentPageId,
            missionsDatabaseId: notion.missionsDatabaseId,
            participationsDatabaseId: notion.participationsDatabaseId,
            syncMode: notion.syncMode,
          },
          status: notion.enabled
            ? ClanIntegrationStatus.READY
            : record?.status ?? ClanIntegrationStatus.UNCONFIGURED,
          lastTestAt: record?.lastTestAt ?? null,
          lastError: record?.lastError ?? null,
          updatedAt: record?.updatedAt ?? new Date(0),
        });
      }

      return this.toPublicIntegration(provider, byProvider.get(provider));
    });

    return { integrations };
  }

  async saveIntegration(
    clanId: string,
    providerInput: string,
    input: SaveIntegrationInput,
    actorId?: string
  ) {
    await this.ensureClan(clanId);
    const provider = this.normalizeProvider(providerInput);
    const definition = providerDefinitions[provider];

    if (!definition.enabled && input.enabled) {
      throw new Error(`${definition.label} todavía no está habilitado`);
    }

    if (provider === ClanIntegrationProvider.NOTION) {
      const config = input.config || {};
      const syncMode = config.syncMode === NotionSyncMode.AUTO
        ? NotionSyncMode.AUTO
        : NotionSyncMode.MANUAL;
      const notion = await notionIntegrationService.saveClanIntegration(
        clanId,
        {
          enabled: input.enabled,
          token: trimString(config.token) ?? undefined,
          parentPageId: trimString(config.parentPageId),
          missionsDatabaseId: trimString(config.missionsDatabaseId),
          participationsDatabaseId: trimString(config.participationsDatabaseId),
          syncMode,
        },
        actorId
      );

      await prisma.clanIntegration.upsert({
        where: {
          clanId_provider: {
            clanId,
            provider,
          },
        },
        create: {
          clanId,
          provider,
          enabled: notion.enabled,
          publicConfig: {
            hasToken: notion.hasToken,
            maskedToken: notion.maskedToken,
            parentPageId: notion.parentPageId,
            missionsDatabaseId: notion.missionsDatabaseId,
            participationsDatabaseId: notion.participationsDatabaseId,
            syncMode: notion.syncMode,
          },
          status: notion.enabled ? ClanIntegrationStatus.READY : ClanIntegrationStatus.DISABLED,
        },
        update: {
          enabled: notion.enabled,
          publicConfig: {
            hasToken: notion.hasToken,
            maskedToken: notion.maskedToken,
            parentPageId: notion.parentPageId,
            missionsDatabaseId: notion.missionsDatabaseId,
            participationsDatabaseId: notion.participationsDatabaseId,
            syncMode: notion.syncMode,
          },
          status: notion.enabled ? ClanIntegrationStatus.READY : ClanIntegrationStatus.DISABLED,
          lastError: null,
        },
      });

      await prisma.auditLog.create({
        data: {
          action: 'INTEGRATION_SAVED',
          entity: 'ClanIntegration',
          entityId: clanId,
          userId: actorId,
          clanId,
          result: 'SUCCESS',
          details: JSON.stringify({ provider }),
        },
      });

      return this.listIntegrations(clanId);
    }

    if (provider === ClanIntegrationProvider.DISCORD_WEBHOOK) {
      const webhookUrl = trimString(input.config?.webhookUrl);
      const existing = await prisma.clanIntegration.findUnique({
        where: { clanId_provider: { clanId, provider } },
      });
      const decryptedExistingConfig = existing?.encryptedConfig
        ? decrypt(existing.encryptedConfig)
        : null;
      const existingConfig = decryptedExistingConfig
        ? JSON.parse(decryptedExistingConfig)
        : {};
      const resolvedWebhookUrl = webhookUrl ?? trimString(existingConfig.webhookUrl);

      if (input.enabled && !resolvedWebhookUrl) {
        throw new Error('Debes indicar un webhook de Discord para activar la integración');
      }

      const encryptedConfig = resolvedWebhookUrl
        ? encrypt(JSON.stringify({ webhookUrl: resolvedWebhookUrl }))
        : null;

      await prisma.clanIntegration.upsert({
        where: { clanId_provider: { clanId, provider } },
        create: {
          clanId,
          provider,
          enabled: input.enabled,
          encryptedConfig,
          publicConfig: {
            webhookUrlMasked: maskSecret(resolvedWebhookUrl),
          },
          status: input.enabled
            ? ClanIntegrationStatus.READY
            : ClanIntegrationStatus.DISABLED,
        },
        update: {
          enabled: input.enabled,
          encryptedConfig,
          publicConfig: {
            webhookUrlMasked: maskSecret(resolvedWebhookUrl),
          },
          status: input.enabled
            ? ClanIntegrationStatus.READY
            : ClanIntegrationStatus.DISABLED,
          lastError: null,
        },
      });

      await prisma.auditLog.create({
        data: {
          action: 'INTEGRATION_SAVED',
          entity: 'ClanIntegration',
          entityId: clanId,
          userId: actorId,
          clanId,
          result: 'SUCCESS',
          details: JSON.stringify({ provider }),
        },
      });

      return this.listIntegrations(clanId);
    }

    await prisma.clanIntegration.upsert({
      where: { clanId_provider: { clanId, provider } },
      create: {
        clanId,
        provider,
        enabled: false,
        publicConfig: (input.publicConfig || {}) as Prisma.InputJsonValue,
        status: ClanIntegrationStatus.DISABLED,
      },
      update: {
        enabled: false,
        publicConfig: (input.publicConfig || {}) as Prisma.InputJsonValue,
        status: ClanIntegrationStatus.DISABLED,
      },
    });

    return this.listIntegrations(clanId);
  }

  async getDecryptedConfig(clanId: string, provider: ClanIntegrationProvider) {
    const integration = await prisma.clanIntegration.findUnique({
      where: {
        clanId_provider: {
          clanId,
          provider,
        },
      },
    });

    if (!integration?.encryptedConfig) {
      return null;
    }

    const decryptedConfig = decrypt(integration.encryptedConfig);
    return decryptedConfig ? (JSON.parse(decryptedConfig) as JsonObject) : null;
  }

  async testIntegration(
    clanId: string,
    providerInput: string,
    payload: JsonObject = {},
    actorId?: string
  ) {
    await this.ensureClan(clanId);
    const provider = this.normalizeProvider(providerInput);

    if (provider === ClanIntegrationProvider.NOTION) {
      const result = await notionIntegrationService.testConnection({
        clanId,
        token: trimString(payload.token) ?? undefined,
        parentPageId: trimString(payload.parentPageId) ?? undefined,
      });

      await prisma.clanIntegration.upsert({
        where: { clanId_provider: { clanId, provider } },
        create: {
          clanId,
          provider,
          enabled: true,
          status: ClanIntegrationStatus.READY,
          lastTestAt: new Date(),
          lastError: null,
        },
        update: {
          status: ClanIntegrationStatus.READY,
          lastTestAt: new Date(),
          lastError: null,
        },
      });

      return result;
    }

    if (provider === ClanIntegrationProvider.DISCORD_WEBHOOK) {
      const explicitWebhookUrl = trimString(payload.webhookUrl);
      const storedConfig = await this.getDecryptedConfig(clanId, provider);
      const webhookUrl = explicitWebhookUrl ?? trimString(storedConfig?.webhookUrl);

      if (!webhookUrl) {
        throw new Error('No hay webhook de Discord configurado');
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: 'Prueba de integración del Centro Táctico: conexión correcta.',
        }),
      });

      if (!response.ok && response.status !== 204) {
        const text = await response.text().catch(() => '');
        throw new Error(`Discord respondió ${response.status}: ${text.slice(0, 200)}`);
      }

      await prisma.clanIntegration.upsert({
        where: { clanId_provider: { clanId, provider } },
        create: {
          clanId,
          provider,
          enabled: true,
          encryptedConfig: encrypt(JSON.stringify({ webhookUrl })),
          publicConfig: {
            webhookUrlMasked: maskSecret(webhookUrl),
          },
          status: ClanIntegrationStatus.READY,
          lastTestAt: new Date(),
          lastError: null,
        },
        update: {
          status: ClanIntegrationStatus.READY,
          lastTestAt: new Date(),
          lastError: null,
        },
      });

      await prisma.auditLog.create({
        data: {
          action: 'INTEGRATION_TESTED',
          entity: 'ClanIntegration',
          entityId: clanId,
          userId: actorId,
          clanId,
          result: 'SUCCESS',
          details: JSON.stringify({ provider }),
        },
      });

      return { ok: true };
    }

    throw new Error(`${providerDefinitions[provider].label} todavía no está habilitado`);
  }
}

export const clanIntegrationService = new ClanIntegrationService();
