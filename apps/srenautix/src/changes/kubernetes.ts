import type { ChangeEvent, TopologyNode } from '@srenautix/contract';
import type { ReleaseSpan } from '@srenautix/core';
import type { Queryable } from '../kernel/store/pool.js';

// 从拓扑事件推导 Kubernetes 的发布变更（ADR 0104）：不需要额外的集成，informer 与 reader 写入的拓扑事件里
// 已经有工作负载的版本信号：
// - 工作负载（Deployment、StatefulSet、DaemonSet）的版本标签变化（默认 app.kubernetes.io/version、helm.sh/chart，
//   可配置，例如 CCHP 的 cchp.io/release-id）；回滚到旧 ReplicaSet 时没有新 ReplicaSet，只能靠这一条看出来；
// - 新出现的 ReplicaSet（Pod 模板变化），归到它的 Deployment。
// 同一时间段（默认 2 分钟内）、同一版本取值或同一个管理它们的 Argo/Flux 应用的变化合成一次发布，目标是这些工作负载
// 与管理它们的应用。结果是 changes/v1 的 ChangeEvent（source kubernetes、kind rollout），和变更源的变更一起参与收敛。
// 没有属主、也没有后续发布的一次性 Job（停在迁移这一步的发布）自成一次变更（kind other，ADR 0140）。
// 版本标签绕了一圈回到原值、或新旧版本相同的标签变化不是发布（ADR 0142）。

export interface WorkloadEvent {
  seq: number;
  op: 'node_upsert' | 'node_delete';
  key: string;
  kind: string;
  valid_from: string;
  body: TopologyNode;
  /** 同一个 key 在这次之前的最后一个版本；没有时为 null（第一次出现） */
  previous: TopologyNode | null;
  /** ReplicaSet 与 Job 的属主（owned_by）；其他为 null */
  owner: string | null;
  /** 属主在这个 ReplicaSet 出现之前就已经在拓扑中（首次同步时同时出现的旧 ReplicaSet 不算发布） */
  ownerSeenBefore?: boolean;
  /**
   * 管理这个对象的应用（managed_by），例如 Application.argoproj.io:argocd/shop。ReplicaSet 取它的属主的，
   * Job 取它自己的
   */
  managers: string[];
}

export interface RolloutOptions {
  clusterId: string;
  revisionLabels: readonly string[];
  /** 合成一次发布的时间范围 */
  groupWithinMs: number;
  /** 发布之前多久之内新建的 Job 可以作为它的前置步骤（默认 30 分钟，ADR 0104 §13） */
  preStepWithinMs?: number;
  /**
   * 属于这个对象（Job 或 ReplicaSet，沿 owned_by）的 Pod 的镜像，已按 normalizeImage 规整；没有数据时为 null。
   * 不提供时第 2 档（镜像）始终没有数据
   */
  images?: (owner: string) => readonly string[] | null;
  /**
   * 拓扑中的 Argo CD Application 键。Job 没有 managed_by 边、但带 Argo 的标签跟踪 `app.kubernetes.io/instance` 时，
   * 按名称唯一匹配到 Application 作为它的管理应用（PreSync 等 hook 不在 Application 的 status.resources 里）
   */
  argoApplications?: readonly string[];
  /**
   * 前置 Job 按版本标签关联时比较的标签（changes.kubernetes.pre_step_labels，例如 CCHP 的 cchp.io/release-id），
   * 默认不启用。Job 上的取值与发布的新 ReplicaSet（Pod 模板）或工作负载上的同名标签比较
   */
  preStepLabels?: readonly string[];
}

/** 前置 Job 关联到发布的依据（changes/v1 的 attachments.basis） */
export type AttachmentBasis = 'managed_by' | 'revision_label' | 'image' | 'namespace_window';

/** Argo CD 标签跟踪方式写入的标签，值是 Application 的名称 */
export const ARGO_INSTANCE_LABEL = 'app.kubernetes.io/instance';

export const DEFAULT_PRE_STEP_WITHIN_MS = 30 * 60_000;

export const DEFAULT_REVISION_LABELS = ['app.kubernetes.io/version', 'helm.sh/chart'] as const;
export const WORKLOAD_KINDS = ['Deployment', 'StatefulSet', 'DaemonSet'] as const;

