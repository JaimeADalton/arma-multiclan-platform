import { EventStatus, SlotStatus, UserStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { EVENT_TERMINAL_STATUSES } from '../utils/eventLifecycle';

const INELIGIBLE_OPERATIONAL_USER_STATUSES = [
  UserStatus.BLOCKED,
  UserStatus.BANNED,
  UserStatus.PENDING,
  UserStatus.INACTIVE,
];

type HygieneSlotItem = {
  slotId: string;
  slotRole: string;
  eventId: string;
  eventName: string;
  eventStatus: EventStatus;
  squadName: string;
  userId: string | null;
  userNickname: string | null;
  userStatus: UserStatus | null;
  userDeletedAt: Date | null;
};

type HygieneAttendanceItem = {
  attendanceId: string;
  eventId: string;
  eventName: string;
  userId: string;
  userNickname: string;
  userStatus: UserStatus;
  userDeletedAt: Date | null;
};

type HygieneSnapshotItem = {
  snapshotId: string;
  eventId: string;
  userId: string;
  userNickname: string;
  userDeletedAt: Date | null;
};

type HygieneAbsenceItem = {
  absenceId: string;
  eventId: string;
  eventName: string;
  eventStatus: EventStatus;
  userId: string;
  userNickname: string;
  userDeletedAt: Date | null;
};

type HygieneSlotRecord = {
  id: string;
  role: string;
  userId: string | null;
  squad: {
    name: string;
    event: {
      id: string;
      name: string;
      status: EventStatus;
    };
  };
  user: {
    id: string;
    nickname: string;
    status: UserStatus;
    deletedAt: Date | null;
  } | null;
};

type HygieneAttendanceRecord = {
  id: string;
  eventId: string;
  event: { name: string };
  userId: string;
  user: {
    nickname: string;
    status: UserStatus;
    deletedAt: Date | null;
  };
};

type HygieneAbsenceRecord = {
  id: string;
  eventId: string;
  event: {
    name: string;
    status: EventStatus;
  };
  userId: string;
  user: {
    nickname: string;
    deletedAt: Date | null;
  };
};

type HygieneReport = {
  generatedAt: string;
  counts: {
    slotsWithArchivedOrIneligibleUsers: number;
    operationalSlotsToFree: number;
    finishedHistoricalSlots: number;
    finishedHistoricalAttendances: number;
    snapshotsWithArchivedUsers: number;
    futureAbsencesWithArchivedUsers: number;
  };
  items: {
    operationalSlotsToFree: HygieneSlotItem[];
    finishedHistoricalSlots: HygieneSlotItem[];
    finishedHistoricalAttendances: HygieneAttendanceItem[];
    snapshotsWithArchivedUsers: HygieneSnapshotItem[];
    futureAbsencesWithArchivedUsers: HygieneAbsenceItem[];
  };
};

class DataHygieneService {
  async buildReport(): Promise<HygieneReport> {
    const [
      operationalSlotsToFree,
      finishedHistoricalSlots,
      finishedHistoricalAttendances,
      snapshotsWithArchivedUsers,
      futureAbsencesWithArchivedUsers,
    ] = await Promise.all([
      this.findOperationalSlotsToFree(),
      this.findFinishedHistoricalSlots(),
      this.findFinishedHistoricalAttendances(),
      this.findSnapshotsWithArchivedUsers(),
      this.findFutureAbsencesWithArchivedUsers(),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      counts: {
        slotsWithArchivedOrIneligibleUsers:
          operationalSlotsToFree.length + finishedHistoricalSlots.length,
        operationalSlotsToFree: operationalSlotsToFree.length,
        finishedHistoricalSlots: finishedHistoricalSlots.length,
        finishedHistoricalAttendances: finishedHistoricalAttendances.length,
        snapshotsWithArchivedUsers: snapshotsWithArchivedUsers.length,
        futureAbsencesWithArchivedUsers: futureAbsencesWithArchivedUsers.length,
      },
      items: {
        operationalSlotsToFree,
        finishedHistoricalSlots,
        finishedHistoricalAttendances,
        snapshotsWithArchivedUsers,
        futureAbsencesWithArchivedUsers,
      },
    };
  }

  async repair(options: { apply?: boolean; actorId?: string | null } = {}) {
    const apply = Boolean(options.apply);
    const report = await this.buildReport();
    const plannedActions = {
      freeOperationalSlotIds: report.items.operationalSlotsToFree.map((slot) => slot.slotId),
      deleteSnapshotIds: report.items.snapshotsWithArchivedUsers.map(
        (snapshot) => snapshot.snapshotId
      ),
      deleteFutureAbsenceIds: report.items.futureAbsencesWithArchivedUsers.map(
        (absence) => absence.absenceId
      ),
      preservedHistoricalAttendanceIds: report.items.finishedHistoricalAttendances.map(
        (attendance) => attendance.attendanceId
      ),
      preservedHistoricalSlotIds: report.items.finishedHistoricalSlots.map(
        (slot) => slot.slotId
      ),
    };

    if (!apply) {
      return {
        mode: 'dry-run',
        applied: false,
        report,
        plannedActions,
      };
    }

    const appliedActions = await prisma.$transaction(async (tx) => {
      const freedSlots = plannedActions.freeOperationalSlotIds.length
        ? await tx.slot.updateMany({
            where: {
              id: {
                in: plannedActions.freeOperationalSlotIds,
              },
            },
            data: {
              userId: null,
              status: SlotStatus.FREE,
            },
          })
        : { count: 0 };

      const deletedSnapshots = plannedActions.deleteSnapshotIds.length
        ? await tx.participationSnapshot.deleteMany({
            where: {
              id: {
                in: plannedActions.deleteSnapshotIds,
              },
            },
          })
        : { count: 0 };

      const deletedFutureAbsences = plannedActions.deleteFutureAbsenceIds.length
        ? await tx.absence.deleteMany({
            where: {
              id: {
                in: plannedActions.deleteFutureAbsenceIds,
              },
            },
          })
        : { count: 0 };

      const changed =
        freedSlots.count + deletedSnapshots.count + deletedFutureAbsences.count > 0;

      if (changed) {
        await tx.auditLog.create({
          data: {
            action: 'DATA_HYGIENE_REPAIR',
            entity: 'System',
            entityId: 'data-hygiene',
            userId: options.actorId ?? null,
            details: JSON.stringify({
              counts: {
                freedOperationalSlots: freedSlots.count,
                deletedArchivedSnapshots: deletedSnapshots.count,
                deletedFutureAbsences: deletedFutureAbsences.count,
                preservedHistoricalSlots:
                  plannedActions.preservedHistoricalSlotIds.length,
                preservedHistoricalAttendances:
                  plannedActions.preservedHistoricalAttendanceIds.length,
              },
              plannedActions,
            }),
          },
        });
      }

      return {
        freedOperationalSlots: freedSlots.count,
        deletedArchivedSnapshots: deletedSnapshots.count,
        deletedFutureAbsences: deletedFutureAbsences.count,
        auditLogged: changed,
      };
    });

    return {
      mode: 'apply',
      applied: true,
      report,
      plannedActions,
      appliedActions,
    };
  }

  private async findOperationalSlotsToFree(): Promise<HygieneSlotItem[]> {
    const slots = await prisma.slot.findMany({
      where: {
        deletedAt: null,
        status: SlotStatus.OCCUPIED,
        userId: { not: null },
        squad: {
          deletedAt: null,
          event: {
            status: {
              notIn: EVENT_TERMINAL_STATUSES,
            },
          },
        },
        user: {
          is: {
            OR: [
              { deletedAt: { not: null } },
              { status: { in: INELIGIBLE_OPERATIONAL_USER_STATUSES } },
            ],
          },
        },
      },
      select: {
        id: true,
        role: true,
        userId: true,
        squad: {
          select: {
            name: true,
            event: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            nickname: true,
            status: true,
            deletedAt: true,
          },
        },
      },
      orderBy: {
        order: 'asc',
      },
    });

    return (slots as HygieneSlotRecord[]).map((slot) => this.mapSlotItem(slot));
  }

  private async findFinishedHistoricalSlots(): Promise<HygieneSlotItem[]> {
    const slots = await prisma.slot.findMany({
      where: {
        deletedAt: null,
        status: SlotStatus.OCCUPIED,
        userId: { not: null },
        squad: {
          deletedAt: null,
          event: {
            status: {
              in: EVENT_TERMINAL_STATUSES,
            },
          },
        },
        user: {
          is: {
            deletedAt: { not: null },
          },
        },
      },
      select: {
        id: true,
        role: true,
        userId: true,
        squad: {
          select: {
            name: true,
            event: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            nickname: true,
            status: true,
            deletedAt: true,
          },
        },
      },
      orderBy: {
        order: 'asc',
      },
    });

    return (slots as HygieneSlotRecord[]).map((slot) => this.mapSlotItem(slot));
  }

  private async findFinishedHistoricalAttendances(): Promise<HygieneAttendanceItem[]> {
    const attendances = await prisma.attendance.findMany({
      where: {
        event: {
          status: {
            in: EVENT_TERMINAL_STATUSES,
          },
        },
        user: {
          deletedAt: { not: null },
        },
      },
      select: {
        id: true,
        eventId: true,
        event: {
          select: {
            name: true,
          },
        },
        userId: true,
        user: {
          select: {
            nickname: true,
            status: true,
            deletedAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return (attendances as HygieneAttendanceRecord[]).map((attendance) => ({
      attendanceId: attendance.id,
      eventId: attendance.eventId,
      eventName: attendance.event.name,
      userId: attendance.userId,
      userNickname: attendance.user.nickname,
      userStatus: attendance.user.status,
      userDeletedAt: attendance.user.deletedAt,
    }));
  }

  private async findSnapshotsWithArchivedUsers(): Promise<HygieneSnapshotItem[]> {
    const snapshots = await prisma.participationSnapshot.findMany({
      where: {
        user: {
          deletedAt: { not: null },
        },
      },
      select: {
        id: true,
        eventId: true,
        userId: true,
        userNickname: true,
        user: {
          select: {
            deletedAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return snapshots.map((snapshot) => ({
      snapshotId: snapshot.id,
      eventId: snapshot.eventId,
      userId: snapshot.userId,
      userNickname: snapshot.userNickname,
      userDeletedAt: snapshot.user.deletedAt,
    }));
  }

  private async findFutureAbsencesWithArchivedUsers(): Promise<HygieneAbsenceItem[]> {
    const absences = await prisma.absence.findMany({
      where: {
        event: {
          status: {
            notIn: EVENT_TERMINAL_STATUSES,
          },
        },
        user: {
          deletedAt: { not: null },
        },
      },
      select: {
        id: true,
        eventId: true,
        event: {
          select: {
            name: true,
            status: true,
          },
        },
        userId: true,
        user: {
          select: {
            nickname: true,
            deletedAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return (absences as HygieneAbsenceRecord[]).map((absence) => ({
      absenceId: absence.id,
      eventId: absence.eventId,
      eventName: absence.event.name,
      eventStatus: absence.event.status,
      userId: absence.userId,
      userNickname: absence.user.nickname,
      userDeletedAt: absence.user.deletedAt,
    }));
  }

  private mapSlotItem(slot: HygieneSlotRecord): HygieneSlotItem {
    return {
      slotId: slot.id,
      slotRole: slot.role,
      eventId: slot.squad.event.id,
      eventName: slot.squad.event.name,
      eventStatus: slot.squad.event.status,
      squadName: slot.squad.name,
      userId: slot.userId,
      userNickname: slot.user?.nickname ?? null,
      userStatus: slot.user?.status ?? null,
      userDeletedAt: slot.user?.deletedAt ?? null,
    };
  }
}

export const dataHygieneService = new DataHygieneService();
