const test = require('node:test');
const assert = require('node:assert/strict');

const { app, prisma } = require('../dist/index.js');
const { generateToken } = require('../dist/utils/jwt.js');
const { attendanceService } = require('../dist/services/attendance.service.js');
const { notionIntegrationService } = require('../dist/services/notionIntegration.service.js');
const { startTestServer } = require('./helpers/http.js');

const tokenFor = (userId, role = 'CLAN_LEADER', clanId = 'clan-a') =>
  generateToken({ userId, role, clanId });

const authUser = (overrides = {}) => ({
  id: overrides.id || 'leader-a',
  email: overrides.email || 'leader@example.com',
  nickname: overrides.nickname || 'Leader',
  timezone: 'Europe/Madrid',
  mustCreateClanOnboarding: false,
  role: overrides.role || 'CLAN_LEADER',
  status: overrides.status || 'ACTIVE',
  clanId: overrides.clanId === undefined ? 'clan-a' : overrides.clanId,
  discordId: null,
  permissionOverrides: overrides.permissionOverrides || [],
});

const user = (id, clanId, nickname = id) => ({
  id,
  nickname,
  clanId,
  avatarUrl: null,
  clan: { id: clanId, name: clanId, tag: clanId.toUpperCase() },
});

const finishedEvent = (overrides = {}) => {
  const userA = user('user-a', 'clan-a', 'Alpha');
  const userB = user('user-b', 'clan-b', 'Bravo');
  const userC = user('user-c', 'clan-c', 'Charlie');

  return {
    id: 'event-1',
    status: 'FINISHED',
    visibility: 'PRIVATE',
    ownerClanId: 'clan-a',
    ownerClan: { notionIntegration: null },
    creator: { clanId: 'clan-a' },
    squads: [
      {
        name: 'Alpha',
        slots: [{ id: 'slot-a', role: 'Fusilero', user: userA }],
      },
      {
        name: 'Bravo',
        slots: [{ id: 'slot-b', role: 'Médico', user: userB }],
      },
      {
        name: 'Charlie',
        slots: [{ id: 'slot-c', role: 'Líder', user: userC }],
      },
    ],
    absences: [],
    attendances: [
      {
        id: 'attendance-a',
        userId: 'user-a',
        eventId: 'event-1',
        slotId: 'slot-a',
        status: 'PRESENT',
        note: null,
        markedBy: 'leader-a',
        createdAt: new Date('2026-05-01T20:00:00.000Z'),
        updatedAt: new Date('2026-05-01T20:00:00.000Z'),
        user: userA,
      },
    ],
    ...overrides,
  };
};

const attendanceAccessEvent = (overrides = {}) => ({
  visibility: 'PRIVATE',
  ownerClanId: 'clan-a',
  invitedClans: [],
  squads: [],
  attendances: [],
  ...overrides,
});

const stubArchivedAttendanceQueries = (t, overrides = {}) => {
  const originalAttendanceFindMany = prisma.attendance.findMany;
  const originalSlotFindMany = prisma.slot.findMany;

  prisma.attendance.findMany = async () => overrides.attendances || [];
  prisma.slot.findMany = async () => overrides.slots || [];

  t.after(() => {
    prisma.attendance.findMany = originalAttendanceFindMany;
    prisma.slot.findMany = originalSlotFindMany;
  });
};

test.after(async () => {
  await prisma.$disconnect();
});

test('getEventAttendance permite a un clan invitado ver solo sus miembros aunque otro clan ya haya guardado', async (t) => {
  stubArchivedAttendanceQueries(t);
  const originalEventFindUnique = prisma.event.findUnique;
  const originalIntegrationFindUnique = prisma.clanNotionIntegration.findUnique;
  prisma.event.findUnique = async () => finishedEvent();
  prisma.clanNotionIntegration.findUnique = async () => null;

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.clanNotionIntegration.findUnique = originalIntegrationFindUnique;
  });

  const result = await attendanceService.getEventAttendance(
    'event-1',
    'CLAN_LEADER',
    'clan-b'
  );

  assert.deepEqual(result.attendances.map((attendance) => attendance.userId), []);
  assert.deepEqual(result.prePopulated.map((attendance) => attendance.userId), ['user-b']);
  assert.equal(result.summary.total, 1);
});

