const test = require('node:test');
const assert = require('node:assert/strict');

const { notionIntegrationService } = require('../dist/services/notionIntegration.service.js');
const { prisma } = require('../dist/index.js');

const finishedEvent = {
  id: 'event-1',
  name: 'Operación Martillo',
  scheduledDate: new Date('2026-03-16T20:00:00.000Z'),
  status: 'FINISHED',
};

const clanSummary = (clanId, total = 1) => ({
  clanId,
  total,
  created: total,
  updated: 0,
  failed: 0,
  results: [],
  mission: {
    pageId: `mission-${clanId}`,
    status: 'created',
  },
});

test.after(async () => {
  await prisma.$disconnect();
});

test('triggerAutoSyncIfEnabled sincroniza cada clan AUTO de forma aislada y no corta por un fallo', async (t) => {
  const originalFindUnique = prisma.event.findUnique;
  const originalGetSyncableSnapshotClanIds = notionIntegrationService.getSyncableSnapshotClanIds;
  const originalSyncClanEventParticipations = notionIntegrationService.syncClanEventParticipations;

  const syncAttempts = [];

  prisma.event.findUnique = async () => finishedEvent;
  notionIntegrationService.getSyncableSnapshotClanIds = async (eventId, syncMode) => {
    assert.equal(eventId, 'event-1');
    assert.equal(syncMode, 'AUTO');
    return ['clan-a', 'clan-b'];
  };
  notionIntegrationService.syncClanEventParticipations = async (event, clanId) => {
    syncAttempts.push({ eventId: event.id, clanId });
    if (clanId === 'clan-a') {
      throw new Error('notion unavailable');
    }
    return clanSummary(clanId);
  };

  t.after(() => {
    prisma.event.findUnique = originalFindUnique;
    notionIntegrationService.getSyncableSnapshotClanIds = originalGetSyncableSnapshotClanIds;
    notionIntegrationService.syncClanEventParticipations = originalSyncClanEventParticipations;
  });

  await assert.doesNotReject(() =>
    notionIntegrationService.triggerAutoSyncIfEnabled('event-1')
  );
  assert.deepEqual(syncAttempts, [
    { eventId: 'event-1', clanId: 'clan-a' },
    { eventId: 'event-1', clanId: 'clan-b' },
  ]);
});

test('syncEventParticipations ejecutado por líder solo usa la integración de su clan', async (t) => {
  const originalEventFindUnique = prisma.event.findUnique;
  const originalUserFindUnique = prisma.user.findUnique;
  const originalAuditLogCreate = prisma.auditLog.create;
  const originalSyncClanEventParticipations = notionIntegrationService.syncClanEventParticipations;

  const syncedClanIds = [];
  const auditEntries = [];

  prisma.event.findUnique = async () => finishedEvent;
  prisma.user.findUnique = async () => ({ role: 'CLAN_LEADER', clanId: 'clan-b' });
  prisma.auditLog.create = async (args) => {
    auditEntries.push(args.data);
    return args.data;
  };
  notionIntegrationService.syncClanEventParticipations = async (event, clanId) => {
    syncedClanIds.push(clanId);
    return clanSummary(clanId, 2);
  };

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.user.findUnique = originalUserFindUnique;
    prisma.auditLog.create = originalAuditLogCreate;
    notionIntegrationService.syncClanEventParticipations = originalSyncClanEventParticipations;
  });

  const summary = await notionIntegrationService.syncEventParticipations('event-1', 'leader-b');

  assert.deepEqual(syncedClanIds, ['clan-b']);
  assert.equal(summary.total, 2);
  assert.equal(summary.created, 2);
  assert.deepEqual(summary.clans.map((clan) => clan.clanId), ['clan-b']);
  assert.deepEqual(JSON.parse(auditEntries[0].details).clanIds, ['clan-b']);
});

test('syncEventParticipations ejecutado por admin agrupa solo clanes con integración habilitada', async (t) => {
  const originalEventFindUnique = prisma.event.findUnique;
  const originalUserFindUnique = prisma.user.findUnique;
  const originalAuditLogCreate = prisma.auditLog.create;
  const originalGetSyncableSnapshotClanIds = notionIntegrationService.getSyncableSnapshotClanIds;
  const originalSyncClanEventParticipations = notionIntegrationService.syncClanEventParticipations;

  const syncedClanIds = [];

  prisma.event.findUnique = async () => finishedEvent;
  prisma.user.findUnique = async () => ({ role: 'ADMIN', clanId: null });
  prisma.auditLog.create = async (args) => args.data;
  notionIntegrationService.getSyncableSnapshotClanIds = async (eventId, syncMode) => {
    assert.equal(eventId, 'event-1');
    assert.equal(syncMode, undefined);
    return ['clan-a', 'clan-b'];
  };
  notionIntegrationService.syncClanEventParticipations = async (event, clanId) => {
    syncedClanIds.push(clanId);
    return clanSummary(clanId);
  };

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.user.findUnique = originalUserFindUnique;
    prisma.auditLog.create = originalAuditLogCreate;
    notionIntegrationService.getSyncableSnapshotClanIds = originalGetSyncableSnapshotClanIds;
    notionIntegrationService.syncClanEventParticipations = originalSyncClanEventParticipations;
  });

  const summary = await notionIntegrationService.syncEventParticipations('event-1', 'admin-1');

  assert.deepEqual(syncedClanIds, ['clan-a', 'clan-b']);
  assert.equal(summary.total, 2);
  assert.equal(summary.created, 2);
  assert.deepEqual(summary.clans.map((clan) => clan.clanId), ['clan-a', 'clan-b']);
});
