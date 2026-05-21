import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Users, Shield, Edit, Trash2, PlugZap, Bell, RefreshCw, Save } from 'lucide-react';
import {
  useClan,
  useClanMembers,
  useDeleteClan,
  useClanIntegrations,
  useSaveClanIntegration,
  useTestClanIntegration,
  useClanNotifications,
  useSaveClanNotifications,
} from '../../hooks/useClans';
import { useRetryNotification } from '../../hooks/useNotifications';
import { useAuthStore } from '../../store/authStore';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { MembersList } from '../../components/clanes/MembersList';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAssetUrl } from '../../utils/url';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import type { ClanIntegrationProvider, NotificationChannel, NotificationEventType } from '../../types';

const notificationLabels: Record<NotificationEventType, string> = {
  EVENT_CREATED: 'Evento creado',
  EVENT_DATE_CHANGED: 'Cambio de fecha',
  SLOTS_OPENED: 'Slots abiertos',
  SLOTS_CLOSED: 'Slots cerrados',
  ATTENDANCE_PENDING: 'Asistencia pendiente',
  USER_APPROVED: 'Usuario aprobado',
  CLAN_REQUEST_CREATED: 'Solicitud de clan',
};

const channelLabels: Record<NotificationChannel, string> = {
  EMAIL: 'Email',
  DISCORD_WEBHOOK: 'Discord',
};