test('getEventAttendance limita al clan organizador a sus propios miembros', async (t) => {
  stubArchivedAttendanceQueries(t);
  const originalEventFindUnique = prisma.event.findUnique;
  const originalIntegrationFindUnique = prisma.clanNotionIntegration.findUnique;
  prisma.event.findUnique = async () => finishedEvent();
  prisma.clanNotionIntegration.findUnique = async () => null;

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.clanNotionIntegration.findUnique = originalIntegrationFindUnique;
  });

  const result = await attendanceService.getEventAttendance(
    'event-1',
    'CLAN_LEADER',
    'clan-a'
  );

  assert.deepEqual(result.attendances.map((attendance) => attendance.userId), ['user-a']);
  assert.deepEqual(result.prePopulated.map((attendance) => attendance.userId), []);
  assert.equal(result.summary.total, 1);
});

test('getEventAttendance permite a admin ver registros guardados y slots pendientes de todos los clanes', async (t) => {
  stubArchivedAttendanceQueries(t);
  const originalEventFindUnique = prisma.event.findUnique;
  const originalIntegrationFindMany = prisma.clanNotionIntegration.findMany;
  prisma.event.findUnique = async () => finishedEvent();
  prisma.clanNotionIntegration.findMany = async () => [];

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.clanNotionIntegration.findMany = originalIntegrationFindMany;
  });

  const result = await attendanceService.getEventAttendance('event-1', 'ADMIN', null);

  assert.deepEqual(result.attendances.map((attendance) => attendance.userId), ['user-a']);
  assert.deepEqual(result.prePopulated.map((attendance) => attendance.userId), [
    'user-b',
    'user-c',
  ]);
  assert.equal(result.summary.total, 3);
});

test('getEventAttendance usa la integración Notion del clan solicitante', async (t) => {
  stubArchivedAttendanceQueries(t);
  const originalEventFindUnique = prisma.event.findUnique;
  const originalIntegrationFindUnique = prisma.clanNotionIntegration.findUnique;

  prisma.event.findUnique = async () => finishedEvent();
  prisma.clanNotionIntegration.findUnique = async (args) => {
    assert.deepEqual(args.where, { clanId: 'clan-b' });
    return { enabled: true, syncMode: 'MANUAL' };
  };

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.clanNotionIntegration.findUnique = originalIntegrationFindUnique;
  });

  const result = await attendanceService.getEventAttendance(
    'event-1',
    'CLAN_LEADER',
    'clan-b'
  );

  assert.deepEqual(result.notionIntegration, { enabled: true, syncMode: 'MANUAL' });
});

test('getEventAttendance pide solo slots y asistencias de usuarios no archivados', async (t) => {
  stubArchivedAttendanceQueries(t);
  const originalEventFindUnique = prisma.event.findUnique;
  const originalIntegrationFindUnique = prisma.clanNotionIntegration.findUnique;
  let findUniqueArgs = null;

  prisma.event.findUnique = async (args) => {
    findUniqueArgs = args;
    return finishedEvent();
  };
  prisma.clanNotionIntegration.findUnique = async () => null;

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.clanNotionIntegration.findUnique = originalIntegrationFindUnique;
  });

  await attendanceService.getEventAttendance('event-1', 'CLAN_LEADER', 'clan-b');

  assert.deepEqual(findUniqueArgs.include.squads.include.slots.where.user, {
    is: {
      deletedAt: null,
    },
  });
  assert.deepEqual(findUniqueArgs.include.attendances.where.user, {
    deletedAt: null,
  });
  assert.deepEqual(findUniqueArgs.include.absences.where.user, {
    deletedAt: null,
  });
});

test('getEventAttendance agrega Notion para admin solo desde clanes visibles en asistencia', async (t) => {
  stubArchivedAttendanceQueries(t);
  const originalEventFindUnique = prisma.event.findUnique;
  const originalIntegrationFindMany = prisma.clanNotionIntegration.findMany;

  prisma.event.findUnique = async () => finishedEvent();
  prisma.clanNotionIntegration.findMany = async (args) => {
    assert.deepEqual(args.where, {
      clanId: {
        in: ['clan-a', 'clan-b', 'clan-c'],
      },
    });
    return [
      { enabled: false, syncMode: 'MANUAL' },
      { enabled: true, syncMode: 'AUTO' },
      { enabled: true, syncMode: 'MANUAL' },
    ];
  };

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.clanNotionIntegration.findMany = originalIntegrationFindMany;
  });

  const result = await attendanceService.getEventAttendance('event-1', 'ADMIN', null);

  assert.deepEqual(result.notionIntegration, { enabled: true, syncMode: 'MANUAL' });
});