interface Atom {
  time: number;
  seq: number;
  target: string;
  /** 新 ReplicaSet 时是它的键（镜像比较用） */
  replicaSet: string | null;
  managers: string[];
  /** 版本标签的新取值（只取第一个变化的标签）；新 ReplicaSet 时为 Pod 模板的哈希 */
  revision: string | null;
  /** 版本标签的旧取值；不是版本标签的变化时为 null */
  previousRevision: string | null;
  fromLabel: boolean;
  /** 版本标签的变化：这次之前与之后全部版本标签的取值（没有的记为空串），用来识别绕了一圈回到原值的抖动；其他为 null */
  labelsBefore: Record<string, string> | null;
  labelsAfter: Record<string, string> | null;
  /** 工作负载或新 ReplicaSet 上 preStepLabels 的取值（有值的），用于按版本标签关联前置 Job */
  stepLabels: Record<string, string>;
  describe: string;
}

function revisionChange(
  e: WorkloadEvent,
  labels: readonly string[],
): { label: string; from: string; to: string } | null {
  if (!e.previous) {
    return null;
  }
  for (const l of labels) {
    const from = e.previous.labels?.[l] ?? '';
    const to = e.body.labels?.[l] ?? '';
    if (from !== to) {
      return { label: l, from, to };
    }
  }
  return null;
}

const short = (key: string) => key.slice(key.indexOf('/') + 1);

/** 全部版本标签的取值，没有的记为空串 */
const revisionValues = (
  labels: Readonly<Record<string, string | undefined>> | undefined,
  keys: readonly string[],
): Record<string, string> => Object.fromEntries(keys.map((k) => [k, labels?.[k] ?? '']));

const sameValues = (a: Record<string, string> | null, b: Record<string, string> | null): boolean =>
  a !== null &&
  b !== null &&
  Object.keys(a).length === Object.keys(b).length &&
  Object.keys(a).every((k) => a[k] === b[k]);

/**
 * 版本标签的抖动不是发布（ADR 0142）：同一工作负载上连续的版本标签变化，从第一次起 groupWithinMs 之内回到第一次变化之前的取值
 * （例如 CCHP 的 cchp.io/release-id 被 Argo 同步短暂去掉又加回：canary-x → 无 → canary-x），这几次变化都去掉。
 * 工作负载最后的版本与之前相同，没有任何东西被换掉。Pod 模板变化（新 ReplicaSet、新 ControllerRevision）不在这里，照常算发布。
 * 输入按时间排序
 */
function dropLabelFlaps(atoms: readonly Atom[], withinMs: number): Atom[] {
  const drop = new Set<Atom>();
  const byTarget = new Map<string, Atom[]>();
  for (const a of atoms) {
    if (a.fromLabel) {
      byTarget.set(a.target, [...(byTarget.get(a.target) ?? []), a]);
    }
  }
  for (const xs of byTarget.values()) {
    let i = 0;
    while (i < xs.length) {
      const first = xs[i]!;
      let back = -1;
      for (let j = i; j < xs.length && xs[j]!.time - first.time <= withinMs; j++) {
        if (sameValues(first.labelsBefore, xs[j]!.labelsAfter)) {
          back = j;
          break;
        }
      }
      if (back < 0) {
        i++;
        continue;
      }
      xs.slice(i, back + 1).forEach((a) => drop.add(a));
      i = back + 1;
    }
  }
  return atoms.filter((a) => !drop.has(a));
}

interface PreStep {
  time: number;
  seq: number;
  key: string;
  namespace: string | null;
  managers: string[];
  labels: Readonly<Record<string, string | undefined>>;
  /** 属主（owned_by）；CronJob 创建的 Job 不在这里 */
  owner: string | null;
}

/** 对象标签中 keys 里有值的部分 */
const labelValues = (labels: Readonly<Record<string, string | undefined>> | undefined, keys: readonly string[]) =>
  Object.fromEntries(keys.flatMap((k) => (labels?.[k] ? [[k, labels[k]!]] : [])));

