import { Request, Response } from 'express';
import { slotService } from '../services/slot.service';
import { successResponse, errorResponse } from '../utils/responses';
import { logger } from '../utils/logger';
import { prisma } from '../config/database';
import { hasPermission, PERMISSIONS } from '../auth/rbac';
import { getDomainErrorStatus, shouldLogAsServerError } from '../utils/domainErrors';

export class SlotController {
  private handleError(res: Response, error: unknown, fallbackMessage: string, fallbackStatus = 500) {
    const status = getDomainErrorStatus(error, fallbackStatus);
    if (shouldLogAsServerError(status)) {
      logger.error(fallbackMessage, error);
    }

    return errorResponse(
      res,
      error instanceof Error ? error.message : fallbackMessage,
      status
    );
  }

  private canManageSlotRoster(permissionsUser: Request['user']) {
    return hasPermission(permissionsUser, PERMISSIONS.SLOT_MANAGE);
  }

  private canClanManageSlotInEvent(
    event: {
      visibility: 'PUBLIC' | 'PRIVATE';
      ownerClanId: string | null;
      invitedClans?: Array<{ clanId: string }>;
    },
    userClanId: string | null,
    reservedForClanId: string | null | undefined
  ) {
    if (!userClanId) {
      return false;
    }

    if (reservedForClanId) {
      return reservedForClanId === userClanId;
    }

    if (event.visibility !== 'PRIVATE') {
      return true;
    }

    if (event.ownerClanId === userClanId) {
      return true;
    }

    return Boolean(event.invitedClans?.some((invitation) => invitation.clanId === userClanId));
  }

