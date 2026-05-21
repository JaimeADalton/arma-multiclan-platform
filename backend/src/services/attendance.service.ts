import { prisma } from '../config/database';
import { logger } from '../utils/logger';
import { AttendanceStatus, NotionSyncMode, UserRole } from '@prisma/client';
import { participationSnapshotService } from './participationSnapshot.service';
import { notionIntegrationService } from './notionIntegration.service';
import { isAttendanceEditable, isEventFinishedLike } from '../utils/eventLifecycle';

type AttendanceUserSummary = {
  id: string;
  nickname: string;
  clanId: string | null;
  avatarUrl: string | null;
  status?: string;
  deletedAt?: Date | null;
  clan: { id: string; name: string; tag: string | null } | null;
};

type ArchivedAttendanceRow = {
  userId: string;
  user: AttendanceUserSummary;
  slotId: string | null;
  squadName: string | null;
  slotRole: string | null;
  status: AttendanceStatus | null;
  note: string | null;
  readOnly: true;
};

class AttendanceService {
  /**
   * Get attendance records for a finished event.
   * If records already exist, return them.
   * If not, pre-populate from occupied slots + existing absences.
   */
  async getEventAttendance(
    eventId: string,
    requesterRole: UserRole,
    requesterClanId: string | null
  ) {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        squads: {
          where: { deletedAt: null },
          include: {
            slots: {
              where: {
                status: 'OCCUPIED',
                deletedAt: null,
                user: {
                  is: {
                    deletedAt: null,
                  },
                },
              },
              include: {
                user: {
                  select: {
                    id: true,
                    nickname: true,
                    clanId: true,
                    avatarUrl: true,
                    clan: { select: { id: true, name: true, tag: true } },
                  },
                },
              },
            },
          },
          orderBy: { order: 'asc' },
        },
        absences: {
          where: {
            user: {
              deletedAt: null,
            },
          },
        },
        attendances: {
          where: {
            user: {
              deletedAt: null,
            },
          },
          include: {
            user: {
              select: {
                id: true,
                nickname: true,
                clanId: true,
                avatarUrl: true,
                clan: { select: { id: true, name: true, tag: true } },
              },
            },
          },
        },
      },
    });

    if (!event) throw new Error('Evento no encontrado');
    if (!isEventFinishedLike(event.status)) {
      throw new Error('Solo se puede ver la asistencia de eventos finalizados');
    }

    const isAdmin = requesterRole === UserRole.ADMIN;
    const isUserInRequesterScope = (user: { clanId: string | null }) =>
      isAdmin || Boolean(requesterClanId && user.clanId === requesterClanId);

    const scopedAttendances = event.attendances.filter((attendance) =>
      isUserInRequesterScope(attendance.user)
    );
    const attendanceUserIds = new Set(scopedAttendances.map((attendance) => attendance.userId));

    // Pre-populate from occupied slots + absence records not already saved.
    const absenceUserIds = new Set(event.absences.map((a) => a.userId));
    const prePopulated = [];

    for (const squad of event.squads) {
      for (const slot of squad.slots) {
        if (
          slot.user &&
          isUserInRequesterScope(slot.user) &&
          !attendanceUserIds.has(slot.user.id)
        ) {
          prePopulated.push({
            userId: slot.user.id,
            user: slot.user,
            slotId: slot.id,
            squadName: squad.name,
            slotRole: slot.role,
            status: absenceUserIds.has(slot.user.id) ? ('ABSENT_JUSTIFIED' as const) : ('PRESENT' as const),
            note: null,
          });
        }
      }
    }

    const summarySource = [...scopedAttendances, ...prePopulated];
    const scopedClanIds = Array.from(
      new Set(
        summarySource
          .map((entry) => entry.user.clanId)
          .filter((clanId): clanId is string => Boolean(clanId))
      )
    );

    const archivedRows = await this.getArchivedAttendanceRows(
      eventId,
      isAdmin,
      requesterClanId
    );

    const notionIntegration = await this.getScopedNotionIntegration(
      isAdmin,
      requesterClanId,
      scopedClanIds
    );

    return {
      attendances: scopedAttendances,
      prePopulated,
      archivedRows,
      summary: summarySource.length > 0 ? this.calculateSummary(summarySource) : null,
      notionIntegration,
    };
  }

  private async getArchivedAttendanceRows(
    eventId: string,
    isAdmin: boolean,
    requesterClanId: string | null
  ): Promise<ArchivedAttendanceRow[]> {
    const clanScope = !isAdmin && requesterClanId ? { clanId: requesterClanId } : {};

    if (!isAdmin && !requesterClanId) {
      return [];
    }

    const archivedAttendances = await prisma.attendance.findMany({
      where: {
        eventId,
        user: {
          deletedAt: { not: null },
          ...clanScope,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            nickname: true,
            clanId: true,
            avatarUrl: true,
            status: true,
            deletedAt: true,
            clan: { select: { id: true, name: true, tag: true } },
          },
        },
      },
    });

    const archivedSlots = await prisma.slot.findMany({
      where: {
        deletedAt: null,
        status: 'OCCUPIED',
        squad: {
          eventId,
          deletedAt: null,
        },
        user: {
          is: {
            deletedAt: { not: null },
            ...clanScope,
          },
        },
      },
      include: {
        user: {
          select: {
            id: true,
            nickname: true,
            clanId: true,
            avatarUrl: true,
            status: true,
            deletedAt: true,
            clan: { select: { id: true, name: true, tag: true } },
          },
        },
        squad: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        order: 'asc',
      },
    });

    const slotById = new Map(
      archivedSlots.map((slot) => [
        slot.id,
        {
          id: slot.id,
          role: slot.role,
          squadName: slot.squad.name,
          userId: slot.userId,
        },
      ])
    );

    const rowByUserId = new Map<string, ArchivedAttendanceRow>();

    for (const attendance of archivedAttendances) {
      const slot = attendance.slotId ? slotById.get(attendance.slotId) : null;
      rowByUserId.set(attendance.userId, {
        userId: attendance.userId,
        user: attendance.user,
        slotId: attendance.slotId ?? slot?.id ?? null,
        squadName: slot?.squadName ?? null,
        slotRole: slot?.role ?? null,
        status: attendance.status,
        note: attendance.note ?? null,
        readOnly: true,
      });
    }

    for (const slot of archivedSlots) {
      if (!slot.user || !slot.userId || rowByUserId.has(slot.userId)) {
        continue;
      }

      rowByUserId.set(slot.userId, {
        userId: slot.userId,
        user: slot.user,
        slotId: slot.id,
        squadName: slot.squad.name,
        slotRole: slot.role,
        status: null,
        note: null,
        readOnly: true,
      });
    }

    return Array.from(rowByUserId.values()).sort((a, b) => {
      const clanA = a.user.clan?.tag || a.user.clan?.name || '';
      const clanB = b.user.clan?.tag || b.user.clan?.name || '';
      return `${clanA}${a.user.nickname}`.localeCompare(`${clanB}${b.user.nickname}`);
    });
  }

  private async getScopedNotionIntegration(
    isAdmin: boolean,
    requesterClanId: string | null,
    scopedClanIds: string[]
  ) {
    if (!isAdmin) {
      const integration = requesterClanId
        ? await prisma.clanNotionIntegration.findUnique({
            where: { clanId: requesterClanId },
            select: {
              enabled: true,
              syncMode: true,
            },
          })
        : null;

      return {
        enabled: integration?.enabled ?? false,
        syncMode: integration?.syncMode ?? NotionSyncMode.MANUAL,
      };
    }

    const integrations = scopedClanIds.length
      ? await prisma.clanNotionIntegration.findMany({
          where: {
            clanId: {
              in: scopedClanIds,
            },
          },
          select: {
            enabled: true,
            syncMode: true,
          },
        })
      : [];

    return {
      enabled: integrations.some((integration) => integration.enabled),
      syncMode: integrations.some(
        (integration) => integration.enabled && integration.syncMode === NotionSyncMode.MANUAL
      )
        ? NotionSyncMode.MANUAL
        : NotionSyncMode.AUTO,
    };
  }

  /**
   * Bulk save/update attendance for a finished event.
   */
  async saveEventAttendance(
    eventId: string,
    entries: Array<{
      userId: string;
      status: AttendanceStatus;
      slotId?: string | null;
      note?: string;
    }>,
    markedBy: string,
    markerRole: UserRole,
    markerClanId: string | null
  ) {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        status: true,
        creator: {
          select: {
            clanId: true,
          },
        },
        ownerClanId: true,
      },
    });
    if (!event) throw new Error('Evento no encontrado');
    if (!isAttendanceEditable(event.status)) {
      throw new Error('Solo se puede registrar asistencia en eventos finalizados con asistencia abierta');
    }

    if (markerRole !== UserRole.ADMIN && !markerClanId) {
      throw new Error('Usuario sin clan asignado');
    }

    const userIds = Array.from(new Set(entries.map((e) => e.userId)));
    const users = await prisma.user.findMany({
      where: {
        id: { in: userIds },
        deletedAt: null,
      },
      select: { id: true, clanId: true },
    });
    const foundUserIds = new Set(users.map((user) => user.id));
    const missingUserIds = userIds.filter((userId) => !foundUserIds.has(userId));
    if (missingUserIds.length > 0) {
      throw new Error('Hay usuarios de asistencia que no existen');
    }

    // Cualquier rol de clan no-admin solo puede marcar miembros de su propio clan.
    if (markerRole !== UserRole.ADMIN) {
      const nonClanUsers = users.filter((u) => u.clanId !== markerClanId);
      if (nonClanUsers.length > 0) {
        throw new Error('Solo puedes marcar asistencia de miembros de tu clan');
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const savedAttendances = [];
      const noShowUserIds: string[] = [];

      for (const entry of entries) {
        const attendance = await tx.attendance.upsert({
          where: {
            userId_eventId: {
              userId: entry.userId,
              eventId,
            },
          },
          update: {
            status: entry.status,
            slotId: entry.slotId ?? null,
            note: entry.note ?? null,
            markedBy,
          },
          create: {
            userId: entry.userId,
            eventId,
            status: entry.status,
            slotId: entry.slotId ?? null,
            note: entry.note ?? null,
            markedBy,
          },
          include: {
            user: {
              select: {
                id: true,
                nickname: true,
                clanId: true,
                avatarUrl: true,
                clan: { select: { id: true, name: true, tag: true } },
              },
            },
          },
        });

        savedAttendances.push(attendance);

        if (entry.status === AttendanceStatus.NO_SHOW) {
          noShowUserIds.push(entry.userId);
        }
      }

      // Auto-block check for NO_SHOW users
      const blockedUsers: string[] = [];
      for (const userId of noShowUserIds) {
        const blocked = await this.checkAndAutoBlock(tx, userId, eventId);
        if (blocked) blockedUsers.push(userId);
      }

      // Audit log
      await tx.auditLog.create({
        data: {
          action: 'ATTENDANCE_RECORDED',
          entity: 'Event',
          entityId: eventId,
          userId: markedBy,
          eventId,
          details: JSON.stringify({
            entriesCount: entries.length,
            present: entries.filter((e) => e.status === 'PRESENT').length,
            noShow: entries.filter((e) => e.status === 'NO_SHOW').length,
            justifiedAbsent: entries.filter((e) => e.status === 'ABSENT_JUSTIFIED').length,
            blockedUsers,
          }),
        },
      });

      const snapshotResult = await participationSnapshotService.upsertEventSnapshots(tx, eventId);

      return {
        attendances: savedAttendances,
        blockedUsers,
        snapshotsGenerated: snapshotResult.eligibleSnapshotCount,
      };
    });

    await notionIntegrationService.triggerAutoSyncIfEnabled(eventId);

    logger.info('Attendance recorded', {
      eventId,
      markedBy,
      count: entries.length,
      blockedUsers: result.blockedUsers,
      snapshotsGenerated: result.snapshotsGenerated,
    });

    return {
      attendances: result.attendances,
      summary: this.calculateSummary(result.attendances),
      blockedUsers: result.blockedUsers,
      snapshotsGenerated: result.snapshotsGenerated,
    };
  }

  /**
   * Check if user has 3+ NO_SHOW in their last 10 attended events.
   * If so, set blockedUntil = now + 7 days.
   */
  private async checkAndAutoBlock(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    userId: string,
    currentEventId: string
  ): Promise<boolean> {
    const recentAttendances = await tx.attendance.findMany({
      where: { userId },
      include: {
        event: { select: { scheduledDate: true } },
      },
      orderBy: { event: { scheduledDate: 'desc' } },
      take: 10,
    });

    const noShowCount = recentAttendances.filter(
      (a) => a.status === AttendanceStatus.NO_SHOW
    ).length;

    if (noShowCount >= 3) {
      const blockedUntil = new Date();
      blockedUntil.setDate(blockedUntil.getDate() + 7);

      await tx.user.update({
        where: { id: userId },
        data: { blockedUntil },
      });

      await tx.auditLog.create({
        data: {
          action: 'USER_AUTO_BLOCKED',
          entity: 'User',
          entityId: userId,
          userId,
          details: JSON.stringify({
            reason: `${noShowCount} no-shows en últimos 10 eventos`,
            blockedUntil: blockedUntil.toISOString(),
            triggerEventId: currentEventId,
          }),
        },
      });

      logger.warn('User auto-blocked for no-shows', {
        userId,
        noShowCount,
        blockedUntil,
      });

      return true;
    }

    return false;
  }

  /**
   * Calculate reliability score for a user.
   * Formula: PRESENT / (PRESENT + NO_SHOW) * 100
   * Justified absences don't penalize.
   */
  async getUserReliability(userId: string) {
    const attendances = await prisma.attendance.findMany({
      where: { userId },
      select: { status: true },
    });

    const present = attendances.filter((a) => a.status === AttendanceStatus.PRESENT).length;
    const noShow = attendances.filter((a) => a.status === AttendanceStatus.NO_SHOW).length;
    const justifiedAbsent = attendances.filter(
      (a) => a.status === AttendanceStatus.ABSENT_JUSTIFIED
    ).length;
    const denominator = present + noShow;
    const score = denominator > 0 ? Math.round((present / denominator) * 100) : null;

    // Recent no-shows for last 10 events
    const recentAttendances = await prisma.attendance.findMany({
      where: { userId },
      include: { event: { select: { scheduledDate: true } } },
      orderBy: { event: { scheduledDate: 'desc' } },
      take: 10,
    });
    const recentNoShows = recentAttendances.filter(
      (a) => a.status === AttendanceStatus.NO_SHOW
    ).length;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { blockedUntil: true },
    });

    return {
      userId,
      totalEvents: attendances.length,
      present,
      noShow,
      justifiedAbsent,
      score,
      recentNoShows,
      blockedUntil: user?.blockedUntil || null,
    };
  }

  /**
   * Get reliability scores for multiple users (batch).
   */
  async getBulkReliability(userIds: string[]) {
    const attendances = await prisma.attendance.groupBy({
      by: ['userId', 'status'],
      where: { userId: { in: userIds } },
      _count: { status: true },
    });

    const map = new Map<string, { present: number; noShow: number; justified: number }>();
    for (const row of attendances) {
      if (!map.has(row.userId)) {
        map.set(row.userId, { present: 0, noShow: 0, justified: 0 });
      }
      const entry = map.get(row.userId)!;
      if (row.status === AttendanceStatus.PRESENT) entry.present = row._count.status;
      else if (row.status === AttendanceStatus.NO_SHOW) entry.noShow = row._count.status;
      else if (row.status === AttendanceStatus.ABSENT_JUSTIFIED)
        entry.justified = row._count.status;
    }

    const results: Record<string, number | null> = {};
    for (const uid of userIds) {
      const entry = map.get(uid);
      if (!entry) {
        results[uid] = null;
        continue;
      }
      const denom = entry.present + entry.noShow;
      results[uid] = denom > 0 ? Math.round((entry.present / denom) * 100) : null;
    }

    return results;
  }

  private calculateSummary(
    attendances: Array<{ status: AttendanceStatus | string }>
  ) {
    return {
      present: attendances.filter((a) => a.status === 'PRESENT').length,
      noShow: attendances.filter((a) => a.status === 'NO_SHOW').length,
      justifiedAbsent: attendances.filter((a) => a.status === 'ABSENT_JUSTIFIED').length,
      total: attendances.length,
    };
  }
}

export const attendanceService = new AttendanceService();