const namespaceOf = (key: string): string | null => {
  const rest = key.slice(key.indexOf(':') + 1);
  return rest.includes('/') ? rest.slice(0, rest.indexOf('/')) : null;
};

/** 拓扑事件 → 发布变更；结果按时间排序，change_id 只依赖输入，重复计算结果相同 */
export function deriveRollouts(events: readonly WorkloadEvent[], o: RolloutOptions): ChangeEvent[] {
  const atoms: Atom[] = [];
  const jobs: PreStep[] = [];
  for (const e of events) {
    if (e.op !== 'node_upsert') {
      continue;
    }
    const time = Date.parse(e.valid_from);
    // 新建的 Job（CronJob 创建的除外）：可能是发布的前置步骤（迁移、预检），在下面按三档依据关联
    if (e.kind === 'Job') {
      if (e.previous === null && !(e.owner ?? '').startsWith('CronJob:') && !jobs.some((j) => j.key === e.key)) {
        // 没有 managed_by 边时，按 Argo 的标签跟踪找管理应用：名称唯一匹配拓扑中的 Application
        let managers = e.managers;
        const instance = e.body.labels?.[ARGO_INSTANCE_LABEL];
        if (!managers.length && instance && o.argoApplications) {
          const hits = o.argoApplications.filter((k) => k.slice(k.lastIndexOf('/') + 1) === instance);
          managers = hits.length === 1 ? hits : [];
        }
        jobs.push({
          time,
          seq: e.seq,
          key: e.key,
          namespace: e.body.namespace ?? namespaceOf(e.key),
          managers,
          labels: e.body.labels ?? {},
          owner: e.owner,
        });
      }
      continue;
    }
    if ((WORKLOAD_KINDS as readonly string[]).includes(e.kind)) {
      const r = revisionChange(e, o.revisionLabels);
      if (r) {
        atoms.push({
          time,
          seq: e.seq,
          target: e.key,
          replicaSet: null,
          managers: e.managers,
          revision: r.to || null,
          previousRevision: r.from || null,
          fromLabel: true,
          labelsBefore: revisionValues(e.previous?.labels, o.revisionLabels),
          labelsAfter: revisionValues(e.body.labels, o.revisionLabels),
          stepLabels: labelValues(e.body.labels, o.preStepLabels ?? []),
          describe: `${short(e.key)}：${r.label} ${r.from || '（无）'} → ${r.to || '（无）'}`,
        });
      }
    } else if (e.kind === 'ReplicaSet' && e.previous === null && e.owner && e.ownerSeenBefore !== false) {
      atoms.push({
        time,
        seq: e.seq,
        target: e.owner,
        replicaSet: e.key,
        managers: e.managers,
        revision: e.body.labels?.['pod-template-hash'] ?? null,
        previousRevision: null,
        fromLabel: false,
        labelsBefore: null,
        labelsAfter: null,
        // 新 ReplicaSet 的 Pod 模板标签带着这次发布的版本标签（例如 CCHP 的 cchp.io/release-id）
        stepLabels: labelValues(e.body.labels, o.preStepLabels ?? []),
        describe: `${short(e.owner)}：新的 ReplicaSet ${e.body.name}`,
      });
    } else if (e.kind === 'ControllerRevision' && e.previous === null && e.owner && e.ownerSeenBefore !== false) {
      // StatefulSet 的新 update revision（只来自 kube-state-metrics 回退，ADR 0104 §11）：与新 ReplicaSet 相同，是一次模板变化
      atoms.push({
        time,
        seq: e.seq,
        target: e.owner,
        replicaSet: null,
        managers: e.managers,
        revision: e.body.name,
        previousRevision: null,
        fromLabel: false,
        labelsBefore: null,
        labelsAfter: null,
        stepLabels: {},
        describe: `${short(e.owner)}：新的版本 ${e.body.name}`,
      });
    }
  }
  atoms.sort((a, b) => a.time - b.time || a.seq - b.seq);
  const grouped: Atom[][] = [];
  for (const a of dropLabelFlaps(atoms, o.groupWithinMs)) {
    const g = grouped.find(
      (x) =>
        a.time - x[0]!.time <= o.groupWithinMs &&
        x.some(
          (y) =>
            y.target === a.target ||
            (a.revision !== null && y.revision === a.revision) ||
            y.managers.some((m) => a.managers.includes(m)),
        ),
    );
    if (g) {
      g.push(a);
    } else {
      grouped.push([a]);
    }
  }
  // 只有版本标签变化、版本的新旧取值相同的一组也不算发布（ADR 0142）：标签在两个工作负载之间来回，或抖动跨过了上面的判定
  const groups = grouped.filter((g) => !labelOnlyNoop(g));
  const attached = attachPreSteps(groups, jobs, o);
  const rollouts = groups.map((g, gi) => {
    const first = g[0]!;
    const workloads = [...new Set(g.map((a) => a.target))];
    const managers = [...new Set(g.flatMap((a) => a.managers))].sort();
    const pre = attached.get(gi) ?? [];
    // 版本：优先取版本标签的新取值，没有时取 Pod 模板哈希；不唯一时为 null
    const pick = (fromLabel: boolean) => [
      ...new Set(
        g
          .filter((a) => a.fromLabel === fromLabel)
          .map((a) => a.revision)
          .filter((r): r is string => r !== null),
      ),
    ];
    const revisions = pick(true).length ? pick(true) : pick(false);
    // 旧版本：版本标签的旧取值，唯一时才写出（用于识别回退到更早的版本）
    const previous = [
      ...new Set(
        g
          .filter((a) => a.fromLabel)
          .map((a) => a.previousRevision)
          .filter((r): r is string => r !== null),
      ),
    ];
    const lines = [
      ...pre.map((p) => `前置 Job ${short(p.job.key)}（${BASIS_TEXT[p.basis]}）`),
      ...new Set(g.map((a) => a.describe)),
    ];
    const start = Math.min(first.time, ...pre.map((p) => p.job.time));
    const change: ChangeEvent = {
      // change_id 仍取第一个工作负载变化的序号：挂上前置 Job 不改变变更的身份
      change_id: `kubernetes:${o.clusterId}:${first.seq}`,
      source: 'kubernetes',
      kind: 'rollout',
      refs: managers,
      revision: revisions.length === 1 ? revisions[0]! : null,
      actor: null,
      time: new Date(start).toISOString(),
      link: null,
      targets: [...workloads.sort(), ...pre.map((p) => p.job.key).sort(), ...managers],
      summary: lines.join('；').slice(0, 500),
    };
    if (revisions.length === 1 && pick(true).length && previous.length === 1) {
      change.previous_revision = previous[0]!;
    }
    if (pre.length) {
      change.attachments = pre.map((p) => ({ target: p.job.key, basis: p.basis }));
    }
    return change;
  });
  return [...rollouts, ...standaloneJobs(groups, jobs, attached, o)].sort(
    (a, b) => a.time.localeCompare(b.time) || a.change_id.localeCompare(b.change_id),
  );
}

