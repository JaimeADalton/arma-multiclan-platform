import { useEffect, useState } from 'react';
import { UserCog, UserMinus, UserPlus } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { UserAvatar } from '../ui/UserAvatar';
import type { EventStatus, Slot, User } from '../../types';
import { useAuthStore } from '../../store/authStore';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import { useUsers } from '../../hooks/useUsers';
import { isEventFinishedLike, isRegistrationOpen } from '../../utils/eventStatus';

interface SlotItemProps {
  slot: Slot;
  onAssign: (slotId: string) => void;
  onUnassign: (slotId: string) => void;
  onAdminAssign?: (slotId: string, userId: string) => Promise<boolean>;
  onAdminUnassign?: (slotId: string) => void;
  onCreateExternal?: (slotId: string, nickname: string) => Promise<User | null>;
  isLoading: boolean;
  eventStatus: EventStatus;
  getUserSlotInfo?: (userId: string) => {
    hasSlot: boolean;
    squadName?: string;
    slotRole?: string;
  };
  canManageRoster?: boolean;
  squadReservedForClanId?: string | null;
}

export function SlotItem({
  slot,
  onAssign,
  onUnassign,
  onAdminAssign,
  onAdminUnassign,
  onCreateExternal,
  isLoading,
  eventStatus,
  getUserSlotInfo,
  canManageRoster = false,
  squadReservedForClanId,
}: SlotItemProps) {
  const user = useAuthStore((state) => state.user);
  const [showUserSelector, setShowUserSelector] = useState(false);
  const [externalName, setExternalName] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [visibleUsers, setVisibleUsers] = useState<User[]>([]);

  const isFree = slot.status === 'FREE';
  const isOccupiedByMe = slot.userId === user?.id;
  const isFinished = isEventFinishedLike(eventStatus);
  const isArchivedOccupant = isFinished && Boolean(slot.user?.deletedAt);
  const isAdmin = user?.role === 'ADMIN';
  const canCreateExternalUsers = hasPermission(user, PERMISSIONS.USER_EXTERNAL_CREATE);
  const currentUserClanId = user?.clan?.id ?? null;

  const isReservedForOtherClan =
    !!squadReservedForClanId &&
    squadReservedForClanId !== currentUserClanId &&
    !isAdmin;

  const canInteract = isRegistrationOpen(eventStatus) && !!user && !isReservedForOtherClan;

  const canAdminAssign =
    isRegistrationOpen(eventStatus) &&
    !isReservedForOtherClan &&
    canManageRoster &&
    (Boolean(onAdminAssign) || (canCreateExternalUsers && Boolean(onCreateExternal)));

  const { data: usersData, isLoading: isUsersLoading, refetch: refetchUsers } = useUsers(
    {
      status: 'ACTIVE,EXTERNAL',
      ...(user?.role !== 'ADMIN' && user?.clan?.id ? { clanId: user.clan.id } : {}),
      search: debouncedSearch || undefined,
      page,
      limit: 25,
    },
    { enabled: showUserSelector && canAdminAssign }
  );

  useEffect(() => {
    if (!showUserSelector) {
      setSearch('');
      setDebouncedSearch('');
      setPage(1);
      setVisibleUsers([]);
      return;
    }

    // Al reabrir, no dependemos de que React Query cambie la referencia de
    // `usersData`: sembramos la lista desde caché si existe y forzamos refetch
    // para evitar que el panel aparezca vacío tras cerrar/abrir.
    if (page === 1) {
      setVisibleUsers(usersData?.users ?? []);
      void refetchUsers();
    }

    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [showUserSelector, search, page, usersData, refetchUsers]);

  useEffect(() => {
    if (!showUserSelector || !usersData) {
      return;
    }

    setVisibleUsers((current) => {
      if (page === 1) {
        return usersData.users;
      }

      const seen = new Set(current.map((availableUser) => availableUser.id));
      const next = [...current];
      for (const availableUser of usersData.users) {
        if (!seen.has(availableUser.id)) {
          next.push(availableUser);
        }
      }
      return next;
    });
  }, [showUserSelector, usersData, page]);

  const hasMoreUsers = (usersData?.page || 1) < (usersData?.totalPages || 1);

  const canAdminUnassign =
    !isFinished &&
    slot.status === 'OCCUPIED' &&
    !isOccupiedByMe &&
    !!onAdminUnassign &&
    (user?.role === 'ADMIN' || (canManageRoster && slot.user?.clan?.id === user?.clan?.id));

  return (
    <div>
      <div
        className={`rounded-md border px-3 py-2 transition-colors ${
          isOccupiedByMe
            ? 'border-green-300 bg-green-50/70 dark:border-green-700 dark:bg-green-900/20'
            : slot.status === 'OCCUPIED'
              ? 'border-military-200 bg-military-50/50 dark:border-gray-700 dark:bg-gray-900/40'
              : isReservedForOtherClan
                ? 'border-amber-300 bg-amber-50/70 dark:border-amber-700 dark:bg-amber-900/20'
                : 'border-military-200 bg-white dark:border-gray-700 dark:bg-gray-800'
        }`}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="break-words text-sm font-medium text-military-900 dark:text-gray-100">
                {slot.role}
              </p>
              {isOccupiedByMe && <Badge variant="success">Tu slot</Badge>}
              {isArchivedOccupant && <Badge variant="warning">Archivado</Badge>}
              {slot.status === 'OCCUPIED' && !isOccupiedByMe && !canAdminUnassign && (
                <span className="section-caption">Ocupado</span>
              )}
            </div>

            <div className="meta-inline mt-1">
              {slot.user ? (
                <>
                  <span className="inline-flex items-center gap-2">
                    <UserAvatar user={slot.user} size="sm" showBorder={true} />
                    <strong>
                      {slot.user.clan?.tag ? `${slot.user.clan.tag} ` : ''}
                      {slot.user.nickname}
                    </strong>
                  </span>
                  {slot.user.status === 'EXTERNAL' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Miembro externo</span>
                    </>
                  )}
                  {isArchivedOccupant && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Historico</span>
                    </>
                  )}
                </>
              ) : isReservedForOtherClan ? (
                <span>Disponible solo para el clan reservado</span>
              ) : (
                <span>Slot libre</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isFree && canInteract && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isLoading}
                onClick={() => onAssign(slot.id)}
              >
                <UserPlus className="h-4 w-4" />
                Apuntarme
              </button>
            )}

            {isOccupiedByMe && isRegistrationOpen(eventStatus) && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={isLoading}
                onClick={() => onUnassign(slot.id)}
              >
                <UserMinus className="h-4 w-4" />
                Salir
              </button>
            )}

            {isFree && canAdminAssign && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={isLoading}
                onClick={() => {
                  setShowUserSelector((current) => {
                    if (!current) {
                      setSearch('');
                      setDebouncedSearch('');
                      setPage(1);
                      setVisibleUsers(usersData?.users ?? []);
                    }
                    return !current;
                  });
                }}
              >
                <UserCog className="h-4 w-4" />
                Gestionar
              </button>
            )}

            {canAdminUnassign && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={isLoading}
                onClick={() => onAdminUnassign?.(slot.id)}
              >
                Quitar
              </button>
            )}
          </div>
        </div>
      </div>

      {showUserSelector && (
        <div className="mt-2 rounded-md border border-military-200 bg-military-50/70 p-3 dark:border-gray-700 dark:bg-gray-900/40">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-military-800 dark:text-gray-200">
              Asignacion manual
            </p>
            <button
              type="button"
              onClick={() => {
                setShowUserSelector(false);
                setExternalName('');
              }}
              className="toolbar-link text-xs"
            >
              Cerrar
            </button>
          </div>

          <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
            {visibleUsers.length === 0 && !isUsersLoading ? (
              <p className="text-sm text-military-500 dark:text-gray-400">
                No hay usuarios disponibles.
              </p>
            ) : (
              visibleUsers.map((availableUser) => {
                const slotInfo = getUserSlotInfo?.(availableUser.id) || {
                  hasSlot: false,
                };

                return (
                  <button
                    key={availableUser.id}
                    type="button"
                    onClick={async () => {
                      const assigned = await onAdminAssign?.(slot.id, availableUser.id);
                      if (assigned) {
                        setShowUserSelector(false);
                      }
                    }}
                    className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-white dark:hover:bg-gray-800"
                    disabled={isLoading}
                  >
                    <UserAvatar user={availableUser} size="sm" showBorder={true} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-military-900 dark:text-gray-100">
                        {availableUser.clan?.tag ? `${availableUser.clan.tag} ` : ''}
                        {availableUser.nickname}
                      </p>
                      {slotInfo.hasSlot && (
                        <p className="text-[12px] text-amber-700 dark:text-amber-400">
                          Ya ocupa {slotInfo.slotRole} en {slotInfo.squadName}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {canAdminAssign && (
            <div className="mt-3 grid gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nick o email"
                className="input"
              />
              {isUsersLoading && (
                <p className="text-sm text-military-500 dark:text-gray-400">
                  Cargando usuarios...
                </p>
              )}
              {hasMoreUsers && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm justify-self-start"
                  disabled={isLoading || isUsersLoading}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Cargar mas
                </button>
              )}
            </div>
          )}

          {canCreateExternalUsers && onCreateExternal && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmed = externalName.trim();
                if (trimmed.length < 2) return;
                const createdUser = await onCreateExternal(slot.id, trimmed);
                if (createdUser) {
                  setExternalName('');
                  setSearch('');
                  setDebouncedSearch('');
                  setPage(1);
                  setShowUserSelector(false);
                }
              }}
              className="subtle-divider mt-3 grid gap-2 pt-3 md:grid-cols-[minmax(0,1fr)_auto]"
            >
              <div>
                <label className="field-label">Registrar miembro externo</label>
                <input
                  type="text"
                  value={externalName}
                  onChange={(e) => setExternalName(e.target.value)}
                  placeholder="Nombre o nick"
                  className="input"
                  minLength={2}
                />
              </div>
              <button
                type="submit"
                disabled={isLoading || externalName.trim().length < 2}
                className="btn btn-primary md:self-end"
              >
                Guardar
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
