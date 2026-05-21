import { Prisma, UserStatus } from '@prisma/client';

type TransactionClient = Prisma.TransactionClient;

class ParticipationSnapshotService {
  async upsertEventSnapshots(tx: TransactionClient, eventId: string) {
    const event = await tx.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        name: true,
        scheduledDate: true,
      },
    });

    if (!event) {
      throw new Error('Evento no encontrado');
    }

    const attendances = await tx.attendance.findMany({
      where: {
        eventId,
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
            status: true,
            deletedAt: true,
          },
        },
      },
    });

    const slotIds = Array.from(
      new Set(
        attendances
          .map((attendance) => attendance.slotId)
          .filter((slotId): slotId is string => Boolean(slotId))
      )
    );

    const slots = slotIds.length
      ? await tx.slot.findMany({
          where: {
            id: {
              in: slotIds,
            },
          },
          select: {
            id: true,
            role: true,
            squad: {
              select: {
                name: true,
              },
            },
          },
        })
      : [];

    const slotMap = new Map(
      slots.map((slot) => [
        slot.id,
        {
          role: slot.role,
          squadName: slot.squad.name,
        },
      ])
    );

    const eligibleAttendances = attendances.filter(
      (attendance) =>
        Boolean(attendance.user.clanId) &&
        attendance.user.status === UserStatus.ACTIVE &&
        attendance.user.deletedAt === null
    );

    const attendancesByClan = new Map<string, typeof eligibleAttendances>();
    for (const attendance of eligibleAttendances) {
      const clanId = attendance.user.clanId;
      if (!clanId) {
        continue;
      }

      const clanAttendances = attendancesByClan.get(clanId) ?? [];
      clanAttendances.push(attendance);
      attendancesByClan.set(clanId, clanAttendances);
    }

    const clanIds = Array.from(attendancesByClan.keys());

    if (clanIds.length === 0) {
      await tx.participationSnapshot.deleteMany({
        where: { eventId },
      });

      return {
        clanId: null,
        clanIds: [],
        eligibleSnapshotCount: 0,
        snapshotsByClan: [],
      };
    }

    await tx.participationSnapshot.deleteMany({
      where: {
        eventId,
        clanId: {
          notIn: clanIds,
        },
      },
    });

    const snapshotsByClan: Array<{ clanId: string; eligibleSnapshotCount: number }> = [];

    for (const [clanId, clanAttendances] of attendancesByClan.entries()) {
      const eligibleUserIds = clanAttendances.map((attendance) => attendance.userId);

      await tx.participationSnapshot.deleteMany({
        where: {
          clanId,
          eventId,
          userId: {
            notIn: eligibleUserIds,
          },
        },
      });

      for (const attendance of clanAttendances) {
        const slotInfo = attendance.slotId ? slotMap.get(attendance.slotId) : null;

        await tx.participationSnapshot.upsert({
          where: {
            clanId_eventId_userId: {
              clanId,
              eventId,
              userId: attendance.userId,
            },
          },
          create: {
            clanId,
            eventId,
            userId: attendance.userId,
            userNickname: attendance.user.nickname,
            eventName: event.name,
            eventDate: event.scheduledDate,
            attendanceStatus: attendance.status,
            slotRole: slotInfo?.role ?? null,
            squadName: slotInfo?.squadName ?? null,
            exportedToNotion: false,
            exportedToNotionAt: null,
            notionLastSyncAt: null,
            notionLastError: null,
          },
          update: {
            userNickname: attendance.user.nickname,
            eventName: event.name,
            eventDate: event.scheduledDate,
            attendanceStatus: attendance.status,
            slotRole: slotInfo?.role ?? null,
            squadName: slotInfo?.squadName ?? null,
            exportedToNotion: false,
            exportedToNotionAt: null,
            notionLastSyncAt: null,
            notionLastError: null,
          },
        });
      }

      snapshotsByClan.push({
        clanId,
        eligibleSnapshotCount: clanAttendances.length,
      });
    }

    return {
      clanId: clanIds.length === 1 ? clanIds[0] : null,
      clanIds,
      eligibleSnapshotCount: eligibleAttendances.length,
      snapshotsByClan,
    };
  }
}

export const participationSnapshotService = new ParticipationSnapshotService();