/** 一组变化全部来自版本标签，并且合成之后的版本与旧版本相同（都唯一且非空） */
function labelOnlyNoop(g: readonly Atom[]): boolean {
  if (!g.every((a) => a.fromLabel)) {
    return false;
  }
  const to = new Set(g.map((a) => a.revision).filter((r): r is string => r !== null));
  const from = new Set(g.map((a) => a.previousRevision).filter((r): r is string => r !== null));
  return to.size === 1 && from.size === 1 && [...to][0] === [...from][0];
}

/**
 * 停在前置步骤的发布（ADR 0140）：没有属主的一次性 Job（kubectl create、发布流水线直接创建的迁移与预检）没有挂到任何发布，
 * 并且之后 preStepWithinMs 之内同一命名空间没有发布时，自成一次变更。迁移失败时发布到不了工作负载，推导不出发布，
 * 发布流水线的告警（没有对象）与 Job 的失败告警就没有变更可归，Job 访问的数据库也进不了候选。
 * Operator 与 Helm 创建的 Job（有属主）是它们的内部步骤，CronJob 的 Job 是例行任务，都不算。
 * change_id 取 Job 的序号，与发布的（第一个工作负载变化的序号）不冲突；之后出现发布并挂上这个 Job 时，它成为发布的一部分，
 * 这次变更不再生成
 */
