import type { AlertCatalogEntry, AlertClassification, EntityRef, Severity } from '@srenautix/contract';
import {
  alertEntityCandidate,
  classifyAlert,
  isComponentKey,
  NAMESPACE_KIND,
  tryNodeKey,
  type AlertCatalog,
} from '@srenautix/core';
import type { ServiceResolution } from '@srenautix/packs-sdk/business';
import { NO_SERVICE, type ServiceSubject } from './service.js';

/** 接入层的一个告警实例（尚未分类与解析实体）。 */
export interface RawAlert {
  source: 'alertmanager' | 'grafana' | 'nightingale' | 'generic' | 'reconcile' | 'detector';
  labels: Record<string, string>;
  annotations: Record<string, string>;
  severity: Severity;
  status: 'firing' | 'resolved';
  suppressed: 'none' | 'silenced' | 'inhibited';
  startsAt: Date;
  endsAt: Date | null;
  generatorUrl: string | null;
  fingerprint: string;
  alertname: string;
  /**
   * 这次在 Alertmanager 中看到这个告警的时刻（ADR 0165）：Alertmanager 或 Grafana 的 webhook 到达、完整对账或快速轮询
   * 读到 Alertmanager 的活动告警、reader 快照的读取时刻。不来自 Alertmanager 的告警（规则引擎的 ALERTS_FOR_STATE、
   * 夜莺、通用 webhook、集群状态检测器）为 null
   */
  alertmanagerSeenAt: Date | null;
}

/** 逻辑组件的 kind：不对应 Kubernetes 对象，与领域包告警目录里的 `kind: component` 相同 */
export const LOGICAL_KIND = 'component';

/** 拓扑节点查找（由 topology/store 提供）：按 kind/namespace/name 取当前节点或 24 小时内的墓碑。 */
export interface NodeLookup {
  find(
    clusterId: string,
    kind: string,
    namespace: string | null,
    name: string,
    at: Date,
  ): Promise<{ key: string; uid: string | null; tombstone: boolean; owner?: string | null } | null>;
}

/** kube-state-metrics 历史（DESIGN §3.3 第三层）：Pod IP 或名称 → Pod 与节点。 */
export interface KsmHistory {
  podByName(clusterId: string, namespace: string, name: string, at: Date): Promise<{ uid: string | null } | null>;
}

export interface Resolved {
  classification: AlertClassification;
  entity: EntityRef | null;
  entityResolution: 'labels' | 'informer' | 'tombstone' | 'ksm_history' | 'unresolved';
  component: string | null;
  chains: string[];
}

export interface ResolveDeps {
  catalog: AlertCatalog;
  nodes: NodeLookup;
  ksm: KsmHistory | null;
  /** 规则表达式（rules API）；拿不到为 undefined。 */
  ruleExpr(alertname: string): string | undefined;
  /** 长期告警：告警名 × 实体在 7 天内的触发比例超过阈值。 */
  chronic(alertname: string, entityKey: string | null): boolean;
  /** 拓扑覆盖（Git 中的覆盖文件）：命中时给出组件与角色，优先于领域包的映射。 */
  override?(
    clusterId: string,
    labels: Record<string, string>,
  ): { component: string; role: AlertClassification['role']; ref: string } | null;
  /** 告警的服务（ADR 0193，alerts/service.ts 的 alertService）；不给出时服务为 null */
  service?(clusterId: string, s: ServiceSubject): Promise<ServiceResolution>;
}

/**
 * 告警标签 → 实体候选（packages/core 的 alertEntityCandidate）：标签契约（entity、entity_kind）→ 目录条目的映射 →
 * 按标签推断（pod、deployment、node、kubernetes_node、节点级抓取任务的 instance 等）。kind 统一成规范写法（node → Node），
 * 集群级对象忽略 namespace 标签；领域包的自定义 kind（provider、cluster 等）原样保留，并保留 namespace。
 */
function candidateOf(
  clusterId: string,
  labels: Record<string, string>,
  entry: AlertCatalogEntry | undefined,
): {
  entity: { kind: string; namespace: string | null; name: string } | null;
  source: 'labels' | 'catalog' | 'heuristic';
} {
  const c = alertEntityCandidate(labels, entry, clusterId);
  if (!c.entity) {
    return { entity: null, source: 'heuristic' };
  }
  return {
    entity: { kind: c.entity.kind, namespace: c.entity.namespace, name: c.entity.name },
    source: c.fromLabels ? 'labels' : entry ? 'catalog' : 'heuristic',
  };
}

/** 组件键（ADR 0034：名称段编码）；标签里的对象不能构成合法的键时为 null */
export function componentKeyOf(kind: string, namespace: string | null, name: string): string | null {
  return tryNodeKey(kind, namespace, name);
}