export default function ClanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const { data: clanData, isLoading: loadingClan } = useClan(id!);
  const { data: membersData, isLoading: loadingMembers } = useClanMembers(id!);
  const canManage = Boolean(
    user?.role === 'ADMIN' || (user?.role === 'CLAN_LEADER' && user?.clanId === id)
  );
  const canManageIntegrations =
    canManage && hasPermission(user, PERMISSIONS.INTEGRATION_MANAGE);
  const canManageNotifications =
    canManage && hasPermission(user, PERMISSIONS.NOTIFICATION_MANAGE);
  const { data: integrationsData } = useClanIntegrations(id!, {
    enabled: canManageIntegrations,
  });
  const { data: notificationsData } = useClanNotifications(id!, {
    enabled: canManageNotifications,
  });
  const deleteClan = useDeleteClan();
  const saveIntegration = useSaveClanIntegration(id!);
  const testIntegration = useTestClanIntegration(id!);
  const saveNotifications = useSaveClanNotifications(id!);
  const retryNotification = useRetryNotification();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [notionToken, setNotionToken] = useState('');
  const [notionParentPageId, setNotionParentPageId] = useState('');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const canDelete = user?.role === 'ADMIN';
  const isLoading = loadingClan || loadingMembers;

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!clanData?.clan) {
    return (
      <div className="card bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
        <p className="text-red-700 dark:text-red-400">Clan no encontrado</p>
        <Link
          to="/clanes"
          className="text-primary-600 dark:text-tactical-400 hover:text-primary-700 dark:hover:text-tactical-300 mt-2 inline-block"
        >
          Volver a clanes
        </Link>
      </div>
    );
  }

  const clan = clanData.clan;
  const members = membersData?.members || [];
  const integrations = integrationsData?.integrations || [];
  const notionIntegration = integrations.find((integration) => integration.provider === 'NOTION');
  const discordIntegration = integrations.find(
    (integration) => integration.provider === 'DISCORD_WEBHOOK'
  );

  const handleDelete = async () => {
    try {
      await deleteClan.mutateAsync(id!);
      navigate('/clanes');
    } catch (err) {
      console.error('Error al eliminar clan:', err);
    }
  };

  const runIntegrationAction = async (action: () => Promise<unknown>, message: string) => {
    setActionError('');
    setActionMessage('');
    try {
      await action();
      setActionMessage(message);
    } catch (err) {
      const error = err as { response?: { data?: { message?: string } } };
      setActionError(error.response?.data?.message || 'No se pudo completar la acción');
    }
  };

  const saveNotificationToggle = async (
    eventType: NotificationEventType,
    channel: NotificationChannel,
    enabled: boolean
  ) => {
    const existing = notificationsData?.settings || [];
    const settings = [
      ...existing
        .filter((setting) => !(setting.eventType === eventType && setting.channel === channel))
        .map((setting) => ({
          eventType: setting.eventType,
          channel: setting.channel,
          enabled: setting.enabled,
        })),
      { eventType, channel, enabled },
    ];

    await runIntegrationAction(
      () => saveNotifications.mutateAsync(settings),
      'Notificaciones actualizadas.'
    );
  };

  const isNotificationEnabled = (
    eventType: NotificationEventType,
    channel: NotificationChannel
  ) =>
    Boolean(
      notificationsData?.settings.find(
        (setting) => setting.eventType === eventType && setting.channel === channel
      )?.enabled
    );

  return (
    <div>
      <Link
        to="/clanes"
        className="inline-flex items-center text-military-600 dark:text-gray-400 hover:text-military-900 dark:hover:text-gray-100 mb-6"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Volver a clanes
      </Link>

      {/* Header del clan */}
      <Card className="mb-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-4">
            {clan.avatarUrl ? (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-military-700 bg-military-900 p-1.5 shadow-sm dark:border-gray-500 dark:bg-gray-800">
                <img
                  src={getAssetUrl(clan.avatarUrl) || undefined}
                  alt={clan.name}
                  className="h-full w-full rounded-full object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            ) : (
              <div className="bg-primary-100 dark:bg-tactical-900 p-4 rounded-full">
                <Shield className="h-8 w-8 text-primary-600 dark:text-tactical-400" />
              </div>
            )}
            <div>
              <h1 className="text-3xl font-bold text-military-900 dark:text-gray-100">
                {clan.name}
              </h1>
              {clan.tag && (
                <Badge variant="info" className="mt-2">
                  {clan.tag}
                </Badge>
              )}
            </div>
          </div>

          {canManage && (
            <div className="flex gap-2">
              <Link
                to={`/clanes/${clan.id}/edit`}
                className="btn btn-secondary btn-sm flex items-center"
              >
                <Edit className="h-4 w-4 mr-1" />
                Editar
              </Link>
            </div>
          )}
        </div>

        {clan.description && (
          <p className="text-military-600 dark:text-gray-300 mb-4">{clan.description}</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-military-200 dark:border-gray-700">
          <div className="flex items-center text-military-600 dark:text-gray-400">
            <Users className="h-5 w-5 mr-3" />
            <div>
              <p className="text-xs text-military-500 dark:text-gray-500">Miembros</p>
              <p className="font-medium text-military-900 dark:text-gray-100">{members.length}</p>
            </div>
          </div>
          <div className="text-military-600 dark:text-gray-400">
            <p className="text-xs text-military-500 dark:text-gray-500">Juego principal</p>
            <p className="font-medium text-military-900 dark:text-gray-100">
              {clan.primaryGame?.name}
            </p>
          </div>
          <div className="text-military-600 dark:text-gray-400">
            <p className="text-xs text-military-500 dark:text-gray-500">Creado</p>
            <p className="font-medium text-military-900 dark:text-gray-100">
              {format(new Date(clan.createdAt), "d 'de' MMMM, yyyy", {
                locale: es,
              })}
            </p>
          </div>
        </div>
      </Card>

      {/* Lista de miembros */}
      <Card>
        <h2 className="text-xl font-bold text-military-900 dark:text-gray-100 mb-4">
          Miembros del Clan
        </h2>
        <MembersList members={members} />
      </Card>

      {canManageIntegrations && (
        <Card className="mt-6">
          <div className="mb-4 flex items-center gap-2">
            <PlugZap className="h-5 w-5 text-primary-600 dark:text-tactical-400" />
            <h2 className="text-xl font-bold text-military-900 dark:text-gray-100">
              Integraciones del clan
            </h2>
          </div>

          {actionError && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
              {actionError}
            </div>
          )}
          {actionMessage && (
            <div className="mb-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300">
              {actionMessage}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-military-200 p-4 dark:border-gray-700">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-military-900 dark:text-gray-100">Notion</p>
                  <p className="text-sm text-military-500 dark:text-gray-400">
                    {String(notionIntegration?.publicConfig.maskedToken || 'Sin token')}
                  </p>
                </div>
                <Badge variant={notionIntegration?.enabled ? 'success' : 'default'}>
                  {notionIntegration?.enabled ? 'Activo' : 'Inactivo'}
                </Badge>
              </div>
              <div className="space-y-2">
                <input
                  type="password"
                  value={notionToken}
                  onChange={(event) => setNotionToken(event.target.value)}
                  placeholder="Token de Notion"
                  className="input w-full"
                />
                <input
                  type="text"
                  value={notionParentPageId}
                  onChange={(event) => setNotionParentPageId(event.target.value)}
                  placeholder="Parent page ID"
                  className="input w-full"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saveIntegration.isPending}
                    onClick={() =>
                      runIntegrationAction(
                        () =>
                          saveIntegration.mutateAsync({
                            provider: 'NOTION' as ClanIntegrationProvider,
                            enabled: true,
                            config: {
                              token: notionToken || undefined,
                              parentPageId: notionParentPageId || undefined,
                              syncMode: 'MANUAL',
                            },
                          }),
                        'Integración de Notion guardada.'
                      )
                    }
                  >
                    <Save className="mr-1 h-4 w-4" />
                    Guardar
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={testIntegration.isPending}
                    onClick={() =>
                      runIntegrationAction(
                        () =>
                          testIntegration.mutateAsync({
                            provider: 'NOTION' as ClanIntegrationProvider,
                            payload: {
                              token: notionToken || undefined,
                              parentPageId: notionParentPageId || undefined,
                            },
                          }),
                        'Conexión de Notion verificada.'
                      )
                    }
                  >
                    <RefreshCw className="mr-1 h-4 w-4" />
                    Probar
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={saveIntegration.isPending}
                    onClick={() =>
                      runIntegrationAction(
                        () =>
                          saveIntegration.mutateAsync({
                            provider: 'NOTION' as ClanIntegrationProvider,
                            enabled: false,
                            config: {},
                          }),
                        'Notion deshabilitado.'
                      )
                    }
                  >
                    Deshabilitar
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-military-200 p-4 dark:border-gray-700">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-military-900 dark:text-gray-100">Discord Webhook</p>
                  <p className="text-sm text-military-500 dark:text-gray-400">
                    {String(discordIntegration?.publicConfig.webhookUrlMasked || 'Sin webhook')}
                  </p>
                </div>
                <Badge variant={discordIntegration?.enabled ? 'success' : 'default'}>
                  {discordIntegration?.enabled ? 'Activo' : 'Inactivo'}
                </Badge>
              </div>
              <input
                type="password"
                value={discordWebhookUrl}
                onChange={(event) => setDiscordWebhookUrl(event.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="input mb-2 w-full"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={saveIntegration.isPending}
                  onClick={() =>
                    runIntegrationAction(
                      () =>
                        saveIntegration.mutateAsync({
                          provider: 'DISCORD_WEBHOOK' as ClanIntegrationProvider,
                          enabled: true,
                          config: { webhookUrl: discordWebhookUrl || undefined },
                        }),
                      'Webhook de Discord guardado.'
                    )
                  }
                >
                  <Save className="mr-1 h-4 w-4" />
                  Guardar
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={testIntegration.isPending}
                  onClick={() =>
                    runIntegrationAction(
                      () =>
                        testIntegration.mutateAsync({
                          provider: 'DISCORD_WEBHOOK' as ClanIntegrationProvider,
                          payload: { webhookUrl: discordWebhookUrl || undefined },
                        }),
                      'Webhook de Discord verificado.'
                    )
                  }
                >
                  <RefreshCw className="mr-1 h-4 w-4" />
                  Probar
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={saveIntegration.isPending}
                  onClick={() =>
                    runIntegrationAction(
                      () =>
                        saveIntegration.mutateAsync({
                          provider: 'DISCORD_WEBHOOK' as ClanIntegrationProvider,
                          enabled: false,
                          config: {},
                        }),
                      'Discord deshabilitado.'
                    )
                  }
                >
                  Deshabilitar
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {canManageNotifications && notificationsData && (
        <Card className="mt-6">
          <div className="mb-4 flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary-600 dark:text-tactical-400" />
            <h2 className="text-xl font-bold text-military-900 dark:text-gray-100">
              Notificaciones
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-military-200 text-left dark:border-gray-700">
                  <th className="py-2 font-semibold text-military-600 dark:text-gray-300">Evento</th>
                  {notificationsData.supported.channels.map((channel) => (
                    <th key={channel} className="py-2 font-semibold text-military-600 dark:text-gray-300">
                      {channelLabels[channel as NotificationChannel] || channel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {notificationsData.supported.eventTypes.map((eventType) => (
                  <tr key={eventType} className="border-b border-military-100 dark:border-gray-800">
                    <td className="py-2 text-military-900 dark:text-gray-100">
                      {notificationLabels[eventType as NotificationEventType] || eventType}
                    </td>
                    {notificationsData.supported.channels.map((channel) => (
                      <td key={`${eventType}-${channel}`} className="py-2">
                        <input
                          type="checkbox"
                          checked={isNotificationEnabled(
                            eventType as NotificationEventType,
                            channel as NotificationChannel
                          )}
                          onChange={(event) =>
                            saveNotificationToggle(
                              eventType as NotificationEventType,
                              channel as NotificationChannel,
                              event.target.checked
                            )
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 space-y-2">
            <p className="text-sm font-semibold text-military-700 dark:text-gray-300">
              Historial reciente
            </p>
            {notificationsData.deliveries.length === 0 ? (
              <p className="text-sm text-military-500 dark:text-gray-400">
                No hay entregas registradas.
              </p>
            ) : (
              notificationsData.deliveries.slice(0, 8).map((delivery) => (
                <div
                  key={delivery.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-military-200 p-3 text-sm dark:border-gray-700"
                >
                  <div>
                    <p className="font-medium text-military-900 dark:text-gray-100">
                      {notificationLabels[delivery.eventType]} · {channelLabels[delivery.channel]}
                    </p>
                    <p className="text-military-500 dark:text-gray-400">
                      {delivery.payload.title || 'Notificación'} · {delivery.status}
                      {delivery.lastError ? ` · ${delivery.lastError}` : ''}
                    </p>
                  </div>
                  {delivery.status === 'FAILED' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={retryNotification.isPending}
                      onClick={() =>
                        runIntegrationAction(
                          () => retryNotification.mutateAsync(delivery.id),
                          'Reintento de notificación ejecutado.'
                        )
                      }
                    >
                      Reintentar
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* Zona de peligro */}
      {canDelete && (
        <Card className="mt-6 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
          <h3 className="text-lg font-bold text-red-900 dark:text-red-400 mb-2">
            Zona de Peligro
          </h3>
          <p className="text-sm text-red-700 dark:text-red-400 mb-4">
            Eliminar este clan es una acción permanente. Todos los miembros perderán su clan.
          </p>

          {!showDeleteConfirm ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="btn btn-danger flex items-center"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Eliminar Clan
            </button>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-red-900 dark:text-red-400">
                ¿Estás seguro? Esta acción no se puede deshacer.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={handleDelete}
                  disabled={deleteClan.isPending}
                  className="btn btn-danger"
                >
                  {deleteClan.isPending ? 'Eliminando...' : 'Sí, Eliminar'}
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="btn btn-outline"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