function standaloneJobs(
  groups: readonly Atom[][],
  jobs: readonly PreStep[],
  attached: ReadonlyMap<number, ReadonlyArray<{ job: PreStep }>>,
  o: RolloutOptions,
): ChangeEvent[] {
  const within = o.preStepWithinMs ?? DEFAULT_PRE_STEP_WITHIN_MS;
  const used = new Set([...attached.values()].flatMap((xs) => xs.map((x) => x.job.key)));
  const followed = (j: PreStep) =>
    groups.some((g) => {
      const start = g[0]!.time;
      return (
        start >= j.time &&
        start - j.time <= within &&
        j.namespace !== null &&
        g.some((a) => namespaceOf(a.target) === j.namespace)
      );
    });
  return jobs
    .filter((j) => j.owner === null && !used.has(j.key) && !followed(j))
    .map((j) => ({
      change_id: `kubernetes:${o.clusterId}:${j.seq}`,
      source: 'kubernetes',
      kind: 'other',
      refs: [...j.managers].sort(),
      revision: null,
      actor: null,
      time: new Date(j.time).toISOString(),
      link: null,
      targets: [j.key, ...[...j.managers].sort()],
      summary: `一次性 Job ${short(j.key)}（没有属主，之后 ${Math.round(within / 60_000)} 分钟内同一命名空间没有发布）`,
    }));
}

const BASIS_TEXT: Record<AttachmentBasis, string> = {
  managed_by: '与发布由同一个应用管理',
  revision_label: '版本标签与发布的相同',
  image: '镜像与发布的新 ReplicaSet 相同',
  namespace_window: '只按同一命名空间与时间窗推断',
};

/**
 * 发布之前的 Job 关联到发布（ADR 0104 §13）。Job 在发布开始之前 preStepWithinMs 之内新建，依次判定，有数据的一档决定结果：
 * 1. Job 有管理应用（managed_by 边，或 Argo 的 instance 标签）：必须与发布的一致，不一致就不挂；
 * 2. Job 带配置的版本标签（preStepLabels，例如 cchp.io/release-id），发布的工作负载或新 ReplicaSet 也带：取值相同就挂，
 *    不同就不挂；
 * 3. Job 的 Pod 镜像与发布新 ReplicaSet 的 Pod 镜像有相同的（digest 或 tag）就挂，没有相同的不挂；
 * 4. 以上都没有数据：同一命名空间，并且这次发布的窗口里只有这一个候选 Job 时才挂（弱推导，attachments 标为
 *    namespace_window）。
 * 一个 Job 只挂到它之后最近的、判定通过的那次发布。
 */