/** 分类（DESIGN §3.2）与实体解析（§3.3）：标签契约 → informer 缓存 → 24 小时墓碑 → kube-state-metrics 历史。 */
export async function resolveAlert(clusterId: string, a: RawAlert, deps: ResolveDeps): Promise<Resolved> {
  const hit = deps.catalog.lookup(a.labels);
  const { entity: mapped, source } = candidateOf(clusterId, a.labels, hit?.entry);
  let entity: EntityRef | null = null;
  let resolution: Resolved['entityResolution'] = 'unresolved';
  let component: string | null = null;
  let owner: string | null = null;
  if (mapped) {
    const node = await deps.nodes.find(clusterId, mapped.kind, mapped.namespace, mapped.name, a.startsAt);
    if (node) {
      // 拓扑里的 kind 可能带 API 组（告警写 application，拓扑是 Application.argoproj.io）：实体取拓扑的 kind
      const kind = node.key.slice(0, node.key.indexOf(':'));
      entity = { cluster_id: clusterId, ...mapped, kind: kind || mapped.kind, uid: node.uid };
      resolution = source === 'labels' ? 'labels' : node.tombstone ? 'tombstone' : 'informer';
      // 告警归属的组件是对象沿 owned_by 的顶层属主（Pod 归到它的 Deployment）：对象删除之后（新版本替换了 Pod），
      // 仍在回看窗口内的告警凭它留在原来的事件里，而不是因为拓扑里找不到 Pod 被拆成新的事件（ADR 0104）
      component = node.owner ?? node.key;
      owner = node.owner ?? null;
    } else if (deps.ksm && mapped.kind === 'Pod' && mapped.namespace) {
      const p = await deps.ksm.podByName(clusterId, mapped.namespace, mapped.name, a.startsAt);
      if (p) {
        entity = { cluster_id: clusterId, ...mapped, uid: p.uid };
        resolution = 'ksm_history';
        component = componentKeyOf('Pod', mapped.namespace, mapped.name);
      }
    }
    // 标签契约与目录映射给出的实体即使拓扑里没有（领域包的自定义 kind、CRD 对象、已删除超过 24 小时的对象）也保留，
    // 按实体的 kind 执行证据卡（ADR 0097）；只按标签推断出的实体必须在拓扑中找到
    if (!entity && source !== 'heuristic') {
      const key = componentKeyOf(mapped.kind, mapped.namespace, mapped.name);
      if (key) {
        entity = { cluster_id: clusterId, ...mapped, uid: null };
        resolution = 'labels';
        component = key;
      }
    }
  }
  if (a.labels.component && isComponentKey(a.labels.component)) {
    component = a.labels.component;
  }
  // 拓扑覆盖由人工在 Git 中给出，优先于领域包与标签的映射；告警自带的 role 标签仍然优先于覆盖的角色
  const ov = deps.override?.(clusterId, a.labels) ?? null;
  if (ov) {
    component = ov.component;
  }
  if (!component && a.labels.namespace) {
    // 未映射的告警归入命名空间伪组件，不丢弃（DESIGN §5）
    component = tryNodeKey(NAMESPACE_KIND, null, a.labels.namespace);
  }
  if (!component && a.labels.component) {
    // 没有对象也没有命名空间、但声明了 component 标签的告警（发布流水线、业务主题之类）归入同名的逻辑组件，
    // 不再成为 unlabelled 事件（ADR 0104）
    component = tryNodeKey(LOGICAL_KIND, null, a.labels.component);
  }
  if (!component && a.labels.service) {
    // 只带 service 标签的告警（业务主题的规则、聚合掉了命名空间的服务级规则）同样归入逻辑组件 component:<service>，
    // 与领域包告警目录按 service 标签建条目（name_labels [service]）一致（ADR 0104 §6）
    component = tryNodeKey(LOGICAL_KIND, null, a.labels.service);
  }
  const service = deps.service
    ? await deps.service(clusterId, {
        alertname: a.alertname,
        labels: a.labels,
        catalogService: hit?.entry.service,
        component,
        entity: entity ? { kind: entity.kind, namespace: entity.namespace, name: entity.name } : null,
        owner,
      })
    : NO_SERVICE;
  if (ov && a.labels.role === undefined) {
    // 覆盖只改角色与归属；类别照常按标签、告警目录与类别规则求出（ADR 0183）
    const cat = deps.catalog.category(a.labels);
    return {
      classification: {
        role: ov.role,
        source: 'catalog',
        confidence: 1,
        catalog_entry: `topology-overrides/${ov.ref}`,
        chronic: deps.chronic(a.alertname, component),
        category: cat.category,
        category_source: cat.source,
        ...service,
      },
      entity,
      entityResolution: resolution,
      component,
      chains: hit?.entry.chains ?? [],
    };
  }
  const classification = {
    ...classifyAlert(
      { labels: a.labels, ruleExpr: deps.ruleExpr(a.alertname), chronic: deps.chronic(a.alertname, component) },
      deps.catalog,
    ),
    ...service,
  };
  return { classification, entity, entityResolution: resolution, component, chains: hit?.entry.chains ?? [] };
}
