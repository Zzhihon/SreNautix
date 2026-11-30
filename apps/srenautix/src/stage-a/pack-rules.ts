import type { Alert, Incident, Labels, RuleConclusion } from '@srenautix/contract';
import {
  evaluateConclusions,
  evaluateExcludes,
  evaluateRules,
  type ConclusionInput,
  type RuleContext,
} from '@srenautix/packs-sdk';
import { logger } from '../kernel/log.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import { isRoutine } from './novelty.js';
import type { PackRuntime } from './packs.js';
import type { EvidenceRun, RuleHit, RuleProposer } from './ports.js';

/** 全部成员告警共有的标签。 */
function commonLabels(alerts: Alert[]): Labels {
  if (!alerts.length) {
    return {};
  }
  const [first, ...rest] = alerts;
  return Object.fromEntries(
    Object.entries(first!.labels).filter(([k, v]) => rest.every((a) => a.labels[k] === v)),
  ) as Labels;
}

/**
 * 阶段 A 报告最多带的规则结论数（与契约 StageAReport.rule_conclusions 的 maxItems 一致）：研判中它们占用假设 h7–h9
 */
export const MAX_RULE_CONCLUSIONS = 3;

/**
 * 结论规则的求值输入（ADR 0178）：求值对象依次为根因候选（按排名）、根因、事件组件、成员告警的组件与卡所为的组件，去重；
 * 成员告警按事件成员顺序编号 alert:<n>（与阶段 A 时间线、研判证据簿相同），变更按事件顺序编号 change:<n>，
 * 关联分级取 Incident.change_links。
 */
export function conclusionInput(inc: Incident, alerts: readonly Alert[], run: EvidenceRun): ConclusionInput {
  const order = [
    ...inc.candidates.map((c) => c.component),
    inc.root.component,
    ...inc.components,
    ...alerts.map((a) => a.component),
    ...Object.values(run.cardComponents ?? {}),
  ].filter((k): k is string => typeof k === 'string' && k !== '');
  const byId = new Map(alerts.map((a) => [a.alert_id, a]));
  const members = inc.members.filter((m) => m.left_version === null);
  const grades = new Map((inc.change_links ?? []).map((l) => [l.change_id, l.grade]));
  return {
    components: [...new Set(order)].map((key) => ({ key, type: run.componentTypes?.[key] ?? null })),
    cards: run.cards.map((c) => ({
      ref: c.ref,
      card_id: c.card_id,
      component: run.cardComponents?.[c.ref] ?? null,
      verdict: c.verdict,
      routine: isRoutine(c),
      observations: c.observations,
    })),
    alerts: members.flatMap((m, i) => {
      const a = byId.get(m.alert_id);
      return a
        ? [
            {
              ref: `alert:${i + 1}`,
              alertname: a.alertname,
              labels: a.labels,
              role: a.classification.role,
              component: a.component,
            },
          ]
        : [];
    }),
    changes: inc.changes.map((c, k) => ({
      ref: `change:${k + 1}`,
      kind: c.kind,
      targets: [...c.targets, ...c.refs],
      grade: grades.get(c.change_id) ?? null,
    })),
  };
}

/** 领域包的规则提议（rules.yaml）：when 与参数值都是 CEL，上下文为 incident、root、cards。 */
export class PackRules implements RuleProposer {
  constructor(
    private readonly rt: PackRuntime,
    private readonly metrics: ServerMetrics,
  ) {}

  /** 规则提议与排除规则共用的 CEL 上下文；没有根因实体时为 null（两者都不求值）。 */
  private context(inc: Incident, alerts: Alert[], run: EvidenceRun): RuleContext | null {
    const root = inc.root.entity;
    if (!root) {
      return null;
    }
    const cards: RuleContext['cards'] = {};
    for (const c of run.cards) {
      const routine = isRoutine(c);
      cards[c.card_id] ??= {
        verdict: routine ? 'normal' : c.verdict,
        display_state: routine ? 'normal' : c.display_state,
        value: c.value ?? '',
        reason_kind: c.reason.kind,
      };
    }
    return {
      incident: {
        id: inc.incident_id,
        version: inc.incident_version,
        severity: inc.severity,
        labels: commonLabels(alerts),
        alerts: alerts.map((a) => ({
          alertname: a.alertname,
          role: a.classification.role,
          severity: a.severity,
          labels: a.labels,
        })),
      },
      root: {
        cluster_id: root.cluster_id,
        kind: root.kind,
        namespace: root.namespace ?? '',
        name: root.name,
        component_type: run.rootComponentType ?? '',
      },
      cards,
    };
  }

  evaluate(inc: Incident, alerts: Alert[], run: EvidenceRun): RuleHit[] {
    const ctx = this.context(inc, alerts, run);
    if (!ctx || !this.rt.set.rules.length) {
      return [];
    }
    const ev = evaluateRules(this.rt.set, ctx);
    for (const e of ev.errors) {
      this.metrics.ruleErrors.inc({ rule: `${e.pack}/${e.rule_id}` });
      logger.warn('规则提议求值出错', { incident_id: inc.incident_id, rule: `${e.pack}/${e.rule_id}`, error: e.error });
    }
    return ev.proposals.map((p) => {
      const rule = this.rt.set.rules.find((r) => r.pack === p.pack && r.rule.id === p.rule_id)!.rule;
      return {
        pack: p.pack,
        ruleId: p.rule_id,
        action: p.action,
        params: p.params,
        title: p.title,
        expectedEffect: rule.expected_effect ?? null,
      };
    });
  }

  /** 执行过的证据链上的排除规则，按声明顺序取第一条命中；求值出错的规则不命中。 */
  excluded(inc: Incident, alerts: Alert[], run: EvidenceRun): string | null {
    const ctx = this.context(inc, alerts, run);
    if (!ctx || !run.chains.length) {
      return null;
    }
    const ev = evaluateExcludes(this.rt.set, run.chains, ctx);
    for (const e of ev.errors) {
      const ref = `${e.chain}#excludes[${e.index}]`;
      this.metrics.ruleErrors.inc({ rule: ref });
      logger.warn('排除规则求值出错', { incident_id: inc.incident_id, rule: ref, error: e.error });
    }
    return ev.hit ? `${ev.hit.chain}#excludes[${ev.hit.index}]` : null;
  }

  /** 确定性结论规则（ADR 0178）：按根因候选的排名排列的命中，最多 MAX_RULE_CONCLUSIONS 条 */
  conclude(inc: Incident, alerts: Alert[], run: EvidenceRun): RuleConclusion[] {
    if (!this.rt.set.conclusions.length) {
      return [];
    }
    const hits = evaluateConclusions(this.rt.set.conclusions, conclusionInput(inc, alerts, run));
    for (const h of hits) {
      this.metrics.ruleConclusions.inc({ rule: h.rule.key });
    }
    return hits.slice(0, MAX_RULE_CONCLUSIONS).map((h) => {
      const [first, ...rest] = h.basis;
      if (first === undefined) {
        throw new Error(`结论规则 ${h.rule.key} 命中但没有依据`);
      }
      return {
        rule_id: h.rule.key,
        title: h.rule.title,
        root_component: h.root,
        mechanism: h.rule.mechanism,
        level: 'likely' as const,
        basis: [first, ...rest],
        card_conditions: h.rule.cards.map((c) => ({ ...c, observations: [...c.observations] })),
      };
    });
  }
}
