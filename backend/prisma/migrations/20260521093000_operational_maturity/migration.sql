-- Event lifecycle expansion and operational maturity models.

ALTER TYPE "EventStatus" RENAME TO "EventStatus_old";

CREATE TYPE "EventStatus" AS ENUM (
  'DRAFT',
  'PUBLISHED',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'FINISHED',
  'ATTENDANCE_CLOSED'
);

ALTER TABLE "Event"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "EventStatus"
  USING (
    CASE "status"::text
      WHEN 'ACTIVE' THEN 'REGISTRATION_OPEN'
      WHEN 'INACTIVE' THEN 'PUBLISHED'
      WHEN 'FINISHED' THEN 'FINISHED'
      ELSE 'PUBLISHED'
    END
  )::"EventStatus",
  ALTER COLUMN "status" SET DEFAULT 'REGISTRATION_OPEN';

DROP TYPE "EventStatus_old";

CREATE TYPE "ClanIntegrationProvider" AS ENUM (
  'NOTION',
  'DISCORD_WEBHOOK',
  'GOOGLE_CALENDAR'
);

CREATE TYPE "ClanIntegrationStatus" AS ENUM (
  'UNCONFIGURED',
  'READY',
  'ERROR',
  'DISABLED'
);

CREATE TYPE "NotificationChannel" AS ENUM (
  'EMAIL',
  'DISCORD_WEBHOOK'
);

CREATE TYPE "NotificationEventType" AS ENUM (
  'EVENT_CREATED',
  'EVENT_DATE_CHANGED',
  'SLOTS_OPENED',
  'SLOTS_CLOSED',
  'ATTENDANCE_PENDING',
  'USER_APPROVED',
  'CLAN_REQUEST_CREATED'
);

CREATE TYPE "NotificationDeliveryStatus" AS ENUM (
  'PENDING',
  'SENT',
  'FAILED'
);

ALTER TABLE "AuditLog"
  ADD COLUMN "clanId" TEXT,
  ADD COLUMN "result" TEXT;

CREATE TABLE "ClanIntegration" (
  "id" TEXT NOT NULL,
  "clanId" TEXT NOT NULL,
  "provider" "ClanIntegrationProvider" NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "encryptedConfig" TEXT,
  "publicConfig" JSONB,
  "status" "ClanIntegrationStatus" NOT NULL DEFAULT 'UNCONFIGURED',
  "lastTestAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClanIntegration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NotificationSetting" (
  "id" TEXT NOT NULL,
  "clanId" TEXT NOT NULL,
  "eventType" "NotificationEventType" NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationSetting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NotificationDelivery" (
  "id" TEXT NOT NULL,
  "clanId" TEXT NOT NULL,
  "eventType" "NotificationEventType" NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "payload" JSONB NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "triggeredById" TEXT,
  "sentAt" TIMESTAMP(3),
  "nextRetryAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClanIntegration_clanId_provider_key" ON "ClanIntegration"("clanId", "provider");
CREATE INDEX "ClanIntegration_clanId_idx" ON "ClanIntegration"("clanId");
CREATE INDEX "ClanIntegration_provider_idx" ON "ClanIntegration"("provider");
CREATE INDEX "ClanIntegration_enabled_idx" ON "ClanIntegration"("enabled");
CREATE INDEX "ClanIntegration_status_idx" ON "ClanIntegration"("status");

CREATE UNIQUE INDEX "NotificationSetting_clanId_eventType_channel_key" ON "NotificationSetting"("clanId", "eventType", "channel");
CREATE INDEX "NotificationSetting_clanId_idx" ON "NotificationSetting"("clanId");
CREATE INDEX "NotificationSetting_eventType_idx" ON "NotificationSetting"("eventType");
CREATE INDEX "NotificationSetting_channel_idx" ON "NotificationSetting"("channel");
CREATE INDEX "NotificationSetting_enabled_idx" ON "NotificationSetting"("enabled");

CREATE INDEX "NotificationDelivery_clanId_idx" ON "NotificationDelivery"("clanId");
CREATE INDEX "NotificationDelivery_eventType_idx" ON "NotificationDelivery"("eventType");
CREATE INDEX "NotificationDelivery_channel_idx" ON "NotificationDelivery"("channel");
CREATE INDEX "NotificationDelivery_status_idx" ON "NotificationDelivery"("status");
CREATE INDEX "NotificationDelivery_createdAt_idx" ON "NotificationDelivery"("createdAt");

CREATE INDEX "AuditLog_clanId_idx" ON "AuditLog"("clanId");
CREATE INDEX "AuditLog_eventId_idx" ON "AuditLog"("eventId");
CREATE INDEX "AuditLog_result_idx" ON "AuditLog"("result");

ALTER TABLE "AuditLog"
  ADD CONSTRAINT "AuditLog_clanId_fkey"
  FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClanIntegration"
  ADD CONSTRAINT "ClanIntegration_clanId_fkey"
  FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationSetting"
  ADD CONSTRAINT "NotificationSetting_clanId_fkey"
  FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationDelivery"
  ADD CONSTRAINT "NotificationDelivery_clanId_fkey"
  FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationDelivery"
  ADD CONSTRAINT "NotificationDelivery_triggeredById_fkey"
  FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