  // POST /api/slots/:id/assign
  async assignSlot(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const slotId = req.params.id as string;
      const { userId } = req.body || {};

      // Si no se proporciona userId, el usuario se apunta a sí mismo
      const targetUserId = userId || req.user.id;

      const slot = await slotService.assignSlot(
        slotId,
        targetUserId,
        req.user.id,
        req.user.role,
        req.user.clanId
      );

      return successResponse(res, { slot }, 'Usuario asignado al slot correctamente');
    } catch (error) {
      return this.handleError(res, error, 'Error al asignar slot');
    }
  }

  // POST /api/slots/:id/unassign
  async unassignSlot(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const slotId = req.params.id as string;

      const slot = await slotService.unassignSlot(
        slotId,
        req.user.id,
        req.user.role,
        req.user.clanId
      );

      return successResponse(res, { slot }, 'Usuario desasignado del slot correctamente');
    } catch (error) {
      return this.handleError(res, error, 'Error al desasignar slot');
    }
  }

  // POST /api/events/:id/absence
  async markAbsence(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const eventId = req.params.id as string;
      const { reason } = req.body;

      const result = await slotService.markAbsence(eventId, req.user.id, reason);

      return successResponse(res, result, 'Ausencia registrada correctamente');
    } catch (error) {
      return this.handleError(res, error, 'Error al registrar ausencia');
    }
  }

  // POST /api/events/:id/squads
  async createSquad(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const eventId = req.params.id as string;
      const { name, order, slots } = req.body;

      if (!name || order === undefined || !slots || !Array.isArray(slots)) {
        return errorResponse(res, 'Datos incompletos o inválidos', 400);
      }

      if (slots.length === 0) {
        return errorResponse(res, 'La escuadra debe tener al menos un slot', 400);
      }

      const squad = await slotService.createSquad(eventId, { name, order, slots }, req.user.id);

      return successResponse(res, { squad }, 'Escuadra creada correctamente', 201);
    } catch (error) {
      return this.handleError(res, error, 'Error al crear escuadra');
    }
  }

  // PUT /api/squads/:id
  async updateSquad(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const squadId = req.params.id as string;
      const { name, order } = req.body;

      if (!name && order === undefined) {
        return errorResponse(res, 'Debes proporcionar al menos un campo para actualizar', 400);
      }

      const squad = await slotService.updateSquad(squadId, { name, order }, req.user.id);

      return successResponse(res, { squad }, 'Escuadra actualizada correctamente');
    } catch (error) {
      return this.handleError(res, error, 'Error al actualizar escuadra');
    }
  }

  // DELETE /api/squads/:id
  async deleteSquad(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const squadId = req.params.id as string;
      const result = await slotService.deleteSquad(squadId, req.user.id);

      return successResponse(res, result, 'Escuadra eliminada correctamente');
    } catch (error) {
      return this.handleError(res, error, 'Error al eliminar escuadra');
    }
  }

  // POST /api/squads/:id/slots
  async createSlot(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const squadId = req.params.id as string;
      const { role, order } = req.body;

      if (!role || order === undefined) {
        return errorResponse(res, 'Datos incompletos', 400);
      }

      const slot = await slotService.createSlot(squadId, { role, order }, req.user.id);

      return successResponse(res, { slot }, 'Slot creado correctamente', 201);
    } catch (error) {
      return this.handleError(res, error, 'Error al crear slot');
    }
  }

  // PUT /api/slots/:id
  async updateSlot(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const slotId = req.params.id as string;
      const { role, order } = req.body;

      if (!role && order === undefined) {
        return errorResponse(res, 'Debes proporcionar al menos un campo para actualizar', 400);
      }

      const slot = await slotService.updateSlot(slotId, { role, order }, req.user.id);

      return successResponse(res, { slot }, 'Slot actualizado correctamente');
    } catch (error) {
      return this.handleError(res, error, 'Error al actualizar slot');
    }
  }

  // DELETE /api/slots/:id
  async deleteSlot(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const slotId = req.params.id as string;
      const result = await slotService.deleteSlot(slotId, req.user.id);

      return successResponse(res, result, 'Slot eliminado correctamente');
    } catch (error) {
      return this.handleError(res, error, 'Error al eliminar slot');
    }
  }

  // POST /api/slots/:id/admin-assign
  async adminAssignSlot(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const slotId = req.params.id as string;
      const { userId } = req.body;

      if (!userId) {
        return errorResponse(res, 'userId es obligatorio', 400);
      }

      // Verificar permisos
      const userRole = req.user.role;
      const userClanId = req.user.clanId;

      if (!this.canManageSlotRoster(req.user)) {
        return errorResponse(
          res,
          'No tienes permisos para asignar usuarios',
          403
        );
      }

      // Admin puede forzar manualmente. Los roles de clan solo pueden gestionar
      // miembros de su propio clan en slots autorizados para su clan: escuadras
      // sin reserva, escuadras reservadas para su clan y, en eventos privados,
      // eventos donde su clan participa como owner o invitado.
      if (userRole !== 'ADMIN') {
        const slot = await prisma.slot.findUnique({
          where: { id: slotId },
          select: {
            squad: {
              select: {
                reservedForClanId: true,
                event: {
                  select: {
                    visibility: true,
                    ownerClanId: true,
                    invitedClans: {
                      select: {
                        clanId: true,
                      },
                    },
                  },
                },
              },
            },
          },
        });

        const targetUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { clanId: true },
        });

        if (!slot) {
          return errorResponse(res, 'Slot no encontrado', 404);
        }

        if (
          !this.canClanManageSlotInEvent(
            slot.squad.event,
            userClanId,
            slot.squad.reservedForClanId
          )
        ) {
          return errorResponse(
            res,
            'Solo puedes gestionar slots autorizados para tu clan en este evento',
            403
          );
        }

        if (!targetUser || targetUser.clanId !== userClanId) {
          return errorResponse(
            res,
            'Solo puedes asignar usuarios de tu clan',
            403
          );
        }
      }

      const slot = await slotService.adminAssignSlot(slotId, userId, req.user.id);

      return successResponse(
        res,
        { slot },
        'Usuario asignado al slot correctamente'
      );
    } catch (error) {
      return this.handleError(res, error, 'Error al asignar usuario');
    }
  }

  // POST /api/slots/:id/admin-unassign
  async adminUnassignSlot(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const slotId = req.params.id as string;
      const userRole = req.user.role;
      const userClanId = req.user.clanId;

      if (!this.canManageSlotRoster(req.user)) {
        return errorResponse(
          res,
          'No tienes permisos para desasignar usuarios',
          403
        );
      }

      // Obtener el slot para verificar el usuario asignado
      const slot = await prisma.slot.findUnique({
        where: { id: slotId },
        include: {
          user: {
            select: {
              id: true,
              clanId: true,
            },
          },
          squad: {
            select: {
              reservedForClanId: true,
              event: {
                select: {
                  visibility: true,
                  ownerClanId: true,
                  invitedClans: {
                    select: {
                      clanId: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!slot) {
        return errorResponse(res, 'Slot no encontrado', 404);
      }

      if (userRole !== 'ADMIN') {
        if (
          !this.canClanManageSlotInEvent(
            slot.squad.event,
            userClanId,
            slot.squad.reservedForClanId
          )
        ) {
          return errorResponse(
            res,
            'Solo puedes gestionar slots autorizados para tu clan en este evento',
            403
          );
        }

        // "Quitar" debe ser idempotente: si el slot ya quedó libre o el usuario
        // referenciado ya no existe, saneamos igualmente el slot a FREE. Solo
        // aplicamos el control de clan cuando todavía hay un usuario resoluble.
        if (slot.user && slot.user.clanId !== userClanId) {
          return errorResponse(
            res,
            'Solo puedes desasignar usuarios de tu clan',
            403
          );
        }
      }

      const updatedSlot = await slotService.adminUnassignSlot(slotId, req.user.id);

      return successResponse(
        res,
        { slot: updatedSlot },
        'Usuario desasignado del slot correctamente'
      );
    } catch (error) {
      return this.handleError(res, error, 'Error al desasignar usuario');
    }
  }

  // PATCH /api/squads/:id/reserve
  async reserveSquad(req: Request, res: Response) {
    try {
      if (!req.user) {
        return errorResponse(res, 'No autenticado', 401);
      }

      const squadId = req.params.id as string;
      const { clanId } = req.body;

      const squad = await prisma.squad.findUnique({
        where: { id: squadId },
        include: {
          reservedForClan: {
            select: { id: true, name: true },
          },
        },
      });

      if (!squad) {
        return errorResponse(res, 'Escuadra no encontrada', 404);
      }

      const userRole = req.user.role;
      const userClanId = req.user.clanId;

      const isAdmin = userRole === 'ADMIN';

      if (!hasPermission(req.user, PERMISSIONS.SLOT_MANAGE)) {
        return errorResponse(
          res,
          'No tienes permisos para reservar escuadras en este evento',
          403
        );
      }

      if (!isAdmin) {
        if (!userClanId) {
          return errorResponse(
            res,
            'Debes pertenecer a un clan para gestionar reservas de escuadra',
            403
          );
        }

        if (clanId) {
          if (clanId !== userClanId) {
            return errorResponse(
              res,
              'Solo puedes reservar escuadras para tu propio clan',
              403
            );
          }
        } else if (squad.reservedForClanId !== userClanId) {
          return errorResponse(
            res,
            'Solo puedes quitar la reserva de una escuadra reservada para tu clan',
            403
          );
        }
      }

      const updatedSquad = await slotService.reserveSquad(
        squadId,
        clanId ?? null,
        req.user.id
      );

      const message = clanId
        ? 'Escuadra reservada para el clan correctamente'
        : 'Reserva de clan eliminada correctamente';

      return successResponse(res, { squad: updatedSquad }, message);
    } catch (error) {
      return this.handleError(res, error, 'Error al reservar escuadra');
    }
  }
}

export const slotController = new SlotController();
