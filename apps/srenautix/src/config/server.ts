import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { upgradeMatchers } from '../alerts/business-impact.js';
import { changesConfig } from '../changes/config.js';
import { detectorsConfig } from '../detectors/config.js';
import { kubeEventsConfig } from '../export/kube-events.js';
import { githubAppConfig, issuesConfig } from '../github/config.js';
import { callersConfig, identityConfig } from '../identity/config.js';
import { incidentsConfig } from '../incident/config.js';
import { ingestConfig } from '../ingest/config.js';
import { auditConfig, clusterId, duration, kubeReadsConfig, path, url } from '../kernel/config-schema.js';
import { ConfigError, parseDuration } from '../kernel/files.js';
import { logger } from '../kernel/log.js';
import { notifyConfig } from '../notify/config.js';
import { DEFAULT_OPTIMIZATION, optimizationConfig } from '../optimize/config.js';
import { approvalsConfig } from '../proposals/config.js';
import { remediationConfig } from '../remediation/config.js';
import { schedulerConfig } from '../scheduler/config.js';
import { DEFAULT_SKILLS, skillsConfig } from '../skills/config.js';
import { packsConfig, stageAConfig } from '../stage-a/config.js';
import { topologyConfig } from '../topology/config.js';

export type { IngestSourceConfig } from '../ingest/config.js';

export const datasourcesConfig = z
  .object({
    prometheus: z
      .object({
        url,
        dialect: z.enum(['promql', 'metricsql']).default('promql'),
        bearer_token_file: path.optional(),
        concurrency: z.number().int().min(1).max(64).default(8),
        timeout: duration.default('10s'),
      })
      .strict(),
    loki: z
      .object({
        url,
        bearer_token_file: path.optional(),
        ca_file: path.optional(),
        tenant: z.string().min(1).optional(),
        labels: z
          .object({
            namespace: z.string().min(1).default('namespace'),
            pod: z.string().min(1).default('pod'),
            container: z.string().min(1).default('container'),
            cluster: z.string().min(1).nullable().default(null),
          })
          .strict()
          .default({ namespace: 'namespace', pod: 'pod', container: 'container', cluster: null }),
        timeout: duration.default('15s'),
        kube_events: kubeEventsConfig,
      })
      .strict()
      .optional(),
  })
  .strict();

export const serverConfigSchema = z
  .object({
    cluster_id: clusterId,
    profile: z.enum(['observe', 'standard', 'compliance']).default('standard'),
    log_level: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    public_url: url,
    // 通知与 issue 中证据的链接（ADR 0125）：模板占位符 {query}、{query_json}、{from}、{to}、{from_ms}、{to_ms}、{range}、{revision}
    links: z
      .object({
        metrics_explore_url: url.optional(),
        logs_explore_url: url.optional(),
        alertmanager_url: url.optional(),
        argocd_url: url.optional(),
        git_commit_url: url.optional(),
      })
      .strict()
      .default({}),
    listen: z
      .object({
        api: z.string().default(':8080'),
        metrics: z.string().default(':9090'),
        probes: z.string().default(':8081'),
      })
      .strict()
      .default({ api: ':8080', metrics: ':9090', probes: ':8081' }),
    integrations: z.object({ dir: path.optional() }).strict().default({}),
    console: z
      .object({ dir: path.default('/app/web/console/dist') })
      .strict()
      .default({ dir: '/app/web/console/dist' }),
    database: z
      .object({
        password_file: path.default('/etc/srenautix/secrets/db/password'),
        pool_size: z.number().int().min(2).max(64).default(10),
      })
      .strict()
      .default({ password_file: '/etc/srenautix/secrets/db/password', pool_size: 10 }),
    leader: z
      .discriminatedUnion('mode', [
        z.object({ mode: z.literal('single') }).strict(),
        z
          .object({
            mode: z.literal('lease'),
            namespace: z.string().min(1),
            name: z.string().default('srenautix-server-leader'),
            duration: duration.default('15s'),
          })
          .strict(),
      ])
      .default({ mode: 'single' }),
    worker: z.object({ url, token_file: path }).strict().optional(),
    policies_dir: path.optional(),
    ingest: ingestConfig,
    packs: packsConfig,
    datasources: datasourcesConfig,
    topology: topologyConfig,
    changes: changesConfig,
    detectors: detectorsConfig,
    kube_reads: kubeReadsConfig,
    remediation: remediationConfig,
    github_app: githubAppConfig.optional(),
    optimization: optimizationConfig.default(DEFAULT_OPTIMIZATION),
    skills: skillsConfig.default(DEFAULT_SKILLS),
    issues: issuesConfig.optional(),
    incidents: incidentsConfig,
    stage_a: stageAConfig,
    scheduler: schedulerConfig,
    notify: notifyConfig,
    approvals: approvalsConfig.optional(),
    callers: callersConfig,
    identity: identityConfig,
    audit: auditConfig,
  })
  .strict();

