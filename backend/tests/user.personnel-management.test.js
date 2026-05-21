const test = require('node:test');
const assert = require('node:assert/strict');

const { userService } = require('../dist/services/user.service.js');
const { prisma } = require('../dist/index.js');
const { comparePassword } = require('../dist/utils/password.js');

test.after(async () => {
  await prisma.$disconnect();
});

const makeUserResponse = (overrides = {}) => ({
  id: overrides.id || 'user-1',
  email: overrides.email ?? null,
  password: overrides.password ?? null,
  nickname: overrides.nickname || 'Operador',
  timezone: 'Europe/Madrid',
  mustCreateClanOnboarding: false,
  role: overrides.role || 'USER',
  status: overrides.status || 'EXTERNAL',
  clanId: overrides.clanId || 'clan-1',
  discordId: null,
  discordUsername: null,
  avatarUrl: null,
  blockedUntil: null,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  clan: {
    id: overrides.clanId || 'clan-1',
    name: 'Clan',
    tag: 'CLN',
    avatarUrl: null,
    primaryGameId: 'game-reforger',
    primaryGame: {
      id: 'game-reforger',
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

test('createPersonnelUser de recruiter crea miembro externo en su propio clan e identidad verificada', async (t) => {
  const originalClanFindUnique = prisma.clan.findUnique;
  const originalUserFindFirst = prisma.user.findFirst;
  const originalUserFindUnique = prisma.user.findUnique;
  const originalTransaction = prisma.$transaction;
  const calls = [];

  prisma.clan.findUnique = async () => ({ id: 'clan-1' });
  prisma.user.findFirst = async () => null;
  prisma.user.findUnique = async () => makeUserResponse({ id: 'created-1', clanId: 'clan-1' });
  prisma.$transaction = async (callback) =>
    callback({
      user: {
        create: async (args) => {
          calls.push(['user.create', args]);
          return { id: 'created-1' };
        },
      },
      clan: {
        findUnique: async () => ({
          id: 'clan-1',
          primaryGame: {
            id: 'game-reforger',
            identityMode: 'MANUAL',
            identityLabel: 'Identificador de Reforger',
          },
        }),
      },
      gameIdentity: {
        upsert: async (args) => {
          calls.push(['gameIdentity.upsert', args]);
          return { id: 'identity-1' };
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
    prisma.clan.findUnique = originalClanFindUnique;
    prisma.user.findFirst = originalUserFindFirst;
    prisma.user.findUnique = originalUserFindUnique;
    prisma.$transaction = originalTransaction;
  });

  const result = await userService.createPersonnelUser(
    {
      nickname: '  Cabo   Ruiz  ',
      clanId: 'clan-2',
      identityValue: 'REF-123',
    },
    {
      id: 'recruiter-1',
      role: 'RECRUITER',
      clanId: 'clan-1',
      permissions: ['user.personnel.manage'],
    }
  );

  assert.equal(result.user.id, 'created-1');
  assert.equal(result.temporaryPassword, undefined);
  assert.equal(calls[0][1].data.clanId, 'clan-1');
  assert.equal(calls[0][1].data.status, 'EXTERNAL');
  assert.equal(calls[0][1].data.externalNicknameKey, 'cabo ruiz');
  assert.equal(calls[1][1].create.status, 'VERIFIED');
  assert.equal(calls[1][1].create.value, 'REF-123');
  assert.equal(calls[1][1].create.verifiedBy, 'recruiter-1');
});

test('createPersonnelUser con contraseña temporal crea usuario activo y hash válido', async (t) => {
  const originalClanFindUnique = prisma.clan.findUnique;
  const originalUserFindFirst = prisma.user.findFirst;
  const originalUserFindUnique = prisma.user.findUnique;
  const originalTransaction = prisma.$transaction;
  let createdPayload = null;

  prisma.clan.findUnique = async () => ({ id: 'clan-1' });
  prisma.user.findFirst = async () => null;
  prisma.user.findUnique = async () =>
    makeUserResponse({
      id: 'created-2',
      email: 'operador@example.com',
      password: createdPayload.data.password,
      status: 'ACTIVE',
    });
  prisma.$transaction = async (callback) =>
    callback({
      user: {
        create: async (args) => {
          createdPayload = args;
          return { id: 'created-2' };
        },
      },
      clan: {
        findUnique: async () => ({
          id: 'clan-1',
          primaryGame: {
            id: 'game-reforger',
            identityMode: 'MANUAL',
            identityLabel: 'Identificador de Reforger',
          },
        }),
      },
      gameIdentity: {
        upsert: async () => ({ id: 'identity-1' }),
      },
      auditLog: {
        create: async () => ({ id: 'audit-1' }),
      },
    });

  t.after(() => {
    prisma.clan.findUnique = originalClanFindUnique;
    prisma.user.findFirst = originalUserFindFirst;
    prisma.user.findUnique = originalUserFindUnique;
    prisma.$transaction = originalTransaction;
  });

  const result = await userService.createPersonnelUser(
    {
      nickname: 'Operador Login',
      clanId: 'clan-1',
      email: 'Operador@Example.com',
      generateTemporaryPassword: true,
    },
    {
      id: 'admin-1',
      role: 'ADMIN',
      clanId: null,
      permissions: ['user.personnel.manage'],
    }
  );

  assert.equal(createdPayload.data.status, 'ACTIVE');
  assert.equal(createdPayload.data.externalNicknameKey, null);
  assert.equal(createdPayload.data.email, 'operador@example.com');
  assert.equal(result.user.hasPassword, true);
  assert.ok(result.temporaryPassword);
  assert.equal(await comparePassword(result.temporaryPassword, createdPayload.data.password), true);
});

test('updatePersonnelUser rechaza gestión de usuarios de otro clan para no-admin', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;

  prisma.user.findUnique = async () => ({
    id: 'target-1',
    role: 'USER',
    clanId: 'clan-2',
    status: 'ACTIVE',
    deletedAt: null,
  });

  t.after(() => {
    prisma.user.findUnique = originalUserFindUnique;
  });

  await assert.rejects(
    () =>
      userService.updatePersonnelUser(
        'target-1',
        { identityValue: 'REF-999' },
        {
          id: 'recruiter-1',
          role: 'RECRUITER',
          clanId: 'clan-1',
          permissions: ['user.personnel.manage'],
        }
      ),
    /propio clan/
  );
});

test('updatePersonnelUser permite limpiar identidad del juego principal', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalTransaction = prisma.$transaction;
  const calls = [];

  prisma.user.findUnique = async () =>
    makeUserResponse({ id: 'target-2', clanId: 'clan-1', status: 'ACTIVE' });
  prisma.$transaction = async (callback) =>
    callback({
      user: {
        update: async (args) => {
          calls.push(['user.update', args]);
          return { id: 'target-2' };
        },
      },
      clan: {
        findUnique: async () => ({
          id: 'clan-1',
          primaryGame: {
            id: 'game-reforger',
            identityMode: 'MANUAL',
            identityLabel: 'Identificador de Reforger',
          },
        }),
      },
      gameIdentity: {
        deleteMany: async (args) => {
          calls.push(['gameIdentity.deleteMany', args]);
          return { count: 1 };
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

  await userService.updatePersonnelUser(
    'target-2',
    { identityValue: null },
    {
      id: 'leader-1',
      role: 'CLAN_LEADER',
      clanId: 'clan-1',
      permissions: ['user.personnel.manage'],
    }
  );

  assert.deepEqual(calls[0], [
    'gameIdentity.deleteMany',
    {
      where: {
        userId: 'target-2',
        gameId: 'game-reforger',
      },
    },
  ]);
  assert.equal(calls[1][1].data.action, 'USER_IDENTITY_CLEARED');
});

test('generatePersonnelPassword exige email y rechaza bloqueados', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;

  prisma.user.findUnique = async () => ({
    id: 'target-3',
    role: 'USER',
    clanId: 'clan-1',
    status: 'BLOCKED',
    deletedAt: null,
  });

  t.after(() => {
    prisma.user.findUnique = originalUserFindUnique;
  });

  await assert.rejects(
    () =>
      userService.generatePersonnelPassword('target-3', {
        id: 'leader-1',
        role: 'CLAN_LEADER',
        clanId: 'clan-1',
        permissions: ['user.personnel.manage'],
      }),
    /bloqueados/
  );
});