test('getEventAttendance devuelve participantes archivados como historico de solo lectura', async (t) => {
  const archivedUser = {
    id: 'archived-a',
    nickname: 'Archivado',
    clanId: 'clan-a',
    avatarUrl: null,
    status: 'EXTERNAL',
    deletedAt: new Date('2026-03-01T00:00:00.000Z'),
    clan: { id: 'clan-a', name: 'clan-a', tag: 'A' },
  };
  const originalEventFindUnique = prisma.event.findUnique;
  const originalAttendanceFindMany = prisma.attendance.findMany;
  const originalSlotFindMany = prisma.slot.findMany;
  const originalIntegrationFindUnique = prisma.clanNotionIntegration.findUnique;
  let archivedAttendanceArgs = null;
  let archivedSlotArgs = null;

  prisma.event.findUnique = async () => finishedEvent({ squads: [], attendances: [] });
  prisma.attendance.findMany = async (args) => {
    archivedAttendanceArgs = args;
    return [
      {
        id: 'attendance-archived',
        userId: 'archived-a',
        eventId: 'event-1',
        slotId: 'slot-archived',
        status: 'PRESENT',
        note: 'Historico',
        markedBy: 'leader-a',
        createdAt: new Date('2026-05-01T20:00:00.000Z'),
        updatedAt: new Date('2026-05-01T20:00:00.000Z'),
        user: archivedUser,
      },
    ];
  };
  prisma.slot.findMany = async (args) => {
    archivedSlotArgs = args;
    return [
      {
        id: 'slot-archived',
        role: 'Fusilero',
        order: 1,
        status: 'OCCUPIED',
        userId: 'archived-a',
        user: archivedUser,
        squad: { name: 'Alpha' },
      },
    ];
  };
  prisma.clanNotionIntegration.findUnique = async () => null;

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.attendance.findMany = originalAttendanceFindMany;
    prisma.slot.findMany = originalSlotFindMany;
    prisma.clanNotionIntegration.findUnique = originalIntegrationFindUnique;
  });

  const result = await attendanceService.getEventAttendance(
    'event-1',
    'CLAN_LEADER',
    'clan-a'
  );

  assert.deepEqual(result.attendances, []);
  assert.deepEqual(result.prePopulated, []);
  assert.equal(result.archivedRows.length, 1);
  assert.equal(result.archivedRows[0].userId, 'archived-a');
  assert.equal(result.archivedRows[0].readOnly, true);
  assert.equal(result.archivedRows[0].status, 'PRESENT');
  assert.equal(result.archivedRows[0].squadName, 'Alpha');
  assert.deepEqual(archivedAttendanceArgs.where.user, {
    deletedAt: { not: null },
    clanId: 'clan-a',
  });
  assert.deepEqual(archivedSlotArgs.where.user, {
    is: {
      deletedAt: { not: null },
      clanId: 'clan-a',
    },
  });
});

test('saveEventAttendance rechaza usuarios inexistentes', async (t) => {
  const originalEventFindUnique = prisma.event.findUnique;
  const originalUserFindMany = prisma.user.findMany;
  const originalTransaction = prisma.$transaction;

  prisma.event.findUnique = async () => ({ id: 'event-1', status: 'FINISHED' });
  prisma.user.findMany = async () => [];
  prisma.$transaction = async () => {
    throw new Error('No debe guardar asistencia');
  };

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.user.findMany = originalUserFindMany;
    prisma.$transaction = originalTransaction;
  });

  await assert.rejects(
    () =>
      attendanceService.saveEventAttendance(
        'event-1',
        [{ userId: 'missing-user', status: 'PRESENT' }],
        'leader-a',
        'CLAN_LEADER',
        'clan-a'
      ),
    /no existen/i
  );
});

test('saveEventAttendance rechaza que un líder guarde usuarios de otro clan', async (t) => {
  const originalEventFindUnique = prisma.event.findUnique;
  const originalUserFindMany = prisma.user.findMany;
  const originalTransaction = prisma.$transaction;

  prisma.event.findUnique = async () => ({ id: 'event-1', status: 'FINISHED' });
  prisma.user.findMany = async () => [{ id: 'user-b', clanId: 'clan-b' }];
  prisma.$transaction = async () => {
    throw new Error('No debe guardar asistencia');
  };

  t.after(() => {
    prisma.event.findUnique = originalEventFindUnique;
    prisma.user.findMany = originalUserFindMany;
    prisma.$transaction = originalTransaction;
  });

  await assert.rejects(
    () =>
      attendanceService.saveEventAttendance(
        'event-1',
        [{ userId: 'user-b', status: 'PRESENT' }],
        'leader-a',
        'CLAN_LEADER',
        'clan-a'
      ),
    /miembros de tu clan/i
  );
});