function attachPreSteps(
  groups: Atom[][],
  jobs: readonly PreStep[],
  o: RolloutOptions,
): Map<number, Array<{ job: PreStep; basis: AttachmentBasis }>> {
  const within = o.preStepWithinMs ?? DEFAULT_PRE_STEP_WITHIN_MS;
  const out = new Map<number, Array<{ job: PreStep; basis: AttachmentBasis }>>();
  const used = new Set<string>();
  const order = groups.map((g, i) => ({ g, i })).sort((a, b) => a.g[0]!.time - b.g[0]!.time || a.i - b.i);
  for (const { g, i } of order) {
    const start = g[0]!.time;
    const managers = new Set(g.flatMap((a) => a.managers));
    const namespaces = new Set(g.map((a) => namespaceOf(a.target)).filter((n): n is string => n !== null));
    const rsImages = (() => {
      if (!o.images) {
        return null;
      }
      const all = g.flatMap((a) => (a.replicaSet ? [...(o.images!(a.replicaSet) ?? [])] : []));
      return all.length ? new Set(all) : null;
    })();
    // 发布的版本标签取值：同一个标签在这次发布里有多个取值时不用它判定
    const values = new Map<string, Set<string>>();
    for (const a of g) {
      for (const [k, v] of Object.entries(a.stepLabels)) {
        values.set(k, (values.get(k) ?? new Set()).add(v));
      }
    }
    const releaseLabels = new Map([...values].flatMap(([k, s]) => (s.size === 1 ? [[k, [...s][0]!] as const] : [])));
    const candidates = jobs.filter((j) => !used.has(j.key) && j.time <= start && start - j.time <= within);
    const strong: Array<{ job: PreStep; basis: AttachmentBasis }> = [];
    const weak: PreStep[] = [];
    let considered = 0;
    for (const j of candidates) {
      if (j.managers.length) {
        considered++;
        if (j.managers.some((m) => managers.has(m))) {
          strong.push({ job: j, basis: 'managed_by' });
        }
        continue;
      }
      const shared = [...releaseLabels.keys()].filter((k) => j.labels[k]);
      if (shared.length) {
        considered++;
        if (shared.every((k) => j.labels[k] === releaseLabels.get(k))) {
          strong.push({ job: j, basis: 'revision_label' });
        }
        continue;
      }
      const ji = o.images?.(j.key) ?? null;
      if (ji?.length && rsImages) {
        considered++;
        if (ji.some((x) => rsImages.has(x))) {
          strong.push({ job: j, basis: 'image' });
        }
        continue;
      }
      if (j.namespace !== null && namespaces.has(j.namespace)) {
        considered++;
        weak.push(j);
      }
    }
    // 弱推导只在这次发布的窗口里只有一个候选 Job 时成立：有多个时无法判断哪一个属于这次发布
    const picked = [
      ...strong,
      ...(weak.length === 1 && considered === 1 ? [{ job: weak[0]!, basis: 'namespace_window' as const }] : []),
    ];
    if (picked.length) {
      picked.sort((a, b) => a.job.time - b.job.time || a.job.seq - b.job.seq);
      picked.forEach((p) => used.add(p.job.key));
      out.set(i, picked);
    }
  }
  return out;
}

/**
 * 从状态库读取 [from, to] 内工作负载与 ReplicaSet 的拓扑事件，附上前一个版本、ReplicaSet 的属主与管理应用，
 * 推导发布变更。
 */
