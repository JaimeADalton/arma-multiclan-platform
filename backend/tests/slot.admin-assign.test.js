const test = require('node:test');
const assert = require('node:assert/strict');

const { slotController } = require('../dist/controllers/slot.controller.js');
const { slotService } = require('../dist/services/slot.service.js');
const { prisma } = require('../dist/index.js');

const createMockResponse = () => {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  return response;
};

test.after(async () => {
  await prisma.$disconnect();
});

test('adminAssignSlot permite a roles de clan gestionar eventos de su ownerClanId', async (t) => {
  const originalSlotFindUnique = prisma.slot.findUnique;
  const originalUserFindUnique = prisma.user.findUnique;
  const originalAdminAssignSlot = slotService.adminAssignSlot;

  prisma.slot.findUnique = async () => ({
    squad: {
      event: {
        ownerClanId: 'clan-1',
      },
    },
  });
  prisma.user.findUnique = async () => ({
    clanId: 'clan-1',
  });
  slotService.adminAssignSlot = async () => ({ id: 'slot-1', userId: 'user-1' });

  t.after(() => {
    prisma.slot.findUnique = originalSlotFindUnique;
    prisma.user.findUnique = originalUserFindUnique;
    slotService.adminAssignSlot = originalAdminAssignSlot;
  });

  const req = {
    params: { id: 'slot-1' },
    body: { userId: 'user-1' },
    user: {
      id: 'ops-1',
      role: 'OPERATIONS_OFFICER',
      clanId: 'clan-1',
      permissions: ['slot.manage'],
    },
  };
  const res = createMockResponse();

  await slotController.adminAssignSlot(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.slot.id, 'slot-1');
});

test('adminAssignSlot permite a un clan invitado gestionar una escuadra reservada para su clan', async (t) => {
  const originalSlotFindUnique = prisma.slot.findUnique;
  const originalUserFindUnique = prisma.user.findUnique;
  const originalAdminAssignSlot = slotService.adminAssignSlot;

  prisma.slot.findUnique = async () => ({
    squad: {
      reservedForClanId: 'clan-2',
      event: {
        visibility: 'PRIVATE',
        ownerClanId: 'clan-1',
        invitedClans: [{ clanId: 'clan-2' }],
      },
    },
  });
  prisma.user.findUnique = async () => ({
    clanId: 'clan-2',
  });
  slotService.adminAssignSlot = async () => ({ id: 'slot-2', userId: 'user-2' });

  t.after(() => {
    prisma.slot.findUnique = originalSlotFindUnique;
    prisma.user.findUnique = originalUserFindUnique;
    slotService.adminAssignSlot = originalAdminAssignSlot;
  });

  const req = {
    params: { id: 'slot-2' },
    body: { userId: 'user-2' },
    user: {
      id: 'leader-2',
      role: 'CLAN_LEADER',
      clanId: 'clan-2',
      permissions: ['slot.manage'],
    },
  };
  const res = createMockResponse();

  await slotController.adminAssignSlot(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.slot.id, 'slot-2');
});

test('adminAssignSlot rechaza recruiter sin permiso slot.manage', async (t) => {
  const originalAdminAssignSlot = slotService.adminAssignSlot;
  let adminAssignCalls = 0;

  slotService.adminAssignSlot = async () => {
    adminAssignCalls += 1;
    return { id: 'slot-3', userId: 'user-3' };
  };

  t.after(() => {
    slotService.adminAssignSlot = originalAdminAssignSlot;
  });

  const req = {
    params: { id: 'slot-3' },
    body: { userId: 'user-3' },
    user: {
      id: 'recruiter-1',
      role: 'RECRUITER',
      clanId: 'clan-1',
      permissions: ['user.view', 'user.status.manage', 'user.external.create'],
    },
  };
  const res = createMockResponse();

  await slotController.adminAssignSlot(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
  assert.equal(adminAssignCalls, 0);
});

test('adminAssignSlot devuelve conflicto cuando el slot ya está ocupado', async (t) => {
  const originalAdminAssignSlot = slotService.adminAssignSlot;

  slotService.adminAssignSlot = async () => {
    throw new Error('El slot ya está ocupado');
  };

  t.after(() => {
    slotService.adminAssignSlot = originalAdminAssignSlot;
  });

  const req = {
    params: { id: 'slot-occupied' },
    body: { userId: 'user-1' },
    user: {
      id: 'admin-1',
      role: 'ADMIN',
      clanId: null,
      permissions: ['slot.manage'],
    },
  };
  const res = createMockResponse();

  await slotController.adminAssignSlot(req, res);

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.success, false);
  assert.match(res.body.message, /ocupado/i);
});

test('assignSlot devuelve no encontrado cuando el servicio no encuentra el slot', async (t) => {
  const originalAssignSlot = slotService.assignSlot;

  slotService.assignSlot = async () => {
    throw new Error('Slot no encontrado');
  };

  t.after(() => {
    slotService.assignSlot = originalAssignSlot;
  });

  const req = {
    params: { id: 'missing-slot' },
    body: {},
    user: {
      id: 'user-1',
      role: 'USER',
      clanId: 'clan-1',
      permissions: [],
    },
  };
  const res = createMockResponse();

  await slotController.assignSlot(req, res);

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.success, false);
  assert.match(res.body.message, /no encontrado/i);
});

test('adminUnassignSlot sanea un slot libre sin devolver error', async (t) => {
  const originalSlotFindUnique = prisma.slot.findUnique;
  const originalAdminUnassignSlot = slotService.adminUnassignSlot;

  prisma.slot.findUnique = async () => ({
    userId: null,
    user: null,
    squad: {
      event: {
        ownerClanId: 'clan-1',
      },
    },
  });
  slotService.adminUnassignSlot = async () => ({ id: 'slot-1', userId: null, status: 'FREE' });

  t.after(() => {
    prisma.slot.findUnique = originalSlotFindUnique;
    slotService.adminUnassignSlot = originalAdminUnassignSlot;
  });

  const req = {
    params: { id: 'slot-1' },
    user: {
      id: 'leader-1',
      role: 'CLAN_LEADER',
      clanId: 'clan-1',
      permissions: ['slot.manage'],
    },
  };
  const res = createMockResponse();

  await slotController.adminUnassignSlot(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.slot.status, 'FREE');
});

test('adminUnassignSlot permite a un clan invitado quitar miembros de su escuadra reservada', async (t) => {
  const originalSlotFindUnique = prisma.slot.findUnique;
  const originalAdminUnassignSlot = slotService.adminUnassignSlot;

  prisma.slot.findUnique = async () => ({
    userId: 'user-2',
    user: { id: 'user-2', clanId: 'clan-2' },
    squad: {
      reservedForClanId: 'clan-2',
      event: {
        visibility: 'PRIVATE',
        ownerClanId: 'clan-1',
        invitedClans: [{ clanId: 'clan-2' }],
      },
    },
  });
  slotService.adminUnassignSlot = async () => ({ id: 'slot-2', userId: null, status: 'FREE' });

  t.after(() => {
    prisma.slot.findUnique = originalSlotFindUnique;
    slotService.adminUnassignSlot = originalAdminUnassignSlot;
  });

  const req = {
    params: { id: 'slot-2' },
    user: {
      id: 'ops-2',
      role: 'OPERATIONS_OFFICER',
      clanId: 'clan-2',
      permissions: ['slot.manage'],
    },
  };
  const res = createMockResponse();

  await slotController.adminUnassignSlot(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.slot.status, 'FREE');
});
