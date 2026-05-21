const test = require('node:test');
const assert = require('node:assert/strict');

const { app, prisma } = require('../dist/index.js');
const { generateToken } = require('../dist/utils/jwt.js');
const { eventService } = require('../dist/services/event.service.js');
const { slotService } = require('../dist/services/slot.service.js');
const { startTestServer } = require('./helpers/http.js');

const tokenFor = (userId, role = 'USER', clanId = 'clan-1') =>
  generateToken({ userId, role, clanId });

const authUser = (overrides = {}) => ({
  id: overrides.id || 'user-1',
  email: overrides.email || 'user@example.com',
  nickname: overrides.nickname || 'User',
  timezone: 'Europe/Madrid',
  mustCreateClanOnboarding: false,
  role: overrides.role || 'USER',
  status: overrides.status || 'ACTIVE',
  clanId: overrides.clanId === undefined ? 'clan-1' : overrides.clanId,
  discordId: null,
  permissionOverrides: overrides.permissionOverrides || [],
});

test.after(async () => {
  await prisma.$disconnect();
});

test('authenticate rechaza una cookie previa si el usuario ahora está bloqueado', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => authUser({ id: 'blocked-1', status: 'BLOCKED' });

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/auth/me`, {
    headers: {
      Cookie: `token=${tokenFor('blocked-1')}`,
    },
  });
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.success, false);
  assert.match(body.message, /bloqueado/i);
});

test('un usuario bloqueado con sesión previa no puede ocupar slots', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalAssignSlot = slotService.assignSlot;
  let assignCalls = 0;

  prisma.user.findUnique = async () => authUser({ id: 'blocked-1', status: 'BLOCKED' });
  slotService.assignSlot = async () => {
    assignCalls += 1;
    return { id: 'slot-1' };
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    slotService.assignSlot = originalAssignSlot;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/slots/slot-1/assign`, {
    method: 'POST',
    headers: {
      Cookie: `token=${tokenFor('blocked-1')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  assert.equal(response.status, 403);
  assert.equal(assignCalls, 0);
});

test('assignSlot sin body usa el usuario autenticado y no devuelve 500', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalAssignSlot = slotService.assignSlot;
  let assignArgs = null;

  prisma.user.findUnique = async () => authUser({ id: 'user-1' });
  slotService.assignSlot = async (...args) => {
    assignArgs = args;
    return { id: args[0], userId: args[1], status: 'OCCUPIED' };
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    slotService.assignSlot = originalAssignSlot;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/slots/slot-1/assign`, {
    method: 'POST',
    headers: {
      Cookie: `token=${tokenFor('user-1')}`,
    },
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.deepEqual(assignArgs.slice(0, 3), ['slot-1', 'user-1', 'user-1']);
});

test('un usuario normal no puede generar share token de un evento privado ajeno', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalEventFindFirst = prisma.event.findFirst;
  const originalGenerateShareToken = eventService.generateShareToken;
  let shareTokenCalls = 0;

  prisma.user.findUnique = async () => authUser({ id: 'user-1', role: 'USER', clanId: 'clan-2' });
  prisma.event.findFirst = async () => ({ ownerClanId: 'clan-1' });
  eventService.generateShareToken = async () => {
    shareTokenCalls += 1;
    return 'token';
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.event.findFirst = originalEventFindFirst;
    eventService.generateShareToken = originalGenerateShareToken;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/events/event-1/share-token`, {
    method: 'POST',
    headers: {
      Cookie: `token=${tokenFor('user-1', 'USER', 'clan-2')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  assert.equal(response.status, 403);
  assert.equal(shareTokenCalls, 0);
});

test('un líder de otro clan no puede clonar una plantilla privada ajena', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalEventFindUnique = prisma.event.findUnique;

  prisma.user.findUnique = async () => ({ clanId: 'clan-2', role: 'CLAN_LEADER' });
  prisma.event.findUnique = async () => ({
    id: 'event-1',
    gameId: 'game-1',
    timezone: 'Europe/Madrid',
    visibility: 'PRIVATE',
    ownerClanId: 'clan-1',
    invitedClans: [],
    squads: [],
  });

  t.after(() => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.event.findUnique = originalEventFindUnique;
  });

  await assert.rejects(
    () =>
      eventService.createEventFromTemplate({
        templateEventId: 'event-1',
        name: 'Copia no autorizada',
        scheduledDate: new Date(Date.now() + 86400000),
        creatorId: 'leader-2',
      }),
    /No tienes permisos/
  );
});

test('un líder de clan no puede bloquear a un administrador', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalUpdateStatus = prisma.user.update;
  let updateCalls = 0;

  prisma.user.findUnique = async ({ where }) => {
    if (where.id === 'leader-1') {
      return authUser({ id: 'leader-1', role: 'CLAN_LEADER', clanId: 'clan-1' });
    }

    return {
      id: 'admin-1',
      role: 'ADMIN',
      clanId: 'clan-1',
    };
  };
  prisma.user.update = async () => {
    updateCalls += 1;
    return {};
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.user.update = originalUpdateStatus;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/users/admin-1/status`, {
    method: 'PUT',
    headers: {
      Cookie: `token=${tokenFor('leader-1', 'CLAN_LEADER', 'clan-1')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ status: 'BLOCKED' }),
  });
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.success, false);
  assert.equal(updateCalls, 0);
});

test('updateStatus rechaza estados que no existen en el enum', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalUserUpdate = prisma.user.update;
  let updateCalls = 0;

  prisma.user.findUnique = async ({ where }) => {
    if (where.id === 'admin-1') {
      return authUser({ id: 'admin-1', role: 'ADMIN', clanId: null });
    }

    return {
      id: 'user-1',
      role: 'USER',
      clanId: 'clan-1',
    };
  };
  prisma.user.update = async () => {
    updateCalls += 1;
    return {};
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.user.update = originalUserUpdate;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/users/user-1/status`, {
    method: 'PUT',
    headers: {
      Cookie: `token=${tokenFor('admin-1', 'ADMIN')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ status: 'DELETED' }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.message, 'Estado inválido');
  assert.equal(updateCalls, 0);
});

test('endpoints de listado devuelven 400 para filtros enum inválidos', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalUserFindMany = prisma.user.findMany;
  const originalEventFindMany = prisma.event.findMany;
  let userFindManyCalls = 0;
  let eventFindManyCalls = 0;

  prisma.user.findUnique = async () => authUser({ id: 'admin-1', role: 'ADMIN', clanId: null });
  prisma.user.findMany = async () => {
    userFindManyCalls += 1;
    return [];
  };
  prisma.event.findMany = async () => {
    eventFindManyCalls += 1;
    return [];
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.user.findMany = originalUserFindMany;
    prisma.event.findMany = originalEventFindMany;
    await http.close();
  });

  const headers = {
    Cookie: `token=${tokenFor('admin-1', 'ADMIN', null)}`,
  };

  const responses = await Promise.all([
    fetch(`${http.baseUrl}/api/users?status=ACTIVE,WRONG`, { headers }),
    fetch(`${http.baseUrl}/api/users?role=GODMODE`, { headers }),
    fetch(`${http.baseUrl}/api/events?status=ARCHIVED`, { headers }),
    fetch(`${http.baseUrl}/api/users/clan-change-requests?status=FULFILLED`, { headers }),
    fetch(`${http.baseUrl}/api/users/clan-creation-requests?status=ARCHIVED`, { headers }),
  ]);

  assert.deepEqual(
    responses.map((response) => response.status),
    [400, 400, 400, 400, 400]
  );
  assert.equal(userFindManyCalls, 0);
  assert.equal(eventFindManyCalls, 0);
});
