import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { hostname } from 'node:os';
import { setExternalLabels, type ResolvedRcaParams } from '@srenautix/core';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { parse as parseYaml } from 'yaml';
import { categoryOptions } from '../alerts/category.js';
import { alertService, type ServiceDeps } from '../alerts/service.js';
import { registerReadLimit } from '../api/read-limit.js';
import { registerAskRoutes } from '../api/routes-ask.js';
import { registerGoalTaskRoutes } from '../api/routes-goal-tasks.js';
import { registerGoalRoutes } from '../api/routes-goals.js';
import { registerKnowledgeRoutes } from '../api/routes-knowledge.js';
import { registerProposalRoutes } from '../api/routes-proposals.js';
import { registerResearchRoutes } from '../api/routes-research.js';
import { ChangesService } from '../changes/service.js';
import { buildEngineChanges } from '../changes/wire.js';
import type { NotifyService } from '../channels/service.js';
import { buildNotifyRuntime } from '../channels/wire.js';
import { loadServerConfig, opsRepositories, type ServerConfig } from '../config/server.js';
import { IntegrationRegistry } from '../console-bff/integrations.js';
import { registerAlertRoutes } from '../console-bff/routes-alerts.js';
import { registerEvalRoutes } from '../console-bff/routes-eval.js';
import { registerIncidentRoutes } from '../console-bff/routes-incidents.js';
import { apiTokenCaller, registerSystemRoutes } from '../console-bff/routes-system.js';
import { registerConsoleStatic } from '../console-bff/static.js';
import type { DetectorService } from '../detectors/service.js';
import { startDetectors } from '../detectors/wire.js';
import { registerEvents } from '../events/http.js';
import { OutboxListener } from '../events/listener.js';
import { kubeWarningsDeps } from '../export/kube-warnings-config.js';
import { registerExportRoutes } from '../export/routes.js';
import type { IssueReport, IssueService } from '../github/issues.js';
import { buildGitHubServices, wireIssueLoops } from '../github/wire.js';
import { scopeMatches } from '../identity/bindings.js';
import { registerMcpAudit } from '../identity/mcp-audit.js';
import { registerAuthRoutes } from '../identity/routes.js';
import { buildIdentity } from '../identity/wire.js';
import { incidentCorrections } from '../incident/corrections.js';
import { IncidentEngine } from '../incident/engine.js';
import { IncidentPipeline, listenIngest } from '../incident/pipeline.js';
import { startRecategorize } from '../incident/recategorize.js';
import { reconcileFromReader } from '../ingest/reconcile.js';
import { IngestService } from '../ingest/service.js';
import { suppressedAlerts } from '../ingest/store.js';
import { startIngestReconcile } from '../ingest/wire.js';
import { parseDuration, parseListen, readSecretFile } from '../kernel/files.js';
import { createApp } from '../kernel/http.js';
import { leaseLeader, neverLeader, singleLeader, type Leader } from '../kernel/leader.js';
import { configureLog, logger } from '../kernel/log.js';
import { Loops } from '../kernel/loops.js';
import { ServerMetrics, startMetricsServer, VERSION } from '../kernel/metrics.js';
import { AuditExporter, s3Client } from '../kernel/store/audit-export.js';
import { loadEd25519Private } from '../kernel/store/audit.js';
import { afterCorrections } from '../kernel/store/corrections.js';
import { purgeIdempotencyKeys } from '../kernel/store/idempotency.js';
import { migrateWhenReady } from '../kernel/store/migrate-when-ready.js';
import { migrateExpand, migrationsReady } from '../kernel/store/migrate.js';
import type { OutboxEvent } from '../kernel/store/outbox.js';
import { pgConfigFromEnv } from '../kernel/store/pg-env.js';
import { createPool, type PgConfig } from '../kernel/store/pool.js';
import { LearnedKnowledgeService } from '../knowledge/service.js';
import type { PgMessageSource, ReportSource } from '../notify/source.js';
import { keyringFrom, type Keyring } from '../proposals/assertion.js';
import { EvalCandidates } from '../proposals/candidates.js';
import { Catalog, DEFAULT_CATALOG_PATH } from '../proposals/catalog.js';
import { FeedbackService } from '../proposals/feedback.js';
import { Policies } from '../proposals/policy.js';
import { ProposalService } from '../proposals/service.js';
import { SpokeRelay } from '../proposals/spoke.js';
import { GitRepositoryTargets } from '../remediation/targets.js';
import { wireRemediationLoops } from '../remediation/wire.js';
import { KubeTools } from '../research/kube-tools.js';
import { Scheduler } from '../scheduler/admission.js';
import { WorkerEventMirror } from '../scheduler/worker-events.js';
import { KubeSkillReader } from '../skills/kube.js';
import { registerSkillRoutes } from '../skills/routes.js';
import { SkillService } from '../skills/service.js';
import { noveltyOptions } from '../stage-a/config.js';
import { PackEvidence, PackRules } from '../stage-a/pack-evidence.js';
import { evidenceCapabilities, EvidenceSource, PackRuntime } from '../stage-a/packs.js';
import { StageAService } from '../stage-a/service.js';
import { ComponentExpander, hintOf } from '../topology/expand.js';
import { startInformerTopology } from '../topology/informer.js';
import { TopologyOverrides } from '../topology/overrides.js';
import { ReaderProtocol } from '../topology/protocol.js';
import { ReaderClock, ReaderRequestQueue, registerReaderRoutes } from '../topology/reader-routes.js';
import { TopologyStore } from '../topology/store.js';
import { TopologyTargets } from '../topology/targets.js';
import { wireServerConditionLoop } from './server-conditions.js';
import { serverCorrections, serverTracks } from './server-schema.js';
import type { RoleArgs } from './types.js';

