import type pg from 'pg';
import { parseDuration, readSecretFile } from '../kernel/files.js';
import type { Leader } from '../kernel/leader.js';
import { logger } from '../kernel/log.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import type { IngestConfig } from './config.js';
import { AlertmanagerAdditions, reconcileOnce, startReconcileLoop } from './reconcile.js';
import type { IngestService } from './service.js';

export interface IngestReconcileDeps {
  pool: pg.Pool;
  clusterId: string;
  config: IngestConfig;
  usesReader: boolean;
  ingest: IngestService;
  leader: Leader;
  metrics: ServerMetrics;
  signal: AbortSignal;
}

export interface IngestReconcileState {
  enabled: boolean;
  ok(): boolean | null;
}

/** 启动本集群 Alertmanager / Prometheus 告警对账与快速新增轮询循环。 */
export function startIngestReconcile(d: IngestReconcileDeps): IngestReconcileState {
  let reconcileOk: boolean | null = null;
  const rc = d.config.reconcile;
  const enabled = (rc.enabled && !!(rc.alertmanager_url || rc.prometheus_url)) || d.usesReader;

  if (rc.enabled && (rc.alertmanager_url || rc.prometheus_url)) {
    const bearer = rc.bearer_token_file
      ? readSecretFile('ingest.reconcile.bearer_token_file', rc.bearer_token_file)
      : null;
    const additionsMs = parseDuration('ingest.reconcile.additions_interval', rc.additions_interval);
    const additions =
      rc.alertmanager_url && additionsMs > 0
        ? new AlertmanagerAdditions(
            d.clusterId,
            rc.alertmanager_url,
            bearer,
            Math.min(10_000, additionsMs),
            d.ingest,
            d.metrics,
            d.config.self_label,
            d.config.watchdog_alertname,
          )
        : null;

    startReconcileLoop(
      parseDuration('ingest.reconcile.interval', rc.interval),
      d.signal,
      async () => {
        if (!d.leader.isLeader()) {
          // 不是主实例时不知道本地有哪些告警：重新成为主实例后等一轮完整对账再快速轮询
          additions?.reset();
          return { added: 0, resolved: 0, sources: [], firing: new Set<string>(), unseen: new Map<string, string[]>() };
        }
        const r = await reconcileOnce(
          d.pool,
          d.clusterId,
          {
            alertmanagerUrl: rc.alertmanager_url ?? null,
            prometheusUrl: rc.prometheus_url ?? null,
            bearerToken: bearer,
            timeoutMs: 10_000,
          },
          d.ingest,
          d.metrics,
          d.config.self_label,
          d.config.watchdog_alertname,
        );
        additions?.update(r);
        return r;
      },
      d.metrics,
      (ok) => {
        reconcileOk = ok;
      },
    );

    if (additions) {
      // 上一轮没有结束时跳过（Alertmanager 应答慢时不堆积请求）
      let busy = false;
      const t = setInterval(() => {
        if (busy || !d.leader.isLeader()) {
          return;
        }
        busy = true;
        additions
          .pollOnce()
          .catch((e: unknown) => logger.warn('Alertmanager 新增告警的快速轮询失败，下一轮重试', { error: e }))
          .finally(() => {
            busy = false;
          });
      }, additionsMs);
      t.unref();
      d.signal.addEventListener('abort', () => clearInterval(t), { once: true });
    }
  }

  return {
    enabled,
    ok: () => reconcileOk,
  };
}