export async function kubernetesRollouts(
  q: Queryable,
  from: Date,
  to: Date,
  o: RolloutOptions,
): Promise<ChangeEvent[]> {
  const r = await q.query<{
    seq: string;
    op: 'node_upsert' | 'node_delete';
    key: string;
    kind: string;
    valid_from: Date;
    body: TopologyNode;
    previous: TopologyNode | null;
    owner: string | null;
    owner_seen_before: boolean | null;
    managers: string[] | null;
  }>(
    `SELECT t.seq, t.op, t.key, t.kind, t.valid_from, t.body, prev.body AS previous, own.owner,
       (own.owner IS NOT NULL AND EXISTS (SELECT 1 FROM server.topology_events s
         WHERE s.cluster_id = t.cluster_id AND s.item = 'node' AND s.key = own.owner
           AND s.valid_from < t.valid_from - interval '1 minute')) AS owner_seen_before,
       (SELECT array_agg(DISTINCT e.body->>'to') FROM server.topology_events e
         WHERE e.cluster_id = t.cluster_id AND e.item = 'edge' AND e.op = 'edge_upsert' AND e.body->>'relation' = 'managed_by'
           AND e.body->>'from' = CASE WHEN t.kind = 'ReplicaSet' THEN coalesce(own.owner, t.key) ELSE t.key END
           AND e.valid_from <= t.valid_from + interval '1 minute'
           AND (e.valid_to IS NULL OR e.valid_to > t.valid_from)) AS managers
     FROM server.topology_events t
     LEFT JOIN LATERAL (SELECT p.body FROM server.topology_events p
         WHERE p.cluster_id = t.cluster_id AND p.item = 'node' AND p.key = t.key AND p.seq < t.seq AND p.op = 'node_upsert'
         ORDER BY p.seq DESC LIMIT 1) prev ON true
     LEFT JOIN LATERAL (SELECT e.body->>'to' AS owner FROM server.topology_events e
         WHERE t.kind IN ('ReplicaSet', 'Job') AND e.cluster_id = t.cluster_id AND e.item = 'edge' AND e.op = 'edge_upsert'
           AND e.body->>'from' = t.key AND e.body->>'relation' = 'owned_by' AND e.valid_from <= t.valid_from + interval '1 minute'
         ORDER BY e.seq DESC LIMIT 1) own ON true
    WHERE t.cluster_id = $1 AND t.item = 'node' AND t.kind = ANY($2::text[])
      AND t.valid_from >= $3 AND t.valid_from <= $4
    ORDER BY t.seq`,
    [o.clusterId, [...WORKLOAD_KINDS, 'ReplicaSet', 'Job'], from, to],
  );
  // 新 Job 与新 ReplicaSet 的 Pod 镜像（Pod 节点的 images，沿 owned_by），供第 2 档比较
  const owners = r.rows
    .filter((x) => (x.kind === 'Job' || x.kind === 'ReplicaSet') && x.previous === null)
    .map((x) => x.key);
  const images = new Map<string, Set<string>>();
  if (owners.length && r.rows.some((x) => x.kind === 'Job')) {
    const im = await q.query<{ owner: string; images: string[] }>(
      `SELECT DISTINCT e.body->>'to' AS owner, n.body->'images' AS images
         FROM server.topology_events e
         JOIN server.topology_events n ON n.cluster_id = e.cluster_id AND n.item = 'node' AND n.key = e.body->>'from'
              AND n.op = 'node_upsert' AND jsonb_typeof(n.body->'images') = 'array'
        WHERE e.cluster_id = $1 AND e.item = 'edge' AND e.op = 'edge_upsert' AND e.body->>'relation' = 'owned_by'
          AND e.body->>'to' = ANY($2::text[])`,
      [o.clusterId, owners],
    );
    for (const x of im.rows) {
      const s = images.get(x.owner) ?? new Set<string>();
      x.images.forEach((i) => s.add(i));
      images.set(x.owner, s);
    }
  }
  // Argo CD Application：没有 managed_by 边的 Job 按 instance 标签找管理应用
  const apps = r.rows.some((x) => x.kind === 'Job' && x.body.labels?.[ARGO_INSTANCE_LABEL])
    ? (
        await q.query<{ key: string }>(
          `SELECT DISTINCT key FROM server.topology_events
            WHERE cluster_id = $1 AND item = 'node' AND op = 'node_upsert' AND key LIKE 'Application.argoproj.io:%'`,
          [o.clusterId],
        )
      ).rows.map((x) => x.key)
    : [];
  return deriveRollouts(
    r.rows.map((x) => ({
      seq: Number(x.seq),
      op: x.op,
      key: x.key,
      kind: x.kind,
      valid_from: x.valid_from.toISOString(),
      body: x.body,
      previous: x.previous,
      owner: x.owner,
      ownerSeenBefore: x.owner_seen_before ?? false,
      managers: x.managers ?? [],
    })),
    {
      ...o,
      images: (owner) => (images.has(owner) ? [...images.get(owner)!] : null),
      argoApplications: apps,
    },
  );
}

/**
 * 组件（工作负载节点）在 [from, to] 内的版本历史（ADR 0217）：节点每个版本的版本标签取值，按 revisionLabels 的顺序用空格
 * 连接，没有任何版本标签时为 null。与发布推导用同一组标签（ADR 0104），只读这一个节点的拓扑事件
 */
export async function releaseHistory(
  q: Queryable,
  clusterId: string,
  key: string,
  from: Date,
  to: Date,
  revisionLabels: readonly string[],
): Promise<ReleaseSpan[]> {
  const r = await q.query<{ valid_from: Date; valid_to: Date | null; body: TopologyNode }>(
    `SELECT valid_from, valid_to, body FROM server.topology_events
      WHERE cluster_id = $1 AND item = 'node' AND key = $2 AND op = 'node_upsert'
        AND valid_from <= $4 AND (valid_to IS NULL OR valid_to > $3)
      ORDER BY seq`,
    [clusterId, key, from, to],
  );
  return r.rows.map((x) => {
    const values = revisionLabels.flatMap((k) => (x.body.labels?.[k] ? [x.body.labels[k]!] : []));
    return {
      from: x.valid_from.getTime(),
      to: x.valid_to === null ? null : x.valid_to.getTime(),
      release: values.length ? values.join(' ') : null,
    };
  });
}