export { suppressedAlerts } from '../ingest/store.js';

export interface ServerHandle {
  app: FastifyInstance;
  pool: pg.Pool;
  config: ServerConfig;
  metrics: ServerMetrics;
  notify: NotifyService;
  pipeline: IncidentPipeline;
  ingest: IngestService;
  proposals: ProposalService;
  /** 事件 issue（issues.enabled）；关闭时为 null */
  issues: IssueService | null;
  /** 集群状态检测器（detectors.enabled）；关闭时为 null */
  detectors: DetectorService | null;
  leader: Leader;
  /** API 实际监听的地址（端口为 0 时由系统分配）。 */
  apiUrl: string;
  stop(): Promise<void>;
}

export interface BuildOptions {
  config: ServerConfig;
  pg: PgConfig;
  /** 不监听指标与探针端口（测试）。 */
  noAuxListeners?: boolean;
  /**
   * 测试用：通知与渠道回调使用的时钟（飞书回调的 5 分钟时效、编辑间隔与令牌桶）。状态库中的时间（提议 TTL 等）
   * 仍取 PostgreSQL 的 now()。
   */
  now?: () => number;
  /** 测试用：API 端口覆盖配置。 */
  apiListen?: { host: string; port: number };
  /**
   * all：接口、控制台与单活工作；api：不提供控制台静态文件；console：接口与控制台，不参与选主、
   * 不运行 informer（控制台单独扩容的副本，DESIGN §1.1）。命令行默认 all；在进程内组装（测试）时默认 api。
   */
  serve?: 'all' | 'api' | 'console';
}