export type ServerConfig = z.infer<typeof serverConfigSchema>;

/**
 * server 经 GitHub App 访问的 ops 角色仓库（ADR 0146 §6.4）：事件 issue、修复补丁、变更源与拓扑覆盖 PR 的仓库。
 * 配置了业务仓库时，请求白名单按仓库取角色，这里之外的仓库一律拒绝
 */
export function opsRepositories(c: ServerConfig): string[] {
  return [
    ...(c.issues ? [c.issues.repo] : []),
    ...Object.values(c.remediation.repositories).map((r) => r.repo),
    ...c.changes.sources.map((s) => s.repo),
    ...(c.topology.override_pr ? [c.topology.override_pr.repo] : []),
  ];
}

export function loadServerConfig(path: string): ServerConfig {
  let raw: unknown;
  try {
    raw = parseYaml(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new ConfigError(`配置文件 ${path} 不可读或不是合法 YAML：${(e as Error).message}`);
  }
  return parseServerConfig(raw);
}

/**
 * 解析之前的兼容与明确拒绝：
 * - kind: git 的变更源不支持（hub 镜像不带 git，ADR 0096），给出改用 kind: github 的说明；
 * - 2.5 版的 topology.override_pr.github（App 身份与仓库写在一起）迁移到 github_app 与 topology.override_pr；
 * - 业务影响告警（ADR 0166）：notify.digest.external_roots.business_impact.alert_labels 与 notify.business_impact_alerts
 *   中标签条件本身的项转换为匹配器，返回弃用说明；
 * - remediation.categories 中的 topology_coverage（ADR 0171）去掉，返回弃用说明。
 */
export function upgradeRaw(raw: unknown): { raw: unknown; deprecated: string[] } {
  if (!raw || typeof raw !== 'object') {
    return { raw, deprecated: [] };
  }
  const r = structuredClone(raw) as Record<string, unknown>;
  const deprecated: string[] = [];
  const notify = r.notify as Record<string, unknown> | undefined;
  if (notify && typeof notify === 'object') {
    const xr = (notify.digest as { external_roots?: { business_impact?: Record<string, unknown> } } | undefined)
      ?.external_roots;
    const bi = xr?.business_impact;
    const legacyLabels = bi && typeof bi === 'object' ? bi.alert_labels : undefined;
    const up = upgradeMatchers(notify.business_impact_alerts, legacyLabels, {
      current: 'notify.business_impact_alerts',
      legacy: 'notify.digest.external_roots.business_impact.alert_labels',
    });
    if (up.value !== undefined) {
      notify.business_impact_alerts = up.value;
    }
    if (bi && typeof bi === 'object') {
      delete bi.alert_labels;
    }
    deprecated.push(...up.deprecated);
  }
  const remediation = r.remediation as { categories?: unknown } | undefined;
  if (Array.isArray(remediation?.categories) && remediation.categories.includes('topology_coverage')) {
    remediation.categories = remediation.categories.filter((x: unknown) => x !== 'topology_coverage');
    deprecated.push(
      'remediation.categories 中的 topology_coverage 已忽略：拓扑与领域包覆盖的缺口不再开自愈 PR，改为每个缺口一个 issue（issues 开启时，ADR 0171）',
    );
  }
  const changes = r.changes as { sources?: Array<{ id?: unknown; kind?: unknown }> } | undefined;
  for (const src of changes?.sources ?? []) {
    if (src?.kind === 'git') {
      throw new ConfigError(
        `变更源 ${String(src.id)}：kind: git 不支持（hub 镜像不带 git，ADR 0096）。托管在 GitHub 上的仓库改用 kind: github（repo、branch、paths，经 github_app 读取）`,
      );
    }
  }
  const topo = r.topology as { override_pr?: { github?: Record<string, unknown> } } | undefined;
  const legacy = topo?.override_pr?.github;
  if (legacy && typeof legacy === 'object') {
    const { api_base, app_id, installation_id, private_key_file, repo, base_branch, dir } = legacy;
    if (r.github_app === undefined) {
      r.github_app = Object.fromEntries(
        Object.entries({ api_base, app_id, installation_id, private_key_file }).filter(([, v]) => v !== undefined),
      );
    }
    topo!.override_pr = Object.fromEntries(
      Object.entries({ repo, base_branch, dir }).filter(([, v]) => v !== undefined),
    ) as typeof legacy;
  }
  return { raw: r, deprecated };
}

export function parseServerConfig(raw: unknown): ServerConfig {
  const up = upgradeRaw(raw);
  for (const d of up.deprecated) {
    logger.warn('server 配置使用了弃用的写法', { detail: d });
  }
  const r = serverConfigSchema.safeParse(up.raw);
  if (!r.success) {
    throw new ConfigError(
      `server 配置不合法：${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('；')}`,
    );
  }
  const c = r.data;
  if (c.notify.telegram?.enabled && c.notify.telegram.updates === 'webhook' && !c.notify.telegram.webhook_secret_file) {
    throw new ConfigError('notify.telegram.updates=webhook 需要 webhook_secret_file');
  }
  const period = parseDuration('notify.digest.external_roots.period', c.notify.digest.external_roots.period);
  if (period < 5 * 60_000 || period > 24 * 3_600_000) {
    throw new ConfigError('notify.digest.external_roots.period 必须在 5m 与 24h 之间');
  }
  const grace = parseDuration('notify.digest.external_roots.grace', c.notify.digest.external_roots.grace);
  if (grace > 120_000) {
    throw new ConfigError('notify.digest.external_roots.grace 必须在 0s 与 120s 之间');
  }
  const ids = c.ingest.sources.map((s) => s.id);
  if (new Set(ids).size !== ids.length) {
    throw new ConfigError('ingest.sources 的 id 不能重复');
  }
  if (c.profile !== 'observe' && !c.approvals) {
    throw new ConfigError(`profile=${c.profile} 需要 approvals 配置（服务签名密钥）`);
  }
  if (c.scheduler.critical_reserved >= c.scheduler.slots) {
    throw new ConfigError('scheduler.critical_reserved 必须小于 slots');
  }
  if (c.packs.only !== undefined && c.packs.disabled.length > 0) {
    throw new ConfigError('packs.only 与 packs.disabled 不能同时设置');
  }
  if (c.optimization.enabled) {
    throw new ConfigError('主动优化（optimization.enabled）已退役，请设为 false 或移除该开关');
  }
  if (!c.github_app) {
    if (c.issues?.enabled) {
      throw new ConfigError('issues.enabled 需要 github_app（GitHub App 的安装令牌，不用个人令牌）');
    }
    if (c.changes.sources.length) {
      throw new ConfigError('kind: github 的变更源需要 github_app');
    }
    if (c.optimization.repositories.business) {
      throw new ConfigError('optimization.repositories.business 需要 github_app（与 ops 仓库共用同一个安装）');
    }
  }
  const business = c.optimization.repositories.business?.repo.toLowerCase();
  if (business && opsRepositories(c).some((r) => r.toLowerCase() === business)) {
    throw new ConfigError(
      `optimization.repositories.business 的仓库 ${c.optimization.repositories.business?.repo} 同时是 ops 仓库（issues、remediation、changes 或 topology.override_pr）`,
    );
  }
  const srcIds = [...c.changes.sources.map((x) => x.id), ...c.changes.sql_audit.map((x) => x.id)];
  if (new Set(srcIds).size !== srcIds.length) {
    throw new ConfigError('changes.sources 与 changes.sql_audit 的 id 不能重复');
  }
  for (const s of c.changes.sql_audit) {
    const ids = s.queries.map((q) => q.id);
    if (new Set(ids).size !== ids.length) {
      throw new ConfigError(`changes.sql_audit ${s.id}：queries 的 id 不能重复`);
    }
  }
  return c;
}