test('GET attendance permite a líder de clan invitado en evento privado', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalEventFindFirst = prisma.event.findFirst;
  const originalGetEventAttendance = attendanceService.getEventAttendance;
  let serviceArgs = null;

  prisma.user.findUnique = async () => authUser({ id: 'leader-b', clanId: 'clan-b' });
  prisma.event.findFirst = async () =>
    attendanceAccessEvent({ invitedClans: [{ clanId: 'clan-b' }] });
  attendanceService.getEventAttendance = async (...args) => {
    serviceArgs = args;
    return {
      attendances: [],
      prePopulated: [],
      summary: null,
      notionIntegration: { enabled: false, syncMode: 'MANUAL' },
    };
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.event.findFirst = originalEventFindFirst;
    attendanceService.getEventAttendance = originalGetEventAttendance;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/events/event-1/attendance`, {
    headers: {
      Cookie: `token=${tokenFor('leader-b', 'CLAN_LEADER', 'clan-b')}`,
    },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(serviceArgs, ['event-1', 'CLAN_LEADER', 'clan-b']);
});

test('GET attendance rechaza líder sin relación con evento privado', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalEventFindFirst = prisma.event.findFirst;
  const originalGetEventAttendance = attendanceService.getEventAttendance;
  let serviceCalls = 0;

  prisma.user.findUnique = async () => authUser({ id: 'leader-x', clanId: 'clan-x' });
  prisma.event.findFirst = async () => attendanceAccessEvent();
  attendanceService.getEventAttendance = async () => {
    serviceCalls += 1;
    return {};
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.event.findFirst = originalEventFindFirst;
    attendanceService.getEventAttendance = originalGetEventAttendance;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/events/event-1/attendance`, {
    headers: {
      Cookie: `token=${tokenFor('leader-x', 'CLAN_LEADER', 'clan-x')}`,
    },
  });

  assert.equal(response.status, 403);
  assert.equal(serviceCalls, 0);
});

test('GET attendance permite evento público finalizado a líder con clan', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalEventFindFirst = prisma.event.findFirst;
  const originalGetEventAttendance = attendanceService.getEventAttendance;

  prisma.user.findUnique = async () => authUser({ id: 'leader-b', clanId: 'clan-b' });
  prisma.event.findFirst = async () => attendanceAccessEvent({ visibility: 'PUBLIC' });
  attendanceService.getEventAttendance = async () => ({
    attendances: [],
    prePopulated: [],
    summary: null,
    notionIntegration: { enabled: false, syncMode: 'MANUAL' },
  });

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.event.findFirst = originalEventFindFirst;
    attendanceService.getEventAttendance = originalGetEventAttendance;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/events/event-1/attendance`, {
    headers: {
      Cookie: `token=${tokenFor('leader-b', 'CLAN_LEADER', 'clan-b')}`,
    },
  });

  assert.equal(response.status, 200);
});

test('POST notion sync permite a líder participante y ejecuta solo como ese actor', async (t) => {
  const originalUserFindUnique = prisma.user.findUnique;
  const originalEventFindFirst = prisma.event.findFirst;
  const originalSyncEventParticipations = notionIntegrationService.syncEventParticipations;
  let serviceArgs = null;

  prisma.user.findUnique = async () => authUser({ id: 'leader-b', clanId: 'clan-b' });
  prisma.event.findFirst = async () =>
    attendanceAccessEvent({
      squads: [
        {
          reservedForClanId: null,
          slots: [
            {
              user: {
                clanId: 'clan-b',
              },
            },
          ],
        },
      ],
    });
  notionIntegrationService.syncEventParticipations = async (...args) => {
    serviceArgs = args;
    return {
      total: 1,
      created: 1,
      updated: 0,
      failed: 0,
      results: [],
      clans: [{ clanId: 'clan-b', total: 1, created: 1, updated: 0, failed: 0 }],
    };
  };

  const http = await startTestServer(app);

  t.after(async () => {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.event.findFirst = originalEventFindFirst;
    notionIntegrationService.syncEventParticipations = originalSyncEventParticipations;
    await http.close();
  });

  const response = await fetch(`${http.baseUrl}/api/events/event-1/notion/sync`, {
    method: 'POST',
    headers: {
      Cookie: `token=${tokenFor('leader-b', 'CLAN_LEADER', 'clan-b')}`,
    },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(serviceArgs, ['event-1', 'leader-b']);
});
