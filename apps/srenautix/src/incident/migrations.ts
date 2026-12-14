import type { Track } from '../kernel/store/migrate.js';

export const incidentTrack: Track = {
  track: 'incident',
  migrations: [
    {
      version: 1,
      name: 'incidents, versions, members, aliases, stage A reports, research mirror and queue',
      phase: 'expand',
      sql: `
-- 事件（DESIGN §2.2）：事件引擎是唯一写入方；body 是契约 Incident 的当前版本全文
CREATE TABLE server.incidents (
  incident_id uuid PRIMARY KEY,
  cluster_id text NOT NULL,
  label text NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  state text NOT NULL CHECK (state IN ('firing', 'resolved', 'merged')),
  severity text NOT NULL,
  first_firing_at timestamptz NOT NULL,
  ended_at timestamptz,
  root_component text,
  suppressed boolean NOT NULL DEFAULT false,
  observability_blind boolean NOT NULL DEFAULT false,
  split_from uuid,
  merged_into uuid,
  body jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cluster_id, label)
);
CREATE INDEX incidents_state_idx ON server.incidents (cluster_id, state, first_firing_at DESC);
CREATE INDEX incidents_updated_idx ON server.incidents (updated_at DESC);

-- 每个版本的全文，GET /v1/incidents/{ref}?version= 与研判引用的版本从这里取
CREATE TABLE server.incident_versions (
  incident_id uuid NOT NULL REFERENCES server.incidents (incident_id),
  version integer NOT NULL,
  body jsonb NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (incident_id, version)
);

-- 成员关系按版本（DESIGN §2.2）：left_version 为空表示仍是成员
CREATE TABLE server.incident_members (
  incident_id uuid NOT NULL REFERENCES server.incidents (incident_id),
  alert_id text NOT NULL,
  joined_version integer NOT NULL,
  left_version integer,
  PRIMARY KEY (incident_id, alert_id, joined_version)
);
CREATE INDEX incident_members_alert_idx ON server.incident_members (alert_id) WHERE left_version IS NULL;

-- 合并：from → into；旧 id 与旧标签经此解析
CREATE TABLE server.incident_aliases (
  from_incident_id uuid PRIMARY KEY,
  from_label text NOT NULL,
  cluster_id text NOT NULL,
  into_incident_id uuid NOT NULL,
  at_version integer NOT NULL,
  merged_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_aliases_label_idx ON server.incident_aliases (cluster_id, from_label);
CREATE INDEX incident_aliases_into_idx ON server.incident_aliases (into_incident_id);

-- 阶段 A 报告（DESIGN §7.1）
CREATE TABLE server.stage_a_reports (
  report_id uuid PRIMARY KEY,
  incident_id uuid NOT NULL REFERENCES server.incidents (incident_id),
  incident_version integer NOT NULL,
  disposition text NOT NULL,
  evidence_fingerprint text NOT NULL,
  degraded boolean NOT NULL,
  body jsonb NOT NULL,
  first_firing_at timestamptz NOT NULL,
  rendered_at timestamptz NOT NULL,
  UNIQUE (incident_id, incident_version)
);
CREATE INDEX stage_a_reports_incident_idx ON server.stage_a_reports (incident_id, incident_version DESC);

-- worker 研判结果在 server 侧的镜像（来自 worker 的 /v1/events），用于消息、收件箱与提议绑定
CREATE TABLE server.research_runs (
  run_id uuid PRIMARY KEY,
  incident_id uuid NOT NULL,
  incident_version integer NOT NULL,
  reason text NOT NULL,
  state text NOT NULL,
  disposition text,
  conclusion_level text,
  root_component text,
  summary text,
  evidence_fingerprint text,
  output jsonb,
  error jsonb,
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX research_runs_incident_idx ON server.research_runs (incident_id, started_at DESC);

-- 阶段 B 队列（DESIGN §7.5）：(incident_id, incident_version, reason) 唯一；worker 经 API 认领，server 以 SKIP LOCKED 分配
CREATE TABLE server.research_queue (
  run_id uuid PRIMARY KEY,
  incident_id uuid NOT NULL,
  incident_version integer NOT NULL,
  reason text NOT NULL,
  severity text NOT NULL,
  absorbed integer NOT NULL DEFAULT 0,
  is_new boolean NOT NULL,
  state text NOT NULL CHECK (state IN ('queued', 'leased', 'done', 'superseded', 'skipped')),
  skip_reason text,
  worker_id text,
  lease_expires_at timestamptz,
  deadline_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (incident_id, incident_version, reason)
);
CREATE INDEX research_queue_ready_idx ON server.research_queue (state, enqueued_at) WHERE state IN ('queued', 'leased');
CREATE INDEX research_queue_incident_idx ON server.research_queue (incident_id, enqueued_at DESC);

-- worker 事件流的消费游标
CREATE TABLE server.event_cursors (
  consumer text PRIMARY KEY,
  cursor text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 抑制规则（DESIGN §12.3）：只影响 SreNautix 自己的消息与研判，必须设过期时间
CREATE TABLE server.suppressions (
  id uuid PRIMARY KEY,
  cluster_id text NOT NULL,
  matchers jsonb NOT NULL,
  reason text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
`,
    },
    {
      version: 2,
      name: 'evidence fingerprint hysteresis state',
      phase: 'expand',
      sql: `
-- 证据指纹的迟滞状态（packages/core observeFingerprint）：连续两次一致才视为变化
ALTER TABLE server.incidents ADD COLUMN fingerprint_state jsonb;
`,
    },
    {
      version: 3,
      name: 'component display names',
      phase: 'expand',
      sql: `
-- 组件的可读名称（ADR 0101）：阶段 A 按领域包的 display_name 来源求出，只用于显示，组件键不变
CREATE TABLE server.component_names (
  cluster_id text NOT NULL,
  component text NOT NULL,
  display_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cluster_id, component)
);
`,
    },
    {
      version: 4,
      name: 'pack lock of each stage A report',
      phase: 'expand',
      sql: `
-- 阶段 A 报告计算时加载的领域包（pack.lock 摘要）：领域包变化后据此找出需要重算的事件（ADR 0107）
ALTER TABLE server.stage_a_reports ADD COLUMN pack_lock text;
`,
    },
    {
      version: 5,
      name: 'research mirror reason from the queue',
      phase: 'expand',
      sql: `
-- 研判镜像的原因改为取队列里的入队原因（ADR 0142）：之前 worker 的事件不带原因，镜像一律记成 new_incident。
-- 已有的记录按队列补正（队列里没有的保持原样）
UPDATE server.research_runs r SET reason = q.reason
  FROM server.research_queue q WHERE q.run_id = r.run_id AND r.reason <> q.reason;
`,
    },
    {
      version: 6,
      name: 'first rendering time of each stage A report',
      phase: 'expand',
      sql: `
-- 阶段 A 报告第一次生成的时刻（ADR 0159）：领域包变化、研判前刷新与手动重算会覆盖 rendered_at，
-- first_rendered_at 只在报告第一次写入时设置。已有的报告按 outbox 里这个版本最早的 stage_a.reported 补上，
-- outbox 里没有的取 rendered_at。默认值 now() 让滚动升级期间旧版本写入的报告也有值
ALTER TABLE server.stage_a_reports ADD COLUMN first_rendered_at timestamptz;
UPDATE server.stage_a_reports s SET first_rendered_at = o.at
  FROM (SELECT (payload->>'incident_id')::uuid AS incident_id, (payload->>'incident_version')::int AS incident_version,
               min(occurred_at) AS at
          FROM server.outbox WHERE type = 'stage_a.reported' GROUP BY 1, 2) o
 WHERE o.incident_id = s.incident_id AND o.incident_version = s.incident_version;
UPDATE server.stage_a_reports SET first_rendered_at = rendered_at WHERE first_rendered_at IS NULL;
ALTER TABLE server.stage_a_reports ALTER COLUMN first_rendered_at SET DEFAULT now();
ALTER TABLE server.stage_a_reports ALTER COLUMN first_rendered_at SET NOT NULL;
`,
    },
    {
      version: 7,
      name: 'terminal state records with reason codes',
      phase: 'expand',
      sql: `
-- 终态记录（ADR 0172、0173）：通知的送达、最后一次编辑、放弃与不推送的决定，阶段 A 的失败与缺失，不进入阶段 B 的版本，
-- 事件 issue 的结果，事件的恢复、重开、抑制与写入失败。原因码取 contract/reason-codes.json，级别按登记表读出，不存库。
-- once_key 不为空时同一事件、同一阶段、同一原因码、同一 once_key 只写一次。只加表，N-1 版本照常运行
CREATE TABLE server.incident_reasons (
  id bigserial PRIMARY KEY,
  incident_id uuid NOT NULL,
  incident_version integer,
  stage text NOT NULL,
  code text NOT NULL,
  detail text,
  ref text,
  once_key text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_reasons_incident_idx ON server.incident_reasons (incident_id, at);
CREATE UNIQUE INDEX incident_reasons_once_idx ON server.incident_reasons (incident_id, stage, code, once_key)
  WHERE once_key IS NOT NULL;
`,
    },
    {
      version: 8,
      name: 'incident categories',
      phase: 'expand',
      sql: `
-- 事件的类别与主类别（ADR 0183，契约 2.46.0），与 body 中的 categories、primary_category 相同，供 GET /v1/incidents 按类别筛选。
-- 只加列与索引：N-1 版本写入时不认识这两列，它们保持为空；本版本取得主实例之后由数据修正 incident/categories 补上
ALTER TABLE server.incidents ADD COLUMN categories text[];
ALTER TABLE server.incidents ADD COLUMN primary_category text;
CREATE INDEX incidents_categories_idx ON server.incidents USING gin (categories);
`,
    },
    {
      version: 9,
      name: 'incident series key for reopening recurrences and reusing their issue',
      phase: 'expand',
      sql: `
-- 系列键（ADR 0184）：<根因组件>|<仍在的成员告警的告警名，去重排序>，事件引擎每次写入时按事件内容求出。同一系列在
-- incidents.reopen.window 内复发时重开原事件，事件 issue 复用同一系列已开的 issue。只加列与索引（ADR 0176），这一版
-- 之前写入的事件为 null，不参与按系列重开；N-1 版本照常运行
ALTER TABLE server.incidents ADD COLUMN series_key text;
CREATE INDEX incidents_series_idx ON server.incidents (cluster_id, series_key, ended_at) WHERE series_key IS NOT NULL;
`,
    },
    {
      version: 10,
      name: 'recategorization runs keyed by the category inputs fingerprint',
      phase: 'expand',
      sql: `
-- 类别解析输入变化后的重新分类（ADR 0183 §4）：每次完成的重新分类一行，记下当时的输入指纹与改动的行数。
-- 取得主实例的进程求出的指纹与最近一行不同时重新分类；只加表，N-1 版本不读写它
CREATE TABLE server.incident_recategorizations (
  id bigserial PRIMARY KEY,
  fingerprint text NOT NULL,
  holder text NOT NULL,
  incidents integer NOT NULL,
  alerts integer NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz NOT NULL DEFAULT now()
);
`,
    },
    {
      version: 11,
      name: 'incident services and business domain',
      phase: 'expand',
      sql: `
-- 事件的服务与业务领域（ADR 0193，契约 2.53.0），与 body 中的同名字段相同，供 GET /v1/incidents 按业务领域与服务筛选、
-- 收件箱按业务领域分组。只加列与索引（ADR 0176）：N-1 版本写入时不认识这四列，它们保持为空；本版本取得主实例之后
-- 由重新归类（incident/recategorize.ts）补上
ALTER TABLE server.incidents ADD COLUMN services text[];
ALTER TABLE server.incidents ADD COLUMN primary_service text;
ALTER TABLE server.incidents ADD COLUMN primary_service_source text;
ALTER TABLE server.incidents ADD COLUMN business_domain text;
CREATE INDEX incidents_services_idx ON server.incidents USING gin (services);
CREATE INDEX incidents_business_domain_idx ON server.incidents (cluster_id, business_domain, first_firing_at DESC);
`,
    },
    {
      version: 12,
      name: 'incident claims',
      phase: 'expand',
      sql: `
-- 事件的认领与放下（ADR 0195）：只追加。当前处理人是每个事件最近一条记录为 claim 时的主体；放下记 release。
-- 只加表（ADR 0176），N-1 版本不读写它
CREATE TABLE server.incident_claim_events (
  id bigserial PRIMARY KEY,
  incident_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('claim', 'release')),
  principal_id text NOT NULL,
  channel text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_claim_events_incident_idx ON server.incident_claim_events (incident_id, id DESC);
`,
    },
    {
      version: 13,
      name: 'research mirror state check',
      phase: 'expand',
      sql: `
-- 状态列只接受契约里的取值（契约枚举与这里的列表由 test/unit/state-checks.test.ts 核对）。NOT VALID：只约束新写入，
-- 不扫描已有的行，已有数据里出现意外取值时迁移也不会失败（ADR 0176：N-1 版本写入的取值相同）
ALTER TABLE server.research_runs ADD CONSTRAINT research_runs_state_check
  CHECK (state IN ('queued', 'hypothesize', 'discriminate', 'conclude', 'completed', 'stage_a_only', 'failed', 'superseded'))
  NOT VALID;
`,
    },
    {
      version: 14,
      name: 'allow periodic model_recovered retries per incident version',
      phase: 'expand',
      sql: `
-- 放宽 model_recovered 的唯一约束（ADR 0209、ADR 0176）：常规原因保持 (incident_id, incident_version, reason) 唯一；
-- model_recovered 改为仅对活跃态（queued、leased）互斥，允许在冷却间隔后按新 run_id 定时补研判。
-- N-1 版本通过 SELECT 判重而非 ON CONFLICT，放宽约束完全兼容
ALTER TABLE server.research_queue
  DROP CONSTRAINT IF EXISTS research_queue_incident_id_incident_version_reason_key;
CREATE UNIQUE INDEX IF NOT EXISTS research_queue_unique_reason_idx
  ON server.research_queue (incident_id, incident_version, reason)
  WHERE reason <> 'model_recovered';
CREATE UNIQUE INDEX IF NOT EXISTS research_queue_active_recovery_idx
  ON server.research_queue (incident_id, incident_version)
  WHERE reason = 'model_recovered' AND state IN ('queued', 'leased');
`,
    },
  ],
};
