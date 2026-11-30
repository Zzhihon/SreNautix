import type {
  Alert,
  BusinessTier,
  ConsistencyDetail,
  EvidenceResult,
  Hypothesis,
  NotifyBlock,
  NotifyRun,
  ResearchOutput,
  RuleConclusion,
} from '@srenautix/contract';
import { memberParents } from '@srenautix/core';
import type { Subgraph } from '../research/types.js';
import { isAlertConditionCard } from '../stage-a/alert-condition.js';
import { parseStoredKey } from '../topology/keys.js';
import {
  B,
  blk,
  C,
  cardLine,
  cardTitle,
  clock,
  codeList,
  entityKey,
  fmtNum,
  heading,
  I,
  item,
  joinRuns,
  L,
  measure,
  ms,
  P,
  shortName,
  text,
  type ComposeContext,
  type Scope,
} from './compose-format.js';
import { changeTitle, gradeNote } from './compose-topology.js';
import { alertLink, cardConsoleLink, cardQueryLink, changeLink } from './links.js';
import { businessSignals, SIGNAL_CATEGORIES, type SignalItem } from './signals.js';

// ---- 业务关键信号（ADR 0148） ----
const SIGNALS_PER_CATEGORY = 2;

/** 信号的对象：可读名称，没有时为实体名（不带 kind 与命名空间，消息里一行要短） */
function signalObject(x: ComposeContext, r: EvidenceResult): string | null {
  const key = entityKey(r);
  if (!key) {
    return null;
  }
  return x.names?.[key] ?? r.entity?.name ?? null;
}

/** 一行一项：类别 对象 卡片标题 数值 / 阈值 · 命中的条件 · 时间 */
function signalLine(x: ComposeContext, s: SignalItem, scope: Scope): NotifyBlock {
  const t = x.t;
  const r = s.card;
  const obj = signalObject(x, r);
  const label = `${t.signal[s.category] ?? s.category}${t.colon}`;
  const runs: NotifyRun[] = [P(obj ? `${label}${obj} ${cardTitle(r, x.lang)}` : `${label}${cardTitle(r, x.lang)}`)];
  if (r.value) {
    runs.push(P(' '), C(r.value));
  }
  if (r.threshold !== null && r.threshold !== undefined) {
    runs.push(P(` / ${t.threshold}`), C(fmtNum(r.threshold, r.unit)));
  }
  if (s.near) {
    runs.push(P(` · ${t.near}`));
  } else {
    const said = (r.conditions ?? []).find((c) => c.outcome === 'hit')?.say ?? r.reason.text;
    if (said && !(r.value && r.value.length >= 3 && said.includes(r.value))) {
      runs.push(P(` · ${said}`));
    }
  }
  const at =
    r.verdict === 'abnormal' && r.anomaly_started_at
      ? `${t.since2}${clock(r.anomaly_started_at, x.day)}`
      : `${clock(r.window.from, x.day)}–${clock(r.window.to, x.day)}`;
  runs.push(P(` · ${at}`));
  return item(runs, { scope });
}

export function signalsBlocks(x: ComposeContext, cards: readonly EvidenceResult[]): NotifyBlock[] {
  const items = businessSignals(cards);
  const out: NotifyBlock[] = [];
  const rest: string[] = [];
  for (const cat of SIGNAL_CATEGORIES) {
    const of = items.filter((s) => s.category === cat);
    of.forEach((s, k) => out.push(signalLine(x, s, k < SIGNALS_PER_CATEGORY ? 'all' : 'full')));
    if (of.length > SIGNALS_PER_CATEGORY) {
      rest.push(x.t.signalCount(x.t.signal[cat] ?? cat, of.length - SIGNALS_PER_CATEGORY));
    }
  }
  if (rest.length) {
    out.push(item([P(x.t.signalsMore(rest.join(x.t.list)))], { scope: 'summary' }));
  }
  return out;
}

const HEAD_IMPACT_ITEMS = 3;
/** 结论块里一条卡片说明最多的字数：说明来自领域包，个别卡片的说明有两三百字 */
export const HEAD_SAY_MAX = 120;

