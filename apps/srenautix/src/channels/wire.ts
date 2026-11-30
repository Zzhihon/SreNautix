import { matchTypeByName, type AlertCatalog, type ResolvedRcaParams } from '@srenautix/core';
import type pg from 'pg';
import type { Bindings } from '../identity/bindings.js';
import type { ChatLinks } from '../identity/chat-links.js';
import { parseDuration } from '../kernel/files.js';
import type { Leader } from '../kernel/leader.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import { ServerNotifyActions } from '../notify/actions.js';
import { composeMessage } from '../notify/compose.js';
import { externalRootSettings, type NotifyConfig } from '../notify/config.js';
import { ExternalRoots, externalTypeLookup, pgImpactAlerts, topologyPaths } from '../notify/external.js';
import { PgMessageSource, ReportSource } from '../notify/source.js';
import type { Catalog } from '../proposals/catalog.js';
import type { FeedbackService } from '../proposals/feedback.js';
import type { ProposalService } from '../proposals/service.js';
import { DegradedLane } from '../stage-a/degraded.js';
import { PackEvidence, type PackEvidenceOptions, type PackRules } from '../stage-a/pack-evidence.js';
import type { EvidenceSource, PackRuntime } from '../stage-a/packs.js';
import type { TopologyStore } from '../topology/store.js';
import { NotifyService } from './service.js';

export interface NotifyWireDeps {
  pool: pg.Pool;
  clusterId: string;
  publicUrl: string;
  language: 'zh' | 'en';
  notify: NotifyConfig;
  links: {
    metrics_explore_url?: string;
    logs_explore_url?: string;
    alertmanager_url?: string;
    argocd_url?: string;
    git_commit_url?: string;
  };
  alertCatalog: AlertCatalog;
  packs: PackRuntime;
  catalog: Catalog;
  topology: TopologyStore;
  proposals: ProposalService;
  feedback: FeedbackService;
  chatLinks: ChatLinks;
  bindings: () => Bindings;
  params: () => ResolvedRcaParams;
  evidenceSource: EvidenceSource;
  evidenceOptions: PackEvidenceOptions;
  rules: PackRules;
  leader: Leader;
  metrics: ServerMetrics;
  now?: () => number;
}

