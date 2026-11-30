import type { ChangeEvent } from '@srenautix/contract';
import type { EvidenceDataSource } from '@srenautix/packs-sdk';
import type pg from 'pg';
import { parseDuration } from '../kernel/files.js';
import { logger } from '../kernel/log.js';
import type { TopologyStore } from '../topology/store.js';
import type { ChangesConfig } from './config.js';
import { ksmRollouts } from './ksm-rollouts.js';
import { kubernetesRollouts } from './kubernetes.js';
import { MetricsChanges } from './metrics-changes.js';
import { mergeChanges } from './pending-sync.js';
import { changesInWindow } from './service.js';

export interface EngineChangesDeps {
  pool: pg.Pool;
  topology: TopologyStore;
  clusterId: string;
  config: ChangesConfig;
  dataSource(at: number): Promise<EvidenceDataSource>;
}

/**
 * 组装事件引擎与地图时间轴共用的变更读取器：
 * 合并已同步的外部变更源、从拓扑事件推导的发布、informer 空窗时的 KSM 发布回退、退役与待同步提交（ADR 0104、0161）。
 */
export function buildEngineChanges(
  d: EngineChangesDeps,
): (clusterId: string, from: Date, to: Date) => Promise<ChangeEvent[]> {
  let ksmCache: { key: string; at: number; out: ChangeEvent[] } | null = null;
  const ksmFallback = async (from: Date, to: Date, ro: Parameters<typeof ksmRollouts>[4]): Promise<ChangeEvent[]> => {
    const minute = (dt: Date) => Math.floor(dt.getTime() / 60_000);
    const key = `${minute(from)}:${minute(to)}`;
    if (ksmCache && ksmCache.key === key && Date.now() - ksmCache.at < 60_000) {
      return ksmCache.out;
    }
    try {
      const ds = await d.dataSource(to.getTime());
      const out = await ksmRollouts(d.pool, (req) => ds.query(req), from, to, ro);
      ksmCache = { key, at: Date.now(), out };
      return out;
    } catch (e) {
      logger.warn('从 kube-state-metrics 推导发布失败，本次只用拓扑事件', {
        error: e instanceof Error ? e.message : e,
      });
      return [];
    }
  };

  const metricsChanges = new MetricsChanges({
    pool: d.pool,
    topology: d.topology,
    clusterId: d.clusterId,
    dataSource: (at) => d.dataSource(at),
    retirements: d.config.kubernetes.enabled && d.config.kubernetes.retirements,
    pendingSync: {
      enabled: d.config.pending_sync.enabled,
      lookbackMs: parseDuration('changes.pending_sync.lookback', d.config.pending_sync.lookback),
    },
    groupWithinMs: parseDuration('changes.kubernetes.group_within', d.config.kubernetes.group_within),
  });

  return async (clusterId: string, from: Date, to: Date): Promise<ChangeEvent[]> => {
    const stored = await changesInWindow(d.pool, clusterId, from, to);
    const own = clusterId === d.clusterId;
    // 未同步的提交可能早于变更窗口（漂移告警要持续很久才触发），按 change_id 并入，替换窗口内同一个提交
    const pending = own ? await metricsChanges.pendingSync(to) : [];
    const k = d.config.kubernetes;
    if (!k.enabled) {
      return mergeChanges(stored, pending);
    }
    const ro = {
      clusterId,
      revisionLabels: k.revision_labels,
      groupWithinMs: parseDuration('changes.kubernetes.group_within', k.group_within),
      preStepLabels: k.pre_step_labels,
    };
    const derived = await kubernetesRollouts(d.pool, from, to, ro);
    // informer 空窗时拓扑里没有的发布：从 kube-state-metrics 推导（ADR 0104 §11）；只对本集群，数据源不可用时跳过
    const fromKsm = k.ksm_fallback && own ? await ksmFallback(from, to, ro) : [];
    const retired = own ? await metricsChanges.retirements(from, to) : [];
    return mergeChanges([...stored, ...derived, ...fromKsm, ...retired], pending);
  };
}