/** 卡片判为异常的说明：命中的条件的 say，没有时为规则判定的原因；不是规则判定（无数据、报错）时为 null */
function abnormalSay(r: EvidenceResult): string | null {
  const said =
    (r.conditions ?? []).find((c) => c.outcome === 'hit')?.say ?? (r.reason.kind === 'rule' ? r.reason.text : null);
  return said ? clipText(said, HEAD_SAY_MAX) : null;
}

export function clipText(s: string, max: number): string {
  const chars = [...s.trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

/** 第一句（到第一个句号、问号或感叹号为止），不带句末标点 */
export function firstSentence(s: string): string {
  const first = s.trim().split(/(?<=[。！？!?])|(?<=\.)\s/u)[0] ?? s;
  return first.replace(/[。！？!?.]+$/u, '').trim();
}

/** 标题里一个症状短语（取自告警注解时）最多的字数 */
export const HEADLINE_SYMPTOM_MAX = 60;

/**
 * 现象行的兜底（ADR 0211）：头条告警注解里标题没有用到的那句的第一句。标题用了告警目录的标题时取摘要（没有时取描述），
 * 标题用了摘要时取描述；没有可写的或与摘要相同时为 null
 */
export function alertLead(a: Alert, catalogTitle: string | null): string | null {
  const summary = a.annotations.summary || null;
  const description = a.annotations.description || null;
  const said = catalogTitle ? (summary ?? description) : summary ? description : null;
  if (!said) {
    return null;
  }
  const lead = firstSentence(said);
  return lead && (catalogTitle || lead !== firstSentence(summary ?? '')) ? clipText(lead, HEAD_SAY_MAX) : null;
}

/**
 * 结论块的影响行：影响面上异常的卡在前，其次是异常的业务关键信号（已按类别与严重程度排序），每种检查一项。
 * 每项写“对象 卡片标题：命中条件的说明”（ADR 0210）：说明写的是这张卡为什么异常，例如“2 个容器被 OOM 终止”；
 * 卡片的主值不一定是命中的那个条件（内存卡的主值是占 limit 的比例，命中的是 OOM），只写主值与阈值会把没超阈值的
 * 数字当成影响。没有说明时写“对象 卡片标题 数值（阈值 x）”，主值或阈值也没有的卡不列。告警条件卡（只复述告警本身，
 * 见 isAlertConditionCard）留在折叠的详情里
 */
export function impactRuns(
  x: ComposeContext,
  cards: readonly EvidenceResult[],
): { runs: NotifyRun[]; titles: Set<string> } {
  const t = x.t;
  const seen = new Set<string>();
  const parts: NotifyRun[][] = [];
  for (const r of cards) {
    if (parts.length >= HEAD_IMPACT_ITEMS) {
      break;
    }
    const title = cardTitle(r, x.lang);
    if (seen.has(title) || isAlertConditionCard(r.card_id)) {
      continue;
    }
    const said = abnormalSay(r);
    if (!said && (!r.value || typeof r.threshold !== 'number')) {
      continue;
    }
    seen.add(title);
    const obj = signalObject(x, r);
    const runs: NotifyRun[] = [P(obj ? `${obj} ${title}` : title)];
    if (said) {
      runs.push(P(t.colon), P(said));
    } else {
      runs.push(P(' '), C(r.value!), P(t.head.threshold(fmtNum(r.threshold!, r.unit))));
    }
    parts.push(runs);
  }
  return { runs: joinRuns(parts, t.head.item), titles: seen };
}

/** 现象行最多引用的异常卡数 */
const SYMPTOM_CARDS = 2;

/**
 * 结论块的现象行（ADR 0211），全部取自阶段 A 的确定性数据：根因候选上异常的卡在前、其次按异常起点从早到晚，最多两张，
 * 每张写“对象 卡片标题：命中条件的说明”；影响行已经列出的检查（按卡片标题）不再重复，告警条件卡不列。
 * 没有这样的卡时写头条告警的描述（fallback）。阶段 A 里异常的只有告警条件卡时，接着写“其余 N 项检查正常”，
 * 读者由此知道除了告警本身没有别的异常。都没有内容时为空
 */
export function symptomRuns(
  x: ComposeContext,
  cards: readonly EvidenceResult[],
  root: string | null,
  shownTitles: ReadonlySet<string>,
  fallback: string | null,
): NotifyRun[] {
  const t = x.t;
  const onset = (r: EvidenceResult) => (r.anomaly_started_at ? ms(r.anomaly_started_at) : Number.POSITIVE_INFINITY);
  const refNo = (r: EvidenceResult) => Number(r.ref.split(':')[1] ?? 0);
  const abnormal = cards.filter((r) => r.verdict === 'abnormal' && !isAlertConditionCard(r.card_id));
  const picked = abnormal
    .map((r) => ({ r, said: abnormalSay(r) }))
    .filter((c): c is { r: EvidenceResult; said: string } => c.said !== null)
    .sort(
      (a, b) =>
        Number(entityKey(b.r) === root) - Number(entityKey(a.r) === root) ||
        onset(a.r) - onset(b.r) ||
        refNo(a.r) - refNo(b.r),
    );
  const seen = new Set<string>(shownTitles);
  const parts: NotifyRun[][] = [];
  for (const { r, said } of picked) {
    const title = cardTitle(r, x.lang);
    if (parts.length >= SYMPTOM_CARDS || seen.has(title)) {
      continue;
    }
    seen.add(title);
    const obj = signalObject(x, r);
    parts.push([P(`${obj ? `${obj} ${title}` : title}${t.colon}${said}`)]);
  }
  if (!parts.length && fallback) {
    parts.push([P(fallback)]);
  }
  const normal = cards.filter((r) => r.verdict === 'normal' && !isAlertConditionCard(r.card_id)).length;
  if (!abnormal.length && normal) {
    parts.push([P(t.head.othersNormal(normal))]);
  }
  return joinRuns(parts, t.head.item);
}

/** 若持续会波及的业务对象最多列出的个数 */
const BLAST_ITEMS = 3;
/** 依附关系：边的起点依赖终点（Pod 运行在 Node 上、Pod 挂载 PVC、声明的依赖等），终点出问题时起点受波及 */
const DEPENDENT_RELATIONS = new Set(['runs_on', 'mounts', 'depends_on', 'calls', 'connects_to', 'routes_to']);
/** 波及对象只列业务服务：领域包服务目录里核心与支撑层级的服务，集群底座与运维自身的对象不列 */
const BUSINESS_TIERS = new Set<BusinessTier>(['core', 'supporting']);

/**
 * 影响行的“若持续，波及”（ADR 0211）：研判子图里依附在根对象上的对象（指向根对象的依附边的起点），按领域包服务目录
 * 归到核心或支撑层级业务服务的才列出，写“对象名（服务）”，核心在前、同层按名称排序，最多 3 个。没有子图、根对象或
 * 服务目录时为空
 */
export function blastRadius(
  sub: Subgraph | null,
  root: string | null,
  objectService:
    | ((o: { kind: string; namespace: string | null; name: string }) => {
        title: string;
        tier: BusinessTier;
      } | null)
    | undefined,
): string[] {
  if (!sub || !root || !objectService) {
    return [];
  }
  const byKey = new Map(sub.nodes.map((n) => [n.component, n]));
  const found = new Map<string, { name: string; service: string; tier: BusinessTier }>();
  for (const e of sub.edges) {
    if (e.to !== root || e.from === root || !DEPENDENT_RELATIONS.has(e.relation) || found.has(e.from)) {
      continue;
    }
    const n = byKey.get(e.from);
    let o: { kind: string; namespace: string | null; name: string };
    try {
      o = n ?? parseStoredKey(e.from);
    } catch {
      continue;
    }
    const s = objectService({ kind: o.kind, namespace: o.namespace, name: o.name });
    if (s && BUSINESS_TIERS.has(s.tier)) {
      found.set(e.from, { name: o.name, service: s.title, tier: s.tier });
    }
  }
  return [...found.values()]
    .sort((a, b) => Number(b.tier === 'core') - Number(a.tier === 'core') || a.name.localeCompare(b.name))
    .slice(0, BLAST_ITEMS)
    .map((o) => `${o.name}（${o.service}）`);
}

/** 根因行里模型结论摘要的最多字数 */
const ROOT_SUMMARY_MAX = 120;

/**
 * 模型结论摘要的第一个分句（到第一个句号或分号为止，摘要常在分号之后写“第一步……”，下一步行另有来源），去掉证据与
 * 假设编号（card:19、alert:2、h2 与只装编号的括号）：编号只在完整报告里能对上，聊天首屏里是噪音。完整摘要在关键问题段
 */
export function summaryLead(summary: string): string {
  const cleaned = firstSentence(summary.split(/[；;]/u)[0] ?? summary)
    .replace(
      /[（(]\s*(?:(?:card|alert|change|check):\d+|h\d+)(?:\s*[、,，]\s*(?:(?:card|alert|change|check):\d+|h\d+))*\s*[）)]/gu,
      '',
    )
    .replace(/\b(?:card|alert|change|check):\d+\b/gu, '')
    .replace(/\bh\d+\s*/gu, '')
    .replace(/\s{2,}/gu, ' ')
    .replace(/\s+([，。；、,.;])/gu, '$1')
    .trim();
  return clipText(cleaned, ROOT_SUMMARY_MAX);
}

// ---- 研判 ----
export function hypLabel(x: ComposeContext, h: Hypothesis): string {
  return `${h.id} ${shortName(h.root_component, x.names)}`;
}

export function ladderBlocks(x: ComposeContext, out: ResearchOutput, chosen: Hypothesis | null): NotifyBlock[] {
  const t = x.t;
  const d: ConsistencyDetail | undefined = out.conclusion.consistency_detail;
  const lvl = t.level[out.conclusion.level] ?? out.conclusion.level;
  const blocks: NotifyBlock[] = [];
  if (!chosen) {
    blocks.push(text([B(t.notChosen)]));
    if (out.conclusion.undetermined_reason) {
      blocks.push(text([I(`${t.model}${t.undeterminedReason}${out.conclusion.undetermined_reason}`)], { model: true }));
    }
    return blocks;
  }
  const c = out.conclusion.consistency;
  const okCount = Object.values(c).filter(Boolean).length;
  if (out.conclusion.level === 'evidence_consistent') {
    blocks.push(text([P(t.whyAll)]));
  } else {
    blocks.push(text([P(t.why(lvl, okCount))]));
  }
  const mark = (ok: boolean) => B(ok ? t.ok : t.no);
  const refs = (rs: readonly string[]) => codeList(rs, t.list);
  if (!d) {
    for (const [k, v] of Object.entries(c)) {
      blocks.push(item([mark(v), P(`${t.colon}${k}`)]));
    }
    return blocks;
  }
  const checkSupport = d.support_refs.filter((r) => x.cards.get(r)?.card_id.startsWith('check/')).length;
  blocks.push(
    item([
      mark(c.entity_in_scope),
      P(t.colon),
      P(
        d.support_refs.length
          ? t.c1(d.support_refs.length, checkSupport)
          : d.support_alerts.length
            ? t.c1alerts(d.support_alerts.join(t.list))
            : t.c1none,
      ),
    ]),
  );
  blocks.push(
    item(
      d.onset
        ? [
            mark(c.onset_precedes_symptom),
            P(t.colon),
            P(t.c2),
            C(clock(d.onset.at, x.day)),
            P('（'),
            C(d.onset.ref),
            P('）'),
            P(c.onset_precedes_symptom ? t.c2b : t.c2late),
            C(clock(d.symptom_onset_at, x.day)),
            P(t.c2tol(d.tolerance_seconds / 60)),
          ]
        : [mark(false), P(t.colon), P(t.c2none)],
    ),
  );
  if (d.contrary_refs.length) {
    const groups = new Map<string, string[]>();
    for (const r of d.contrary_refs) {
      const card = x.cards.get(r);
      const k = card ? cardTitle(card, x.lang) : r;
      const comp = card ? entityKey(card) : null;
      groups.set(k, [...(groups.get(k) ?? []), comp ? parseStoredKey(comp).name : r]);
    }
    blocks.push(
      item([
        mark(false),
        P(t.colon),
        P(t.c3(d.contrary_refs.length)),
        ...refs(d.contrary_refs),
        P('（'),
        P([...groups].map(([k, v]) => `${k}：${[...new Set(v)].join(t.list)}`).join('；')),
        P('）'),
      ]),
    );
  } else {
    blocks.push(item([mark(true), P(t.colon), P(t.c3ok)]));
  }
  blocks.push(
    item([
      mark(c.competitor_tested),
      P(t.colon),
      P(
        d.supported_competitors.length
          ? t.c4rivals(d.supported_competitors.join(t.list))
          : d.tested_competitors.length
            ? t.c4ok(d.tested_competitors.join(t.list))
            : t.c4none,
      ),
    ]),
  );
  if (d.chosen_by === 'ledger') {
    blocks.push(text([P(t.ledgerPick)]));
  }
  if (d.chosen_by === 'rule') {
    blocks.push(text([P(t.rulePick)]));
  }
  return blocks;
}

export function ruleBlocks(x: ComposeContext, rules: readonly RuleConclusion[]): NotifyBlock[] {
  const t = x.t;
  const lang = x.lang === 'zh' ? 'zh-CN' : 'en';
  const blocks: NotifyBlock[] = [];
  rules.forEach((r, k) => {
    const title = r.title[lang] ?? r.title['zh-CN'] ?? r.title.en ?? r.rule_id;
    const mechanism = r.mechanism[lang] ?? r.mechanism['zh-CN'] ?? r.mechanism.en ?? '';
    const scope: Scope = k === 0 ? 'all' : 'full';
    blocks.push(
      text(
        [
          B(`${t.ruleJudgement}${t.level['likely'] ?? 'likely'}（likely）`),
          P(' · '),
          C(shortName(r.root_component, x.names)),
          P(`（${title}）`),
        ],
        { scope },
      ),
    );
    blocks.push(text([P(`${t.mechanism}${mechanism}`)], { scope, indent: 1 }));
    blocks.push(
      text([P(t.ruleBasis), ...codeList(r.basis, t.list), P(`（${r.rule_id}）`)], { scope: 'full', indent: 1 }),
    );
  });
  return blocks;
}

export function hypothesisOrder(out: ResearchOutput): Hypothesis[] {
  const rank: Record<string, number> = { supported: 0, pending: 1, inconclusive: 2, refuted: 3 };
  return [...out.hypotheses].sort(
    (a, b) =>
      Number(b.id === out.conclusion.hypothesis_id) - Number(a.id === out.conclusion.hypothesis_id) ||
      (rank[a.status] ?? 9) - (rank[b.status] ?? 9) ||
      a.id.localeCompare(b.id),
  );
}

/** 支持卡排序：检查卡在前，其次按异常起点，最后按编号 */
export function supportOrder(cards: EvidenceResult[]): EvidenceResult[] {
  const n = (r: string) => Number(r.split(':')[1]);
  return [...cards].sort(
    (a, b) =>
      Number(b.card_id.startsWith('check/')) - Number(a.card_id.startsWith('check/')) ||
      (a.anomaly_started_at ? ms(a.anomaly_started_at) : Infinity) -
        (b.anomaly_started_at ? ms(b.anomaly_started_at) : Infinity) ||
      n(a.ref) - n(b.ref),
  );
}

/** stageCards：阶段 A 报告的卡；还没有阶段 A 报告时为空 */
export function evidenceBlocks(
  x: ComposeContext,
  out: ResearchOutput | null,
  stageCards: readonly EvidenceResult[],
  subgraph: Subgraph | null,
): NotifyBlock[] {
  const t = x.t;
  const blocks: NotifyBlock[] = [];
  const shown = new Set<string>();
  if (out) {
    const groups: NotifyBlock[][] = [];
    for (const h of hypothesisOrder(out)) {
      const g: NotifyBlock[] = [];
      groups.push(g);
      const chosenHyp = h.id === out.conclusion.hypothesis_id;
      const maxSup = chosenHyp ? 3 : 2;
      const maxCon = chosenHyp ? 2 : 1;
      const sup = supportOrder(
        h.supporting.map((r) => x.cards.get(r)).filter((c): c is EvidenceResult => !!c && c.verdict === 'abnormal'),
      );
      const con = h.refuting.map((r) => x.cards.get(r)).filter((c): c is EvidenceResult => !!c);
      const alertRefs = h.supporting.filter((r) => r.startsWith('alert:'));
      const checks = out.next_checks.filter((c) => c.hypothesis_id === h.id && c.outcome !== 'failed').length;
      g.push(
        blk('heading', [
          B(hypLabel(x, h)),
          P(` · ${t.status[h.status] ?? h.status} · ${t.hypStats(sup.length + alertRefs.length, con.length, checks)}`),
        ]),
      );
      const supBlocks: NotifyBlock[] = [];
      sup.forEach((c, i) => {
        shown.add(c.ref);
        supBlocks.push(cardLine(x, c, '+', i < maxSup ? 'all' : 'full', 1));
      });
      if (sup.length > maxSup) {
        supBlocks.push(item([P(t.more(sup.length - maxSup))], { scope: 'summary', indent: 1 }));
      }
      const conBlocks: NotifyBlock[] = [];
      con.forEach((c, i) => {
        shown.add(c.ref);
        conBlocks.push(cardLine(x, c, '−', i < maxCon ? 'all' : 'full', 1));
      });
      if (con.length > maxCon) {
        conBlocks.push(item([P(t.more(con.length - maxCon))], { scope: 'summary', indent: 1 }));
      }
      g.push(...(h.status === 'refuted' ? [...conBlocks, ...supBlocks] : [...supBlocks, ...conBlocks]));
      if (alertRefs.length) {
        const byName = new Map<string, Alert[]>();
        for (const r of alertRefs) {
          const a = x.alertsByRef.get(r);
          if (a) {
            byName.set(a.alertname, [...(byName.get(a.alertname) ?? []), a]);
          }
        }
        g.push(
          item(
            [
              P(t.memberAlerts(alertRefs.length)),
              ...joinRuns(
                [...byName].map(([name, as]) => {
                  const href = alertLink(x.links, as[0]!);
                  return [href ? L(name, href) : P(name), ...(as.length > 1 ? [P(` ×${as.length}`)] : [])];
                }),
                t.list,
              ),
            ],
            { indent: 1 },
          ),
        );
      }
      if (!sup.length && !con.length && !alertRefs.length && h.status === 'pending' && checks === 0) {
        g.push(item([P(t.noCheck)], { indent: 1 }));
      }
    }
    blocks.push(...(groups[0] ?? []));
    blocks.push(heading(t.checks));
    if (!out.next_checks.length) {
      blocks.push(item([P(t.noChecks)]));
    }
    for (const c of out.next_checks) {
      const card = c.result_ref ? x.cards.get(c.result_ref) : undefined;
      const target = c.template.includes('@') ? c.template.slice(c.template.lastIndexOf('@') + 1) : null;
      const name = card ? cardTitle(card, x.lang) : c.template;
      const runs: NotifyRun[] = [
        C(c.hypothesis_id),
        P(' · '),
        B(name),
        ...(target ? [P(' @ '), C(shortName(target, x.names))] : []),
        P(` → ${t.outcome[c.outcome] ?? c.outcome}`),
      ];
      if (card) {
        const verdict = t.verdict[card.display_state] ?? card.verdict;
        runs.push(P('（'), C(card.ref), P(` ${verdict}`), P(t.colon), ...measure(t, card), P('）'));
        runs.push(P(' '), L(t.console, cardConsoleLink(x.links, x.inc.incident_id, card.ref)));
        const q = cardQueryLink(x.links, card);
        if (q) {
          runs.push(P(' '), L(t.query, q));
        }
      }
      if (c.error) {
        runs.push(P(`（${t.checkFailed}${c.error}）`));
      }
      blocks.push(item(runs));
    }
    for (const g of groups.slice(1)) {
      blocks.push(...g);
    }
  } else {
    const order = new Map(x.inc.candidates.map((c, k) => [c.component, k]));
    const abnormal = supportOrder(stageCards.filter((c) => c.verdict === 'abnormal')).sort((a, b) => {
      const ka = entityKey(a);
      const kb = entityKey(b);
      return (ka !== null ? (order.get(ka) ?? 99) : 99) - (kb !== null ? (order.get(kb) ?? 99) : 99);
    });
    if (abnormal.length) {
      blocks.push(heading(t.abnormalCards(abnormal.length)));
    }
    abnormal.forEach((c, k) => {
      shown.add(c.ref);
      blocks.push(cardLine(x, c, '+', k < 6 ? 'all' : 'full'));
    });
    if (abnormal.length > 6) {
      blocks.push(item([P(t.more(abnormal.length - 6))], { scope: 'summary' }));
    }
  }
  blocks.push(heading(t.ruledOut));
  if (out) {
    for (const h of out.hypotheses.filter((y) => y.status === 'refuted')) {
      const why = h.status_reasons?.at(-1) ?? '';
      blocks.push(item([C(hypLabel(x, h)), P(` ${t.refutedBy}${why}`)]));
    }
  }
  const focus = new Set<string>([
    ...(out?.conclusion.root_component ? [out.conclusion.root_component] : []),
    ...x.inc.candidates.map((c) => c.component),
    ...x.inc.components,
  ]);
  const parents = memberParents(subgraph?.edges ?? []);
  const owner = (k: string): string => {
    let cur = k;
    for (let i = 0; i < 4; i++) {
      const next = parents.get(cur);
      if (next === undefined) {
        break;
      }
      cur = next;
    }
    return cur;
  };
  const normal = stageCards.filter((c) => {
    const k = entityKey(c);
    return c.verdict === 'normal' && !shown.has(c.ref) && k !== null && (focus.has(k) || focus.has(owner(k)));
  });
  const groups = new Map<string, EvidenceResult[]>();
  for (const c of normal) {
    const k = cardTitle(c, x.lang);
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  [...groups].forEach(([title, cs], i) => {
    const first = cs[0]!;
    const keys = cs.map((c) => entityKey(c)).filter((k): k is string => !!k);
    const comps = [...new Set(keys.map((k) => parseStoredKey(k).name))];
    blocks.push(
      item(
        [
          P(`${t.excluded}`),
          B(title),
          P(`（${t.excludedGroup(cs.length)}：${comps.slice(0, 6).join(t.list)}${comps.length > 6 ? '…' : ''}）`),
          P(t.colon),
          ...measure(t, first),
          P(' '),
          L(t.console, cardConsoleLink(x.links, x.inc.incident_id, first.ref)),
        ],
        { scope: i < 3 ? 'all' : 'full' },
      ),
    );
  });
  const undet = stageCards.filter((c) => c.verdict === 'undeterminable');
  if (undet.length) {
    const byReason = new Map<string, EvidenceResult[]>();
    for (const c of undet) {
      const k = c.reason.text;
      byReason.set(k, [...(byReason.get(k) ?? []), c]);
    }
    blocks.push(
      item([
        P(t.undet(undet.length)),
        P(
          [...byReason]
            .map(([why, cs]) =>
              t.undetGroup([...new Set(cs.map((c) => cardTitle(c, x.lang)))].join(t.list), cs.length, why),
            )
            .join('；'),
        ),
      ]),
    );
  }
  blocks.push(heading(t.alerts, { scope: 'full' }));
  for (const [ref, a] of x.alertsByRef) {
    const href = alertLink(x.links, a);
    blocks.push(
      item(
        [
          C(ref),
          P(' '),
          href ? L(a.alertname, href) : B(a.alertname),
          P(` · ${a.severity} · `),
          ...(a.component ? [C(shortName(a.component, x.names)), P(' · ')] : []),
          C(clock(a.starts_at, x.day)),
          ...(a.ends_at ? [P('–'), C(clock(a.ends_at, x.day))] : []),
        ],
        { scope: 'full' },
      ),
    );
  }
  if (x.changesByRef.size) {
    blocks.push(heading(t.changes, { scope: 'full' }));
    for (const [ref, c] of x.changesByRef) {
      const href = changeLink(x.links, c);
      blocks.push(
        item(
          [
            C(ref),
            P(' '),
            C(clock(c.time, x.day)),
            P(' '),
            href ? L(changeTitle(t, c, x.inc), href) : B(changeTitle(t, c, x.inc)),
            P(gradeNote(t, x.inc, c)),
            P(` · ${c.source} ${c.kind} · `),
            P(c.summary),
            ...(c.planned_by ?? []).map((p) => P(` · ${p.summary}`)),
          ],
          { scope: 'full' },
        ),
      );
    }
  }
  if (out?.validation_notes.length) {
    blocks.push(heading(t.notes, { scope: 'full' }));
    for (const n of out.validation_notes) {
      blocks.push(item([P(n)], { scope: 'full' }));
    }
  }
  return blocks;
}