/** 组装 server 角色的全部组件并启动 HTTP 接口与后台循环。 */
export async function buildServer(o: BuildOptions): Promise<ServerHandle> {
  const c = o.config;
  const serve = o.serve ?? 'api';
  configureLog(c.log_level, { role: 'server', cluster_id: c.cluster_id, serve });
  // 告警身份去掉 Prometheus 的 external labels：webhook、对账与 reader 快照共用（ADR 0117）
  setExternalLabels(c.ingest.external_labels);
  const metrics = new ServerMetrics('server', !o.noAuxListeners);
  const pool = createPool(o.pg, 'srenautix-server', c.database.pool_size, () =>
    metrics.pgStatementTimeouts.inc({ pool: 'server' }),
  );
  // db bootstrap 还没完成时重试并保持 not ready，而不是退出（ADR 0102）
  const applied = await migrateWhenReady('server', () => migrateExpand(pool, 'server', serverTracks), {
    probes: o.noAuxListeners ? null : parseListen('listen.probes', c.listen.probes),
  });
  if (applied.length) {
    logger.info('扩展迁移完成', { applied });
  }
  const startedAt = new Date();
  const abort = new AbortController();
  const signal = abort.signal;

  // 1. 身份认证与会话
  const identity = await buildIdentity({
    pool,
    identity: c.identity,
    callers: c.callers,
    publicUrl: c.public_url,
    apiTokenLookup: (t) => apiTokenCaller(pool, t),
  });

  // 2. 领域存储、拓扑与 GitHub 集成
  const catalog = Catalog.load();
  let policies = Policies.load(c.policies_dir);
  const topology = new TopologyStore(pool, (query, source, seconds) =>
    metrics.topologyQuery.observe({ query, source }, seconds),
  );
  const expander = new ComponentExpander(topology);
  const loadOverrides = () =>
    c.topology.overrides_dir ? TopologyOverrides.load(c.topology.overrides_dir) : TopologyOverrides.empty();
  let overrides = loadOverrides();

  let reports: ReportSource | null = null;
  const issueReport: IssueReport = (incidentId, language) => {
    if (!reports) {
      throw new Error('事件报告还没有初始化');
    }
    return reports.message(incidentId, language);
  };
  let messageSource: PgMessageSource | null = null;
  const issueExternal = (incidentId: string) => messageSource?.externalState(incidentId) ?? Promise.resolve(null);
  const { github, issues } = buildGitHubServices({
    pool,
    githubApp: c.github_app,
    issues: c.issues,
    opsRepositories: opsRepositories(c),
    businessRepository: c.optimization.repositories.business?.repo ?? null,
    notifyPrefix: c.notify.prefix,
    publicUrl: c.public_url,
    language: c.stage_a.language,
    metrics,
    topology,
    issueReport,
    issueExternal,
  });
  const targets = new GitRepositoryTargets(new TopologyTargets(pool), () => github);

  // 3. 领域包与阶段 A 证据引擎
  const prom = c.datasources.prometheus;
  const loki = c.datasources.loki;
  const packs = await PackRuntime.load({
    dirs: c.packs.dirs,
    only: c.packs.only ?? null,
    disabled: c.packs.disabled,
    lockFile: c.packs.lock_file ?? null,
    catalogPath: DEFAULT_CATALOG_PATH,
    capabilities: evidenceCapabilities(loki !== undefined),
    oci: c.packs.oci
      ? {
          sources: c.packs.oci.sources,
          cosign: c.packs.oci.cosign,
          oras: c.packs.oci.oras,
          cacheDir: c.packs.oci.cache_dir,
        }
      : null,
  });
  logger.info('领域包已加载', {
    packs: packs.set.packs.map((p) => p.name),
    disabled: packs.set.disabled,
    skipped_disabled: packs.skippedDisabled,
    failed: packs.failures.map((f) => f.name),
    lock_digest: packs.set.lockDigest,
  });
  const alertCatalog = packs.alertCatalog(categoryOptions(c.ingest.category_rules, metrics));
  const serviceDeps: ServiceDeps = {
    services: () => packs.set.services,
    componentTypes: () => packs.componentTypes(),
    componentType: (clusterId, key) => topology.componentType(clusterId, key),
    metrics,
  };
  const rcaParams = packs.rcaParams();
  const params = (): ResolvedRcaParams => rcaParams;
  const evidenceSource = await EvidenceSource.create(
    {
      id: 'prometheus',
      url: prom.url,
      dialect: prom.dialect,
      bearerTokenFile: prom.bearer_token_file ?? null,
      timeoutMs: parseDuration('datasources.prometheus.timeout', prom.timeout),
    },
    loki
      ? {
          id: 'loki',
          url: loki.url,
          bearerTokenFile: loki.bearer_token_file ?? null,
          caFile: loki.ca_file ?? null,
          tenant: loki.tenant ?? null,
          labels: loki.labels,
          timeoutMs: parseDuration('datasources.loki.timeout', loki.timeout),
        }
      : null,
  );
  const evidenceOptions = {
    locale: c.stage_a.language === 'zh' ? ('zh-CN' as const) : ('en' as const),
    concurrency: prom.concurrency,
    queryTimeoutMs: parseDuration('datasources.prometheus.timeout', prom.timeout),
    maxCardWindowMs: parseDuration('stage_a.card_window_max', c.stage_a.card_window_max),
    metricsRetentionMs: c.stage_a.metrics_retention
      ? parseDuration('stage_a.metrics_retention', c.stage_a.metrics_retention)
      : null,
    novelty: noveltyOptions(c.stage_a.novelty),
    genericAlertCondition: c.stage_a.generic_alert_condition,
  };
  const evidence = new PackEvidence(
    packs,
    evidenceSource,
    (clusterId, key) => topology.componentType(clusterId, key),
    evidenceOptions,
    metrics,
    (clusterId, key, alerts, at) =>
      expander.logicalCandidates(
        clusterId,
        key,
        alerts.map((a) => hintOf(a.labels)),
        at,
      ),
  );
  const rules = new PackRules(packs, metrics);

  // 4. 提议、审批、反馈、经验沉淀与准入调度
  const ap = c.approvals;
  const loadApproverKeys = (): Keyring | null => {
    if (!ap?.approver_keys_file) {
      return null;
    }
    try {
      return keyringFrom(parseYaml(readFileSync(ap.approver_keys_file, 'utf8')) as Parameters<typeof keyringFrom>[0]);
    } catch (e) {
      logger.error('审批人公钥文件不能加载，合规配置的 H 档审批不可用', {
        file: ap.approver_keys_file,
        error: e instanceof Error ? e.message : String(e),
      });
      return null;
    }
  };
  let approverKeys = loadApproverKeys();
  if (c.profile === 'compliance' && !approverKeys?.rpId) {
    logger.warn('合规配置没有可用的审批人通行密钥（approvals.approver_keys_file 的 webauthn 设置），H 档审批不可用');
  }
  const proposals = new ProposalService(
    pool,
    catalog,
    {
      profile: c.profile,
      signingKey: ap ? loadEd25519Private(readSecretFile('approvals.signing_key_file', ap.signing_key_file)) : null,
      keyId: ap?.key_id ?? 'none',
      assertionTtlMs: ap ? parseDuration('approvals.assertion_ttl', ap.assertion_ttl) : 15 * 60_000,
      proposalTtlMs: ap ? parseDuration('approvals.proposal_ttl', ap.proposal_ttl) : 2 * 3600_000,
      proposalTtlCapMs: ap ? parseDuration('approvals.proposal_ttl_cap', ap.proposal_ttl_cap) : 24 * 3600_000,
      hReauthMaxAgeMs: ap ? parseDuration('approvals.h_reauth_max_age', ap.h_reauth_max_age) : 5 * 60_000,
      approverKeys: () => approverKeys,
    },
    () => identity.bindings(),
    targets,
    () => policies,
    metrics,
  );
  const feedback = new FeedbackService(pool, metrics);
  const knowledge = new LearnedKnowledgeService(pool, topology);

  const sc = c.scheduler;
  const recoveryRetryIntervalMs = parseDuration('scheduler.recovery_retry_interval', sc.recovery_retry_interval);
  const scheduler = new Scheduler(
    pool,
    {
      slots: sc.slots,
      criticalReserved: sc.critical_reserved,
      maxRunsPerIncident: sc.max_runs_per_incident,
      runWindowMs: parseDuration('scheduler.run_window', sc.run_window),
      stageTimeoutMs: parseDuration('scheduler.stage_timeout', sc.stage_timeout),
      stormActiveAlerts: sc.storm_active_alerts,
      stormNewIncidents: sc.storm_new_incidents,
      stormWindowMs: parseDuration('scheduler.storm_window', sc.storm_window),
      stormTopRoots: sc.storm_top_roots,
      maxRecoveries: 2,
      autoBenignSkip: {
        enabled: sc.auto_benign_skip.enabled,
        minConfirmations: sc.auto_benign_skip.min_confirmations,
        windowMs: parseDuration('scheduler.auto_benign_skip.window', sc.auto_benign_skip.window),
      },
      businessImpactAlerts: c.notify.business_impact_alerts,
      recoveryRetryIntervalMs,
      recoveryMaxAttempts: sc.recovery_max_attempts,
    },
    metrics,
  );

  // 5. 选主与数据修正（ADR 0176）
  const holder = process.env.POD_NAME ?? hostname();
  const leader =
    serve === 'console'
      ? neverLeader()
      : afterCorrections(
          c.leader.mode === 'lease'
            ? leaseLeader({
                namespace: c.leader.namespace,
                name: c.leader.name,
                durationMs: parseDuration('leader.duration', c.leader.duration),
                kubeconfigPath: c.topology.kubeconfig,
                identity: holder,
              })
            : singleLeader(),
          pool,
          [...serverCorrections, ...incidentCorrections(alertCatalog)],
          holder,
        );
  if (serve !== 'console') {
    void startRecategorize({ pool, catalog: alertCatalog, service: serviceDeps, leader, holder, metrics, signal });
  }

  // 6. 通知编排与降级通道
  const notifyRuntime = buildNotifyRuntime({
    pool,
    clusterId: c.cluster_id,
    publicUrl: c.public_url,
    language: c.stage_a.language,
    notify: c.notify,
    links: c.links,
    alertCatalog,
    packs,
    catalog,
    topology,
    proposals,
    feedback,
    chatLinks: identity.chatLinks,
    bindings: () => identity.bindings(),
    params,
    evidenceSource,
    evidenceOptions,
    rules,
    leader,
    metrics,
    now: o.now,
  });
  reports = notifyRuntime.reports;
  messageSource = notifyRuntime.messageSource;
  const { notify, degradedLane } = notifyRuntime;
  scheduler.onEnded = () => notify.syncNow();

  // 7. 告警接入、变更关联、事件流水线与治理审计导出
  const ingest = new IngestService(
    pool,
    c.ingest.sources,
    { clusterId: c.cluster_id, selfLabel: c.ingest.self_label, watchdogAlertname: c.ingest.watchdog_alertname },
    {
      catalog: alertCatalog,
      nodes: topology,
      ksm: null,
      ruleExpr: () => undefined,
      chronic: () => false,
      override: (clusterId, labels) => overrides.match(clusterId, labels),
      service: (clusterId, s) => alertService(serviceDeps, clusterId, s),
    },
    metrics,
    (_clusterId, raws) => {
      degradedLane.ingest(raws, new Date());
      void degradedLane.run(new Date()).catch((e: unknown) => logger.error('降级通道发送失败', { error: e }));
    },
  );

  const engineChanges = buildEngineChanges({
    pool,
    topology,
    clusterId: c.cluster_id,
    config: c.changes,
    dataSource: (at) => evidenceSource.dataSource(at),
  });
  const engine = new IncidentEngine({
    pool,
    topology,
    params,
    changes: engineChanges,
    probes: async () => [],
    stale: proposals,
    metrics,
    suppressedAlerts: (cl, clusterId, ids) => suppressedAlerts(cl as pg.PoolClient, clusterId, ids),
    reopen: c.incidents.reopen.enabled
      ? { windowMs: parseDuration('incidents.reopen.window', c.incidents.reopen.window) }
      : undefined,
  });
  const stageA = new StageAService(
    pool,
    evidence,
    rules,
    proposals,
    metrics,
    () => packs.set.lockDigest,
    (cl, ids) => ingest.reresolve(cl, ids),
    c.notify.business_impact_alerts,
  );
  let degraded = false;
  const pipeline = new IncidentPipeline(c.cluster_id, engine, stageA, scheduler, pool, metrics, {
    changed: () => notify.syncNow(),
    degraded: (_id, e) => {
      degraded = true;
      logger.error('状态库不可用，进入降级通道', { error: e.message });
    },
    recovered: () => {
      degraded = false;
      degradedLane.recovered();
      void ingest.backfill().then((n) => logger.info('降级期间的告警已补写', { alerts: n }));
      void notify.backfill().then((n) => logger.info('降级期间的消息已补写', { messages: n }));
    },
  });
  const origRecompute = engine.recompute.bind(engine);
  engine.recompute = async (clusterId: string) => {
    const r = await origRecompute(clusterId);
    degradedLane.snapshot(r.state);
    return r;
  };

  const changes = new ChangesService(
    pool,
    c.changes.sources,
    { github, defaultClusterId: c.cluster_id, sqlAudit: c.changes.sql_audit },
    parseDuration('changes.lookback', c.changes.lookback),
    () => void pipeline.kick().catch((e: unknown) => logger.error('事件流水线失败', { error: e })),
  );

  const listener = new OutboxListener(o.pg, 'srenautix-server');
  listener.start();

  const workerToken = c.worker ? readSecretFile('worker.token_file', c.worker.token_file) : null;
  const worker = c.worker && workerToken ? { url: c.worker.url.replace(/\/+$/, ''), token: workerToken } : null;

  const s3 = c.audit.s3;
  const exporter = new AuditExporter(
    pool,
    s3
      ? {
          client: s3Client({
            endpoint: s3.endpoint,
            region: s3.region,
            bucket: s3.bucket,
            prefix: s3.prefix,
            accessKey: readSecretFile('audit.s3.access_key_file', s3.access_key_file),
            secretKey: readSecretFile('audit.s3.secret_key_file', s3.secret_key_file),
            forcePathStyle: s3.force_path_style,
          }),
          bucket: s3.bucket,
          prefix: s3.prefix,
        }
      : null,
    loadEd25519Private(readSecretFile('audit.checkpoint_key_file', c.audit.checkpoint_key_file)),
    `${c.cluster_id}-governance`,
  );
  let auditStatus = { sink: (s3 ? 's3' : 'pg') as 's3' | 'pg', lagSeconds: 0 };
  exporter.runLoop(30_000, parseDuration('audit.checkpoint_interval', c.audit.checkpoint_interval), signal, (st) => {
    auditStatus = st;
    metrics.auditExportLag.set({ chain: 'governance' }, st.lagSeconds);
  });

  // 8. HTTP 路由注册与监听
  const app = await createApp({ bodyLimit: 8 << 20, trustProxy: true });
  registerMcpAudit(app, pool, () => identity.callers);
  registerReadLimit(app, metrics.apiRateLimited);
  app.get('/healthz', async () => ({ status: 'ok' }));
  app.get('/readyz', async (_req, reply) => {
    const ok = await migrationsReady(pool, 'server', serverTracks);
    return reply.code(ok ? 200 : 503).send({ status: ok ? 'ready' : 'not_ready' });
  });
  registerAuthRoutes(app, {
    pool,
    sessions: identity.sessions,
    auth: identity.auth,
    localAdmin: identity.localAdmin,
    oidc: identity.oidc,
    chatLinks: identity.chatLinks,
    profile: c.profile,
    publicUrl: c.public_url,
    metrics,
  });
  ingest.registerRoutes(app);
  registerEvents(app, {
    pool,
    schema: 'server',
    owner: 'server',
    listener,
    onServed: (mode, n) => metrics.eventsServed.inc({ mode }, n),
    authorize: async (req) => {
      const { scopes } = await identity.auth.reader(req);
      if (scopes === 'all') {
        return () => true;
      }
      return (e: OutboxEvent) =>
        scopes.some((b) => b.scope.clusters.includes('*') || b.scope.clusters.includes(e.cluster_id)) ||
        scopes.some((b) => scopeMatches(b, { cluster: e.cluster_id, namespace: null, labels: {} }));
    },
  });
  registerProposalRoutes(app, { pool, auth: identity.auth, proposals, catalog, policies: () => policies });
  registerGoalRoutes(app, { auth: identity.auth });
  registerGoalTaskRoutes(app, { pool, auth: identity.auth });

  const sk = c.skills;
  const skillKube = sk.enabled.some((n) => sk.grants[n] && 'kube.read' in sk.grants[n]!)
    ? new KubeSkillReader(c.kube_reads.kubeconfig ?? c.topology.kubeconfig)
    : null;
  const businessLayout = c.optimization.repositories.business;
  const skills = new SkillService({
    pool,
    config: sk,
    clusterId: c.cluster_id,
    hostVersion: VERSION,
    packs: () => packs.set,
    engine: evidenceSource.engine,
    dataSource: (at) => evidenceSource.dataSource(at),
    kube: skillKube,
    kubeLimits: { tailLines: c.kube_reads.tail_lines, maxBytes: c.kube_reads.max_bytes },
    github,
    repos: {
      business: businessLayout ? { repo: businessLayout.repo, default_branch: businessLayout.default_branch } : null,
      ops: c.issues?.repo ?? null,
    },
    logsAvailable: loki !== undefined,
    repoMaxPerHour: sk.max_issues_per_hour ?? c.issues?.max_per_hour ?? 3,
    lang: c.stage_a.language === 'zh' ? 'zh-CN' : 'en',
    titlePrefix: (sk.title_prefix ?? c.notify.prefix).trim(),
    consoleUrl: c.public_url,
    registry: metrics.registry,
    ownerOf: (clusterId, key) => topology.ownerOf(clusterId, key, new Date()),
    storm: () => scheduler.stormMode,
  });
  await skills.reload();
  registerSkillRoutes(app, { auth: identity.auth, skills, clusterId: c.cluster_id });
  registerResearchRoutes(app, {
    pool,
    auth: identity.auth,
    scheduler,
    topology,
    feedback,
    catalog,
    listener,
    worker,
    packs,
    knowledge,
    templates: evidence,
    locale: evidenceOptions.locale,
    clusterId: c.cluster_id,
    kube: c.kube_reads.enabled
      ? new KubeTools(c.kube_reads.kubeconfig ?? c.topology.kubeconfig, {
          tailLines: c.kube_reads.tail_lines,
          maxBytes: c.kube_reads.max_bytes,
        })
      : null,
    changes: engineChanges,
    stageA,
    expander,
    dispositionFacts: {
      lookup: {
        concrete: (clusterId, key, at, hints) => expander.concrete(clusterId, key, at, hints),
        componentType: (clusterId, key) => topology.componentType(clusterId, key),
        componentTypes: () => packs.componentTypes(),
        owner: (clusterId, key, at) => topology.ownerOf(clusterId, key, at),
        managers: (clusterId, key, at) => topology.targets(clusterId, key, 'managed_by', at),
      },
      categories: c.remediation.enabled && github ? c.remediation.categories : [],
      impactAlerts: c.notify.business_impact_alerts,
    },
  });
  registerAskRoutes(app, { pool, auth: identity.auth, scheduler });
  registerKnowledgeRoutes(app, { pool, auth: identity.auth, knowledge, packs, locale: evidenceOptions.locale });
  registerIncidentRoutes(app, {
    pool,
    auth: identity.auth,
    feedback,
    topology,
    evidence,
    worker,
    services: () => packs.set.services,
    componentTypes: () => packs.componentTypes(),
    businessImpactAlerts: () => c.notify.business_impact_alerts,
  });
  registerExportRoutes(app, {
    pool,
    auth: identity.auth,
    kubeWarnings: async () =>
      kubeWarningsDeps(c, { metrics: await evidenceSource.metrics(Date.now()), placements: topology }),
  });
  registerEvalRoutes(app, { pool, auth: identity.auth, candidates: new EvalCandidates(pool) });
  registerAlertRoutes(app, {
    pool,
    auth: identity.auth,
    selfLabel: c.ingest.self_label,
    watchdogAlertname: c.ingest.watchdog_alertname,
  });
  registerSystemRoutes(app, {
    pool,
    auth: identity.auth,
    config: c,
    catalog,
    policies: () => policies,
    proposals,
    targets,
    topology,
    exporter,
    worker,
    packs,
    github,
    issues,
    changesIn: engineChanges,
    integrations: IntegrationRegistry.fromConfig({
      pool,
      config: c,
      packs,
      catalog,
      evidence: evidenceSource,
      changes,
      telegram: notify.telegram?.adapter.client ?? null,
      feishu: notify.feishu?.client ?? null,
      oidc: identity.oidc,
      approverKeys: () => approverKeys,
    }),
  });
  new SpokeRelay(pool, listener, catalog).registerRoutes(app, identity.auth);
  const readerProtocol = new ReaderProtocol();
  const readerClock = new ReaderClock();
  const readerRequests = new ReaderRequestQueue(pool, readerProtocol);
  registerReaderRoutes(app, {
    pool,
    auth: identity.auth,
    store: topology,
    protocol: readerProtocol,
    requests: readerRequests,
    clock: readerClock,
    onHealth: c.detectors.enabled
      ? (clusterId, objects, complete, observedAt) => detectors!.report(clusterId, objects, complete, observedAt)
      : null,
    onAlertSnapshot: async (clusterId, snap) => {
      const r = await reconcileFromReader(
        pool,
        clusterId,
        snap,
        ingest,
        metrics,
        c.ingest.self_label,
        c.ingest.watchdog_alertname,
      );
      if (r.added || r.resolved) {
        logger.info('reader 告警对账修正', { cluster_id: clusterId, added: r.added, resolved: r.resolved });
      }
    },
  });
  notify.registerRoutes(app);
  if (serve !== 'api') {
    registerConsoleStatic(app, c.console.dir);
  }

  const listen =
    o.apiListen ??
    (() => {
      const l = parseListen('listen.api', c.listen.api);
      return { host: l.host ?? '0.0.0.0', port: l.port };
    })();
  const apiUrl = await app.listen({ host: listen.host, port: listen.port });
  const aux: Server[] = [];
  if (!o.noAuxListeners) {
    const m = parseListen('listen.metrics', c.listen.metrics);
    aux.push(startMetricsServer(metrics.registry, m.host, m.port));
    const p = parseListen('listen.probes', c.listen.probes);
    const probes = createServer((req, res) => {
      if (req.url === '/healthz') {
        res.writeHead(200).end('ok');
        return;
      }
      if (req.url === '/readyz') {
        migrationsReady(pool, 'server', serverTracks)
          .then((ok) => res.writeHead(ok ? 200 : 503).end(ok ? 'ready' : 'not ready'))
          .catch((e: Error) => res.writeHead(503).end(e.message));
        return;
      }
      res.writeHead(404).end();
    });
    probes.listen(p.port, p.host);
    aux.push(probes);
  }

  // 9. 后台循环（默认只在主实例上做事；上一轮没有结束时跳过这一轮，kernel/loops.ts）
  const loops = new Loops(leader, (what) => metrics.loopSkipped.inc({ loop: what }));
  const every = (ms: number, fn: () => Promise<unknown>, what: string) => loops.every(ms, fn, what);
  every(15_000, () => pipeline.kick(), '事件流水线');
  listenIngest(
    o.pg,
    () => {
      if (leader.isLeader()) {
        void pipeline.kick().catch((e: unknown) => logger.error('事件流水线失败', { error: e }));
      }
    },
    signal,
  );
  every(30_000, () => proposals.expire(), '提议过期检查');
  // 模型恢复与额度耗尽后定期补研判（ADR 0209）：轮询巡检到期事件（受单事件 recovery_retry_interval 冷却控制），每轮最多补 5 个
  every(
    Math.max(1_000, Math.min(5 * 60_000, recoveryRetryIntervalMs)),
    async () => {
      const recovered = await scheduler.recoverModelFailures(5);
      if (recovered.length) {
        logger.info('模型恢复后补研判', { incidents: recovered });
      }
    },
    '模型恢复后补研判',
  );

  loops.every(skills.reloadMs, () => skills.reload(), '技能重新加载', { leaderOnly: false });
  every(
    skills.intervalMs,
    async () => {
      await skills.metricTriggersOnce();
      await skills.alertTriggersOnce();
      const objects = informer?.healthObjects() ?? null;
      if (objects) {
        await skills.kubeTriggersOnce(objects as unknown as Parameters<SkillService['kubeTriggersOnce']>[0]);
      }
      await skills.tickOnce(signal);
    },
    '技能的触发、运行与投递',
  );
  void leader
    .acquired()
    .then(() => skills.recover())
    .catch((e: unknown) => logger.error('技能运行的恢复失败', { error: e }));

  const xr = c.notify.digest.external_roots;
  wireRemediationLoops({
    pool,
    config: c.remediation,
    github,
    issues,
    feedback,
    proposals,
    packs,
    topology,
    expander,
    dataSource: (at) => evidenceSource.dataSource(at),
    notifyPrefix: c.notify.prefix,
    publicUrl: c.public_url,
    language: c.stage_a.language,
    externalAlerts: xr.enabled
      ? { components: xr.components, alertLabels: xr.alert_labels }
      : { components: [], alertLabels: {} },
    metrics,
    loops,
  });

  if (c.stage_a.recompute_per_minute > 0) {
    every(
      60_000,
      async () => {
        for (const id of await stageA.stale(c.cluster_id, c.stage_a.recompute_per_minute)) {
          await stageA.recompute(id, 'pack_change');
        }
      },
      '领域包变化后的阶段 A 重算',
    );
  }
  if (changes.configured) {
    every(parseDuration('changes.interval', c.changes.interval), () => changes.syncOnce(), '变更源同步');
    void leader
      .acquired()
      .then(() => changes.syncOnce())
      .catch((e: unknown) => logger.error('变更源同步失败', { error: e }));
  }
  if (issues && github && c.issues) {
    wireIssueLoops({
      pool,
      github,
      issues,
      config: c.issues,
      notifyPrefix: c.notify.prefix,
      publicUrl: c.public_url,
      language: c.stage_a.language,
      proposals,
      metrics,
      loops,
    });
  }
  every(3600_000, () => purgeIdempotencyKeys(pool), '幂等键清理');
  every(3600_000, () => identity.sessions.purgeExpired(), '会话清理');
  const topologyRetentionMs = parseDuration('topology.history_retention', c.topology.history_retention);
  every(
    3600_000,
    async () => {
      const r = await topology.compact(topologyRetentionMs);
      metrics.topologyCompacted.inc(r.deleted);
      if (r.deleted || r.backfilled) {
        logger.info('拓扑历史已压缩', { deleted: r.deleted, backfilled: r.backfilled });
      }
    },
    '拓扑历史压缩',
  );
  every(
    60_000,
    async () => {
      const d = await scheduler.queueDepth();
      for (const [k, v] of Object.entries(d)) {
        metrics.researchQueue.set({ state: k }, v);
      }
    },
    '队列指标',
  );
  every(
    60_000,
    async () => {
      identity.reloadBindings();
      policies = Policies.load(c.policies_dir);
      overrides = loadOverrides();
      approverKeys = loadApproverKeys();
    },
    '重新加载角色绑定与策略',
  );

  const reconcile = startIngestReconcile({
    pool,
    clusterId: c.cluster_id,
    config: c.ingest,
    usesReader: c.topology.source === 'reader',
    ingest,
    leader,
    metrics,
    signal,
  });

  if (worker) {
    new WorkerEventMirror(pool, worker.url, worker.token, () => notify.syncNow(), metrics).run(signal);
  }

  let informer: Awaited<ReturnType<typeof startInformerTopology>> | null = null;
  if (c.topology.source === 'informer' && serve !== 'console') {
    informer = startInformerTopology({
      store: topology,
      clusterId: c.cluster_id,
      kubeconfigPath: c.topology.kubeconfig,
      signal,
      componentTypes: packs.componentTypes(),
      conventions: packs.conventions(),
    });
  }

  const detectors = startDetectors({
    pool,
    config: c.detectors,
    clusterId: c.cluster_id,
    ingest,
    metrics,
    active: () => leader.isLeader() && !signal.aborted,
    healthObjects: () => informer?.healthObjects() ?? null,
    loops,
  });

  wireServerConditionLoop({
    pool,
    config: c,
    startedAt,
    ingest,
    reconcile,
    evidenceSource,
    changes,
    packs,
    skills,
    scheduler,
    issues,
    degraded: () => degraded,
    auditStatus: () => auditStatus,
    metrics,
    loops,
  });

  await notify.start(signal);
  void leader
    .acquired()
    .then(() => pipeline.kick().catch((e: unknown) => logger.error('事件流水线失败', { error: e })));
  logger.info('server 已启动', { api: apiUrl, profile: c.profile, cluster_id: c.cluster_id });

  return {
    app,
    pool,
    config: c,
    metrics,
    notify,
    pipeline,
    ingest,
    proposals,
    issues,
    detectors,
    leader,
    apiUrl,
    async stop() {
      abort.abort();
      loops.stop();
      await notify.stop();
      await informer?.stop();
      await leader.stop();
      await app.close();
      for (const s of aux) {
        s.close();
      }
      await listener.stop();
      await changes.close();
      await pool.end();
    },
  };
}

/** `--role=server` 入口。 */
export async function run(args: RoleArgs): Promise<void> {
  const config = loadServerConfig(args.configPath);
  const h = await buildServer({
    config,
    pg: pgConfigFromEnv(process.env, config.database.password_file),
    serve: args.serve,
  });
  const shutdown = (sig: string) => {
    logger.info('收到信号，停止 server', { signal: sig });
    void h.stop().then(() => process.exit(0));
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}
