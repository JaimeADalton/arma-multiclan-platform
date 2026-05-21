import { useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useAuditLogs } from '../../hooks/useAudit';

const formatDetails = (details: string | null) => {
  if (!details) return '';

  try {
    return JSON.stringify(JSON.parse(details), null, 2);
  } catch {
    return details;
  }
};

export default function AuditPage() {
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [result, setResult] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useAuditLogs({
    action,
    entity,
    result,
    page,
    limit: 50,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-primary-600 dark:text-tactical-400" />
        <div>
          <h1 className="text-3xl font-bold text-military-900 dark:text-gray-100">
            Auditoría
          </h1>
          <p className="text-sm text-military-500 dark:text-gray-400">
            Acciones críticas y cambios operativos.
          </p>
        </div>
      </div>

      <Card>
        <div className="grid gap-3 md:grid-cols-4">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase text-military-500 dark:text-gray-400">
              Acción
            </span>
            <input
              value={action}
              onChange={(event) => {
                setPage(1);
                setAction(event.target.value);
              }}
              className="input w-full"
              placeholder="EVENT_STATUS"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase text-military-500 dark:text-gray-400">
              Entidad
            </span>
            <input
              value={entity}
              onChange={(event) => {
                setPage(1);
                setEntity(event.target.value);
              }}
              className="input w-full"
              placeholder="Event"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase text-military-500 dark:text-gray-400">
              Resultado
            </span>
            <input
              value={result}
              onChange={(event) => {
                setPage(1);
                setResult(event.target.value);
              }}
              className="input w-full"
              placeholder="SUCCESS"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              className="btn btn-outline w-full"
              onClick={() => setPage(1)}
            >
              <Search className="mr-2 h-4 w-4" />
              Filtrar
            </button>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <LoadingSpinner />
      ) : error ? (
        <Card>
          <p className="py-4 text-center text-red-600 dark:text-red-300">
            No se pudo cargar la auditoría.
          </p>
        </Card>
      ) : (
        <Card>
          <div className="space-y-3">
            {(data?.logs || []).map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-military-200 p-3 dark:border-gray-700"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-military-900 dark:text-gray-100">
                      {log.action}
                    </p>
                    <p className="text-sm text-military-500 dark:text-gray-400">
                      {log.entity} · {log.user?.nickname || 'Sistema'} ·{' '}
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant={log.result === 'FAILED' ? 'danger' : 'default'}>
                    {log.result || 'INFO'}
                  </Badge>
                </div>
                {log.clan && (
                  <p className="mt-2 text-sm text-military-600 dark:text-gray-300">
                    Clan: {log.clan.tag ? `${log.clan.tag} ` : ''}
                    {log.clan.name}
                  </p>
                )}
                {log.event && (
                  <p className="text-sm text-military-600 dark:text-gray-300">
                    Evento: {log.event.name}
                  </p>
                )}
                {log.details && (
                  <pre className="mt-2 max-h-40 overflow-auto rounded bg-military-50 p-2 text-xs text-military-700 dark:bg-gray-900 dark:text-gray-300">
                    {formatDetails(log.details)}
                  </pre>
                )}
              </div>
            ))}
            {data?.logs.length === 0 && (
              <p className="py-8 text-center text-military-500 dark:text-gray-400">
                No hay registros con esos filtros.
              </p>
            )}
          </div>

          {data?.pagination && data.pagination.pages > 1 && (
            <div className="mt-4 flex justify-end gap-2">
              <button
                className="btn btn-outline btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Anterior
              </button>
              <span className="self-center text-sm text-military-500 dark:text-gray-400">
                {data.pagination.page} / {data.pagination.pages}
              </span>
              <button
                className="btn btn-outline btn-sm"
                disabled={page >= data.pagination.pages}
                onClick={() => setPage((current) => current + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
