const test = require('node:test');
const assert = require('node:assert/strict');

const { participationSnapshotService } = require('../dist/services/participationSnapshot.service.js');

test('upsertEventSnapshots conserva snapshots aislados por clan participante', async () => {
  const deleteManyCalls = [];
  const upsertCalls = [];

  const tx = {
    event: {
      findUnique: async () => ({
        id: 'event-1',
        name: 'Operación Martillo',
        scheduledDate: new Date('2026-03-16T20:00:00.000Z'),
      }),
    },
    attendance: {
      findMany: async () => [
        {
          userId: 'user-valid',
          slotId: 'slot-1',
          status: 'PRESENT',
          user: {
            id: 'user-valid',
            nickname: 'Tutu',
            clanId: 'clan-bear',
            status: 'ACTIVE',
            deletedAt: null,
          },
        },
        {
          userId: 'user-external',
          slotId: null,
          status: 'PRESENT',
          user: {
            id: 'user-external',
            nickname: 'Invitado',
            clanId: null,
            status: 'EXTERNAL',
            deletedAt: null,
          },
        },
        {
          userId: 'user-other-clan',
          slotId: 'slot-2',
          status: 'NO_SHOW',
          user: {
            id: 'user-other-clan',
            nickname: 'Aliado',
            clanId: 'clan-ally',
            status: 'ACTIVE',
            deletedAt: null,
          },
        },
        {
          userId: 'user-inactive',
          slotId: 'slot-3',
          status: 'PRESENT',
          user: {
            id: 'user-inactive',
            nickname: 'Suspendido',
            clanId: 'clan-ally',
            status: 'BANNED',
            deletedAt: null,
          },
        },
        {
          userId: 'user-archived',
          slotId: 'slot-4',
          status: 'PRESENT',
          user: {
            id: 'user-archived',
            nickname: 'Archivado',
            clanId: 'clan-ally',
            status: 'ACTIVE',
            deletedAt: new Date('2026-03-01T00:00:00.000Z'),
          },
        },
      ],
    },
    slot: {
      findMany: async () => [
        {
          id: 'slot-1',
          role: 'Líder de Escuadra',
          squad: {
            name: 'Alpha',
          },
        },
        {
          id: 'slot-2',
          role: 'Médico',
          squad: {
            name: 'Bravo',
          },
        },
      ],
    },
    participationSnapshot: {
      deleteMany: async (args) => {
        deleteManyCalls.push(args);
        return { count: 0 };
      },
      upsert: async (args) => {
        upsertCalls.push(args);
        return args;
      },
    },
  };

  const result = await participationSnapshotService.upsertEventSnapshots(tx, 'event-1');

  assert.equal(result.clanId, null);
  assert.deepEqual(result.clanIds, ['clan-bear', 'clan-ally']);
  assert.equal(result.eligibleSnapshotCount, 2);
  assert.deepEqual(result.snapshotsByClan, [
    { clanId: 'clan-bear', eligibleSnapshotCount: 1 },
    { clanId: 'clan-ally', eligibleSnapshotCount: 1 },
  ]);
  assert.equal(deleteManyCalls.length, 3);
  assert.deepEqual(deleteManyCalls[0], {
    where: {
      eventId: 'event-1',
      clanId: {
        notIn: ['clan-bear', 'clan-ally'],
      },
    },
  });
  assert.deepEqual(deleteManyCalls[1], {
    where: {
      clanId: 'clan-bear',
      eventId: 'event-1',
      userId: {
        notIn: ['user-valid'],
      },
    },
  });
  assert.deepEqual(deleteManyCalls[2], {
    where: {
      clanId: 'clan-ally',
      eventId: 'event-1',
      userId: {
        notIn: ['user-other-clan'],
      },
    },
  });

  assert.equal(upsertCalls.length, 2);
  assert.deepEqual(upsertCalls[0].where, {
    clanId_eventId_userId: {
      clanId: 'clan-bear',
      eventId: 'event-1',
      userId: 'user-valid',
    },
  });
  assert.equal(upsertCalls[0].create.userNickname, 'Tutu');
  assert.equal(upsertCalls[0].create.slotRole, 'Líder de Escuadra');
  assert.equal(upsertCalls[0].create.squadName, 'Alpha');
  assert.equal(upsertCalls[0].create.exportedToNotion, false);
  assert.deepEqual(upsertCalls[1].where, {
    clanId_eventId_userId: {
      clanId: 'clan-ally',
      eventId: 'event-1',
      userId: 'user-other-clan',
    },
  });
  assert.equal(upsertCalls[1].create.userNickname, 'Aliado');
  assert.equal(upsertCalls[1].create.slotRole, 'Médico');
  assert.equal(upsertCalls[1].create.squadName, 'Bravo');
});
