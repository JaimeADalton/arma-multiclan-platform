const test = require('node:test');
const assert = require('node:assert/strict');

const { userService } = require('../dist/services/user.service.js');
const { prisma } = require('../dist/index.js');

test.after(async () => {
  await prisma.$disconnect();
});

test('createExternalUser impide duplicados por nickname normalizado en el mismo clan', async (t) => {
  const originalClanFindUnique = prisma.clan.findUnique;
  const originalUserFindFirst = prisma.user.findFirst;

  prisma.clan.findUnique = async () => ({ id: 'clan-1' });
  prisma.user.findFirst = async ({ where }) => ({
    id: 'external-1',
    nickname: 'Foo Bar',
    whereSnapshot: where,
  });

  t.after(() => {
    prisma.clan.findUnique = originalClanFindUnique;
    prisma.user.findFirst = originalUserFindFirst;
  });

  await assert.rejects(
    () => userService.createExternalUser('  foo   bar  ', 'clan-1', 'admin-1'),
    /Ya existe un miembro externo/
  );
});

test('createExternalUser guarda externalNicknameKey normalizado y permite mismo nombre en otro clan', async (t) => {
  const originalClanFindUnique = prisma.clan.findUnique;
  const originalUserFindFirst = prisma.user.findFirst;
  const originalUserFindUnique = prisma.user.findUnique;
  const originalUserCreate = prisma.user.create;
  const originalAuditCreate = prisma.auditLog.create;

  let createdPayload = null;

  prisma.clan.findUnique = async ({ where }) => ({ id: where.id });
  prisma.user.findFirst = async () => null;
  prisma.user.create = async (args) => {
    createdPayload = args;
    return {
      id: 'external-2',
      nickname: args.data.nickname,
      clanId: args.data.clanId,
      status: 'EXTERNAL',
      clan: { id: args.data.clanId, name: 'Clan', tag: 'CLN', avatarUrl: null },
    };
  };
  prisma.user.findUnique = async () => ({
    id: 'external-2',
    email: null,
    password: null,
    nickname: createdPayload.data.nickname,
    timezone: 'Europe/Madrid',
    mustCreateClanOnboarding: false,
    role: 'USER',
    status: 'EXTERNAL',
    clanId: createdPayload.data.clanId,
    discordId: null,
    discordUsername: null,
    avatarUrl: null,
    blockedUntil: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    clan: {
      id: createdPayload.data.clanId,
      name: 'Clan',
      tag: 'CLN',
      avatarUrl: null,
      primaryGameId: 'game-1',
      primaryGame: {
        id: 'game-1',
        slug: 'arma-reforger',
        name: 'Arma Reforger',
        status: 'ACTIVE',
        supportsModsetHtml: false,
        identityMode: 'MANUAL',
        identityLabel: 'Identificador de Reforger',
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    gameIdentities: [],
    permissionOverrides: [],
  });
  prisma.auditLog.create = async () => ({ id: 'audit-1' });

  t.after(() => {
    prisma.clan.findUnique = originalClanFindUnique;
    prisma.user.findFirst = originalUserFindFirst;
    prisma.user.findUnique = originalUserFindUnique;
    prisma.user.create = originalUserCreate;
    prisma.auditLog.create = originalAuditCreate;
  });

  const result = await userService.createExternalUser('  Foo   Bar  ', 'clan-2', 'admin-1');

  assert.equal(result.clanId, 'clan-2');
  assert.equal(createdPayload.data.nickname, 'Foo   Bar'.replace(/\s+/g, ' ').trim());
  assert.equal(createdPayload.data.externalNicknameKey, 'foo bar');
});

test('deleteUser libera slots y ausencias operativas sin tocar historico finalizado', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalTransaction = prisma.$transaction;
  const calls = [];

  prisma.user.findUnique = async () => ({
    id: 'external-3',
    nickname: 'Archivado',
    role: 'USER',
    clanId: 'clan-1',
    status: 'EXTERNAL',
  });

  prisma.$transaction = async (callback) =>
    callback({
      slot: {
        findMany: async (args) => {
          calls.push(['slot.findMany', args]);
          return [{ id: 'slot-active-1' }];
        },
        updateMany: async (args) => {
          calls.push(['slot.updateMany', args]);
          return { count: 1 };
        },
      },
      absence: {
        findMany: async (args) => {
          calls.push(['absence.findMany', args]);
          return [{ id: 'absence-active-1' }];
        },
        deleteMany: async (args) => {
          calls.push(['absence.deleteMany', args]);
          return { count: 1 };
        },
      },
      user: {
        delete: async (args) => {
          calls.push(['user.delete', args]);
          return { id: 'external-3' };
        },
      },
      auditLog: {
        create: async (args) => {
          calls.push(['auditLog.create', args]);
          return { id: 'audit-1' };
        },
      },
    });

  t.after(() => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.$transaction = originalTransaction;
  });

  await userService.deleteUser('external-3', {
    id: 'admin-1',
    role: 'ADMIN',
    clanId: null,
    permissions: ['user.delete'],
  });

  assert.deepEqual(calls[0][1].where.squad.event.status, {
    notIn: ['FINISHED', 'ATTENDANCE_CLOSED'],
  });
  assert.deepEqual(calls[1][1].where.event.status, {
    notIn: ['FINISHED', 'ATTENDANCE_CLOSED'],
  });
  assert.deepEqual(calls[2], [
    'slot.updateMany',
    {
      where: { id: { in: ['slot-active-1'] } },
      data: { userId: null, status: 'FREE' },
    },
  ]);
  assert.deepEqual(calls[3], [
    'absence.deleteMany',
    { where: { id: { in: ['absence-active-1'] } } },
  ]);
  assert.equal(calls[4][0], 'user.delete');
  assert.match(calls[5][1].data.details, /slot-active-1/);
});
