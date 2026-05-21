const test = require('node:test');
const assert = require('node:assert/strict');

const { prisma } = require('../dist/index.js');
const { dataHygieneService } = require('../dist/services/dataHygiene.service.js');

const archivedDate = new Date('2026-03-01T00:00:00.000Z');

const operationalSlot = {
  id: 'slot-operational-1',
  role: 'Fusilero',
  userId: 'archived-user',
  squad: {
    name: 'Alpha',
    event: {
      id: 'event-active',
      name: 'Evento activo',
      status: 'REGISTRATION_OPEN',
    },
  },
  user: {
    id: 'archived-user',
    nickname: 'Archivado',
    status: 'ACTIVE',
    deletedAt: archivedDate,
  },
};

const historicalSlot = {
  id: 'slot-historical-1',
  role: 'Medico',
  userId: 'archived-user',
  squad: {
    name: 'Bravo',
    event: {
      id: 'event-finished',
      name: 'Evento finalizado',
      status: 'FINISHED',
    },
  },
  user: {
    id: 'archived-user',
    nickname: 'Archivado',
    status: 'ACTIVE',
    deletedAt: archivedDate,
  },
};

const stubReportQueries = (t, overrides = {}) => {
  const originalSlotFindMany = prisma.slot.findMany;
  const originalAttendanceFindMany = prisma.attendance.findMany;
  const originalSnapshotFindMany = prisma.participationSnapshot.findMany;
  const originalAbsenceFindMany = prisma.absence.findMany;

  prisma.slot.findMany = async (args) => {
    if (args.where.squad.event.status?.in?.includes('FINISHED')) {
      return overrides.historicalSlots || [historicalSlot];
    }
    return overrides.operationalSlots || [operationalSlot];
  };
  prisma.attendance.findMany = async () =>
    overrides.historicalAttendances || [
      {
        id: 'attendance-historical-1',
        eventId: 'event-finished',
        event: { name: 'Evento finalizado' },
        userId: 'archived-user',
        user: {
          nickname: 'Archivado',
          status: 'ACTIVE',
          deletedAt: archivedDate,
        },
      },
    ];
  prisma.participationSnapshot.findMany = async () =>
    overrides.snapshots || [
      {
        id: 'snapshot-1',
        eventId: 'event-finished',
        userId: 'archived-user',
        userNickname: 'Archivado',
        user: { deletedAt: archivedDate },
      },
    ];
  prisma.absence.findMany = async () =>
    overrides.absences || [
      {
        id: 'absence-1',
        eventId: 'event-active',
        event: { name: 'Evento activo', status: 'REGISTRATION_OPEN' },
        userId: 'archived-user',
        user: { nickname: 'Archivado', deletedAt: archivedDate },
      },
    ];

  t.after(() => {
    prisma.slot.findMany = originalSlotFindMany;
    prisma.attendance.findMany = originalAttendanceFindMany;
    prisma.participationSnapshot.findMany = originalSnapshotFindMany;
    prisma.absence.findMany = originalAbsenceFindMany;
  });
};

test.after(async () => {
  await prisma.$disconnect();
});

test('data hygiene reporta operativo a reparar e historico a conservar', async (t) => {
  stubReportQueries(t);

  const report = await dataHygieneService.buildReport();

  assert.equal(report.counts.operationalSlotsToFree, 1);
  assert.equal(report.counts.finishedHistoricalSlots, 1);
  assert.equal(report.counts.finishedHistoricalAttendances, 1);
  assert.equal(report.counts.snapshotsWithArchivedUsers, 1);
  assert.equal(report.counts.futureAbsencesWithArchivedUsers, 1);
  assert.equal(report.items.operationalSlotsToFree[0].slotId, 'slot-operational-1');
  assert.equal(report.items.finishedHistoricalSlots[0].slotId, 'slot-historical-1');
});

test('data hygiene repair sin apply no escribe datos', async (t) => {
  stubReportQueries(t);
  const originalTransaction = prisma.$transaction;
  let transactionCalls = 0;

  prisma.$transaction = async () => {
    transactionCalls += 1;
    throw new Error('No debe abrir transaccion en dry-run');
  };

  t.after(() => {
    prisma.$transaction = originalTransaction;
  });

  const result = await dataHygieneService.repair();

  assert.equal(result.applied, false);
  assert.equal(result.mode, 'dry-run');
  assert.equal(transactionCalls, 0);
  assert.deepEqual(result.plannedActions.freeOperationalSlotIds, ['slot-operational-1']);
  assert.deepEqual(result.plannedActions.preservedHistoricalSlotIds, ['slot-historical-1']);
});

test('data hygiene repair con apply limpia solo datos operativos y derivados', async (t) => {
  stubReportQueries(t);
  const originalTransaction = prisma.$transaction;
  const calls = [];

  prisma.$transaction = async (callback) =>
    callback({
      slot: {
        updateMany: async (args) => {
          calls.push(['slot.updateMany', args]);
          return { count: args.where.id.in.length };
        },
      },
      participationSnapshot: {
        deleteMany: async (args) => {
          calls.push(['participationSnapshot.deleteMany', args]);
          return { count: args.where.id.in.length };
        },
      },
      absence: {
        deleteMany: async (args) => {
          calls.push(['absence.deleteMany', args]);
          return { count: args.where.id.in.length };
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
    prisma.$transaction = originalTransaction;
  });

  const result = await dataHygieneService.repair({ apply: true });

  assert.equal(result.applied, true);
  assert.deepEqual(calls[0], [
    'slot.updateMany',
    {
      where: { id: { in: ['slot-operational-1'] } },
      data: { userId: null, status: 'FREE' },
    },
  ]);
  assert.deepEqual(calls[1], [
    'participationSnapshot.deleteMany',
    { where: { id: { in: ['snapshot-1'] } } },
  ]);
  assert.deepEqual(calls[2], [
    'absence.deleteMany',
    { where: { id: { in: ['absence-1'] } } },
  ]);
  assert.equal(calls[3][0], 'auditLog.create');
  assert.match(calls[3][1].data.details, /slot-historical-1/);
  assert.equal(result.appliedActions.freedOperationalSlots, 1);
});
