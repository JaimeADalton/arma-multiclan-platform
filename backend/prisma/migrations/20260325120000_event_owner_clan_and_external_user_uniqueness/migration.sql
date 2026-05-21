ALTER TABLE "User"
ADD COLUMN "externalNicknameKey" TEXT;

UPDATE "User"
SET "externalNicknameKey" = lower(regexp_replace(trim("nickname"), '\s+', ' ', 'g'))
WHERE "status" = 'EXTERNAL' AND "deletedAt" IS NULL;

ALTER TABLE "Event"
ADD COLUMN "ownerClanId" TEXT;

UPDATE "Event" e
SET "ownerClanId" = u."clanId"
FROM "User" u
WHERE e."creatorId" = u."id";

ALTER TABLE "Event"
ADD CONSTRAINT "Event_ownerClanId_fkey"
FOREIGN KEY ("ownerClanId") REFERENCES "Clan"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;

CREATE INDEX "User_clanId_externalNicknameKey_idx"
ON "User"("clanId", "externalNicknameKey");

CREATE UNIQUE INDEX "User_external_unique_nickname_per_clan_idx"
ON "User"("clanId", "externalNicknameKey")
WHERE "status" = 'EXTERNAL' AND "deletedAt" IS NULL;

CREATE INDEX "Event_ownerClanId_idx" ON "Event"("ownerClanId");