/** 组装事件报告生成、外部上游周期汇总、多渠道通知编排与状态库不可用时的降级通道。 */
export function buildNotifyRuntime(d: NotifyWireDeps): {
  reports: ReportSource;
  messageSource: PgMessageSource;
  notify: NotifyService;
  degradedLane: DegradedLane;
} {
  const reports = new ReportSource(
    d.pool,
    d.feedback,
    d.topology,
    {
      alertTitle: (a, language) => {
        const title = d.alertCatalog.lookup(a.labels)?.entry.title;
        return title ? localized(title, language) : null;
      },
      serviceTitle: (id, language) => {
        const s = d.packs.set.services.service(id);
        const pick = (v: { 'zh-CN'?: string; en?: string }) => localized(v, language) ?? id;
        return s ? { domain: pick(s.business_domain_title), service: pick(s.title) } : null;
      },
      // 结论块的“若持续，波及”（ADR 0211）：消息合成是同步的，组件类型按 kind、命名空间与名称匹配，不查拓扑节点上的记录
      objectService: (o, language) => {
        const services = d.packs.set.services;
        const id = services.ofObject({
          ...o,
          componentType: matchTypeByName(o.kind, o.namespace, o.name, d.packs.componentTypes())?.id ?? null,
        });
        const s = id ? services.service(id) : undefined;
        return s ? { title: localized(s.title, language) ?? s.id, tier: s.tier } : null;
      },
      actionVerify: (actionId) => {
        const v = d.catalog.get(actionId)?.verify;
        return v ? { windowSeconds: v.window_seconds, checks: v.checks.map((x) => x.description) } : null;
      },
      links: {
        metricsExploreUrl: d.links.metrics_explore_url ?? null,
        logsExploreUrl: d.links.logs_explore_url ?? null,
        alertmanagerUrl: d.links.alertmanager_url ?? null,
        argocdUrl: d.links.argocd_url ?? null,
        gitCommitUrl: d.links.git_commit_url ?? null,
      },
    },
    { prefix: d.notify.prefix, consoleUrl: d.publicUrl, timeZone: d.notify.time_zone },
    (clusterId, key, at) => d.topology.ownerOf(clusterId, key, at),
  );

  const xr = d.notify.digest.external_roots;
  const bi = xr.business_impact;
  const externalRoots = xr.enabled
    ? new ExternalRoots(
        pgImpactAlerts(d.pool),
        externalRootSettings(xr, d.notify.business_impact_alerts),
        externalTypeLookup(
          () => d.packs.componentTypes(),
          (clusterId, key) => d.topology.componentType(clusterId, key),
        ),
        topologyPaths(
          (clusterId, seeds, t, hops) => d.topology.subgraph(clusterId, seeds, t, null, hops),
          bi.topology_hops,
          d.now ?? Date.now,
        ),
        d.now ?? Date.now,
      )
    : null;

  const messageSource = new PgMessageSource(
    d.pool,
    {
      prefix: d.notify.prefix,
      consoleUrl: d.publicUrl,
      severities: d.notify.severities,
      resolvedRetentionMs: parseDuration('notify.resolved_retention', d.notify.resolved_retention),
      businessImpactAlerts: d.notify.business_impact_alerts,
    },
    d.proposals,
    reports,
    externalRoots,
  );

  const notify = new NotifyService({
    pool: d.pool,
    config: d.notify,
    publicUrl: d.publicUrl,
    source: messageSource,
    actions: new ServerNotifyActions(d.pool, d.proposals, d.feedback, d.chatLinks, d.bindings),
    metrics: d.metrics,
    isLeader: () => d.leader.isLeader(),
    acquired: () => d.leader.acquired(),
    ...(d.now ? { now: d.now } : {}),
  });

  const degradedLane: DegradedLane = new DegradedLane(
    {
      clusterId: d.clusterId,
      severities: d.notify.severities,
    },
    d.alertCatalog,
    d.params,
    // 降级通道不查状态库：组件类型取最后一轮成功对账时的内存拓扑
    new PackEvidence(
      d.packs,
      d.evidenceSource,
      async (_clusterId: string, key: string): Promise<string | null> => degradedLane.componentTypeOf(key),
      d.evidenceOptions,
      d.metrics,
    ),
    d.rules,
    {
      sendDegraded: async ({ incident, stageA: report, alerts: own }) => {
        const { message, targets } = composeMessage({
          incident,
          stageA: report,
          alerts: own,
          research: null,
          researchPending: false,
          stageAOnlyReason: null,
          proposals: [],
          feedback: null,
          prefix: d.notify.prefix,
          consoleUrl: d.publicUrl,
          language: d.language,
        });
        return notify.sendDirect({
          incidentId: incident.incident_id,
          clusterId: incident.cluster_id,
          label: incident.label,
          severity: incident.severity,
          state: incident.state,
          firstFiringAt: new Date(incident.first_firing_at),
          endedAt: incident.ended_at ? new Date(incident.ended_at) : null,
          lane: incident.state === 'resolved' ? 'recovery' : 'urgent',
          message,
          targets,
          language: d.language,
        });
      },
    },
    d.metrics,
  );

  return { reports, messageSource, notify, degradedLane };
}

/** 领域包的本地化文字取消息的语言，缺失时取另一种；都没有时为 null */
function localized(v: { 'zh-CN'?: string; en?: string }, language: 'zh' | 'en'): string | null {
  return (language === 'zh' ? (v['zh-CN'] ?? v.en) : (v.en ?? v['zh-CN'])) ?? null;
}
