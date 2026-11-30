import type { Incident } from '@srenautix/contract';
import { buildIncidentSubgraph, type SubgraphBuildOptions } from '@srenautix/core';
import { parseStoredKey } from '../topology/keys.js';
import type { TopologyStore } from '../topology/store.js';

/**
 * 根因子图：根因（没有时取候选与组件）加不超过 hops 跳的邻居，取该事件版本使用的拓扑版本。
 * 传入领域包服务目录时（控制台子图与邻域接口，ADR 0208），按时间点快照展开逻辑伪组件、注入 business.yaml 声明的依赖，
 * 并为工作负载补上宿主机 runs_on 边且避免非根因 Node 与弱网络策略边扩散；未传时保持逐跳查询（通知与事件 issue，ADR 0144）。
 */
export async function subgraphOf(topology: TopologyStore, inc: Incident, hops: number, opts?: SubgraphBuildOptions) {
  if (opts?.services) {
    const snapshot = await topology.at(inc.cluster_id, new Date(inc.updated_at), inc.topology_version || null);
    return buildIncidentSubgraph(snapshot, inc, hops, opts);
  }
  const seeds = inc.root.component
    ? [inc.root.component]
    : inc.candidates.length
      ? inc.candidates.map((c) => c.component)
      : inc.components;
  const all = await topology.subgraph(
    inc.cluster_id,
    seeds,
    new Date(inc.updated_at),
    inc.topology_version || null,
    hops,
  );
  const dist = all.hops;
  const memberComponents = new Map<string, string[]>();
  for (const m of inc.members.filter((x) => x.left_version === null)) {
    if (m.component) {
      memberComponents.set(m.component, [...(memberComponents.get(m.component) ?? []), m.alert_id]);
    }
  }
  const candidates = new Set(inc.candidates.map((c) => c.component));
  const byKey = new Map<string, (typeof all.nodes)[number]>();
  for (const n of all.nodes) {
    if (!byKey.has(n.key)) {
      byKey.set(n.key, n);
    }
  }
  const nodes = [...dist.entries()].map(([key, h]) => {
    const n = byKey.get(key);
    const k = parseStoredKey(key);
    return {
      component: key,
      kind: n?.kind ?? k.kind,
      namespace: n?.namespace ?? k.namespace,
      name: n?.name ?? k.name,
      role:
        key === inc.root.component
          ? ('root' as const)
          : candidates.has(key)
            ? ('candidate' as const)
            : memberComponents.has(key)
              ? ('member' as const)
              : ('neighbor' as const),
      alerts: memberComponents.get(key) ?? [],
      hops: h,
    };
  });
  const edges = all.edges.map((e) => ({
    from: e.from,
    to: e.to,
    relation: e.relation,
    provenance: e.provenance,
    confidence: e.confidence,
    scope: e.scope,
  }));
  return { topology_version: all.version, root: inc.root.component, nodes, edges };
}
