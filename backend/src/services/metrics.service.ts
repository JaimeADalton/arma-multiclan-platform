import { Request, Response, NextFunction } from 'express';
import client from 'prom-client';
import { errorResponse } from '../utils/responses';

const register = new client.Registry();

client.collectDefaultMetrics({ register });

const httpDuration = new client.Histogram({
  name: 'arma_http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
});

const httpErrors = new client.Counter({
  name: 'arma_http_errors_total',
  help: 'HTTP 4xx/5xx responses',
  labelNames: ['method', 'route', 'status_code'],
});

const loginFailures = new client.Counter({
  name: 'arma_login_failures_total',
  help: 'Failed login attempts',
});

const notionFailures = new client.Counter({
  name: 'arma_notion_failures_total',
  help: 'Notion integration failures',
  labelNames: ['operation'],
});

const notificationFailures = new client.Counter({
  name: 'arma_notification_failures_total',
  help: 'Notification delivery failures',
  labelNames: ['channel'],
});

const backupRuns = new client.Counter({
  name: 'arma_backup_runs_total',
  help: 'Backup script runs',
  labelNames: ['status'],
});

const jobRuns = new client.Counter({
  name: 'arma_job_runs_total',
  help: 'Background/manual job runs',
  labelNames: ['job', 'status'],
});

const diskFreeBytes = new client.Gauge({
  name: 'arma_uploads_disk_free_bytes',
  help: 'Free disk bytes for uploads filesystem when reported by health checks',
});

register.registerMetric(httpDuration);
register.registerMetric(httpErrors);
register.registerMetric(loginFailures);
register.registerMetric(notionFailures);
register.registerMetric(notificationFailures);
register.registerMetric(backupRuns);
register.registerMetric(jobRuns);
register.registerMetric(diskFreeBytes);

const routeLabel = (req: Request) => {
  const routePath = req.route?.path;
  const baseUrl = req.baseUrl || '';

  if (typeof routePath === 'string') {
    return `${baseUrl}${routePath}` || req.path;
  }

  return req.path;
};

class MetricsService {
  requestMiddleware(req: Request, res: Response, next: NextFunction) {
    const start = process.hrtime.bigint();

    res.on('finish', () => {
      const seconds = Number(process.hrtime.bigint() - start) / 1_000_000_000;
      const labels = {
        method: req.method,
        route: routeLabel(req),
        status_code: String(res.statusCode),
      };

      httpDuration.observe(labels, seconds);
      if (res.statusCode >= 400) {
        httpErrors.inc(labels);
      }
    });

    next();
  }

  async metricsHandler(req: Request, res: Response) {
    const expectedToken = process.env.METRICS_TOKEN;
    if (!expectedToken) {
      return errorResponse(res, 'Métricas no configuradas', 404);
    }

    const token = req.header('authorization')?.replace(/^Bearer\s+/i, '') || req.query.token;
    if (token !== expectedToken) {
      return errorResponse(res, 'No autorizado', 401);
    }

    res.set('Content-Type', register.contentType);
    return res.send(await register.metrics());
  }

  recordLoginFailure() {
    loginFailures.inc();
  }

  recordNotionFailure(operation: string) {
    notionFailures.inc({ operation });
  }

  recordNotificationFailure(channel: string) {
    notificationFailures.inc({ channel });
  }

  recordBackupRun(status: string) {
    backupRuns.inc({ status });
  }

  recordJobRun(job: string, status: string) {
    jobRuns.inc({ job, status });
  }

  setUploadsDiskFree(bytes: number) {
    diskFreeBytes.set(bytes);
  }
}

export const metricsService = new MetricsService();
