import type {
  Alert,
  BusinessTier,
  Disposition,
  EvidenceResult,
  Feedback,
  Incident,
  NotifyBlock,
  NotifyButton,
  NotifyMessage,
  NotifyRun,
  NotifySection,
  Proposal,
  ResearchOutput,
  StageAReport,
} from '@srenautix/contract';
import { reasonText, type ReasonCodeOf, type ReasonStage } from '@srenautix/contract';
import { displayKey } from '@srenautix/core';
import { alertStatement, headlineMembers } from '../incident/headline.js';
import type { Subgraph } from '../research/types.js';
import { parseStoredKey } from '../topology/keys.js';
import {
  alertLead,
  blastRadius,
  clipText,
  evidenceBlocks,
  firstSentence,
  HEAD_SAY_MAX,
  HEADLINE_SYMPTOM_MAX,
  hypLabel,
  hypothesisOrder,
  impactRuns,
  ladderBlocks,
  ruleBlocks,
  signalsBlocks,
  summaryLead,
  symptomRuns,
} from './compose-evidence.js';
import {
  B,
  C,
  cardTitle,
  clock,
  codeList,
  controlLines,
  durationText,
  fmtNum,
  I,
  item,
  joinRuns,
  L,
  measure,
  ms,
  P,
  sampleLines,
  shortName,
  text,
  type ComposeContext,
  type Day,
  type Scope,
} from './compose-format.js';
import { T, type Lang } from './compose-i18n.js';
import { changeRuns, changeSubject, changeTitle, changeWord, gradeNote, topologySection } from './compose-topology.js';
import { alertLink, changeLink, consoleIncident, NO_LINKS, type LinkSettings } from './links.js';
import type { ButtonTarget, DesiredIncidentMessage } from './ports.js';
import { businessSignals } from './signals.js';
import { tzLabel, wallClock } from './text.js';

// 事件消息（ADR 0125）：现状 → 关键问题 → 拓扑联系 → 解决方案 → 证据链。全部由模板与确定性数据生成：
// Incident、阶段 A 报告（证据卡与时间线）、研判输出（账本、检查、结论阶梯）、变更与动作目录。
// 模型写的文字只有假设机制、结论摘要、修复建议、无法判定的原因四处，标注【模型】并以斜体显示。
// 块的 scope：summary 只在聊天渠道（摘要），full 只在 issue（全文），all 两处都有。

/** worker 研判在 server 侧的镜像（server.research_runs）。 */
export interface ResearchMirror {
  run_id: string;
  state: string;
  disposition: Disposition | null;
  conclusion_level: string | null;
  root_component: string | null;
  output: ResearchOutput | null;
  error: { kind?: string; message?: string } | null;
  /** 研判所用的事件版本；card:<n> 按这个版本的阶段 A 报告编号 */
  incident_version?: number;
  started_at?: string | null;
  finished_at?: string | null;
}

/** 动作目录中执行后的校验（verify） */
export interface ActionVerify {
  windowSeconds: number;
  checks: string[];
}

/**
 * 当前版本还没有阶段 A 报告时（ADR 0173）的原因：最近一次阶段 A 失败或补跑用完的记录；为 null 时阶段 A 仍在执行
 */
export interface StageAMissing {
  code: ReasonCodeOf<'stage_a'> | null;
  /** 失败的错误摘要 */
  detail: string | null;
}

export interface ComposeInput {
  incident: Incident;
  /** 最新的阶段 A 报告；为 null 时消息不带证据卡，带一行“阶段 A 尚未生成”的说明（ADR 0173） */
  stageA: StageAReport | null;
  /** stageA 为 null 时阶段 A 没有生成的原因 */
  stageAMissing?: StageAMissing | null;
  alerts: Alert[];
  research: ResearchMirror | null;
  /** 最近一次完成的研判根因与事件根因按属主粒度不一致（ADR 0104 §14）；只提示，事件不拆分 */
  researchRootMismatch?: boolean;
  /** 阶段 B 排队或进行中。 */
  researchPending: boolean;
  /** 阶段 B 入队时被跳过的原因（风暴、预算、上限、没有模型路由），原因码登记表的 research_skip 分组 */
  stageAOnlyReason: string | null;
  proposals: Proposal[];
  /** gitops_pr 提议 → 已开出的 PR 地址（ADR 0108）；没有时省略 */
  pulls?: ReadonlyMap<string, string>;
  feedback: Feedback | null;
  prefix: string;
  consoleUrl: string;
  language: Lang;
  /** 研判所用事件版本的阶段 A 报告；研判输出中的 card:<n> 按它编号。没有时用 stageA */
  researchStageA?: StageAReport | null;
  /** 研判子图（拓扑联系）；没有时不写拓扑联系 */
  subgraph?: Subgraph | null;
  /** 告警目录中的可读标题 */
  alertTitle?: (a: Alert) => string | null;
  /** 动作目录中执行后的校验 */
  actionVerify?: (actionId: string) => ActionVerify | null;
  /** 数据源、告警与变更的链接模板（控制台地址取 consoleUrl） */
  links?: Omit<LinkSettings, 'consoleUrl'>;
  /**
   * 根因是外部上游、但伴随业务影响而即时发送的事件（ADR 0147）：业务影响的信号（告警名或影响卡与值）及括号中与这个
   * 上游事件相关的依据（ADR 0150），横幅写“上游故障已影响业务”。其余事件为 null 或省略
   */
  upstreamImpact?: string[] | null;
  /** 消息里时间的时区（IANA 名，notify.time_zone）；不给时为 UTC */
  timeZone?: string;
  /** 事件主服务与它所属业务领域的名称（ADR 0193）；有时消息头条以 [业务领域/服务] 开头 */
  service?: { domain: string; service: string } | null;
  /** 事件的处理人（ADR 0195）：有时现状段写处理人，没有时未恢复的事件带“我来处理”按钮 */
  claim?: { principal_id: string } | null;
  /**
   * 对象所属的业务服务（ADR 0193 的服务目录）与服务的层级；没有归属时为 null。结论块的影响行用它从研判子图推导
   * “若持续，波及”的业务对象（ADR 0211）；不提供时不写
   */
  objectService?: (o: { kind: string; namespace: string | null; name: string }) => {
    title: string;
    tier: BusinessTier;
  } | null;
}

const fbVerdict = (f: Feedback) => f.verdict ?? f.disposition_verdict ?? f.implicit ?? '';

/** 失败或只出阶段 A 的研判的失败类型（研判镜像的 error.kind，worker 与租约过期都会写） */
function researchFailure(r: ResearchMirror): string {
  const kind = r.error?.kind;
  if (!kind) {
    throw new Error(`研判 ${r.run_id} 的状态为 ${r.state}，镜像里没有失败类型`);
  }
  return kind;
}

/** 消息里的提议编号与渠道按钮共用：按创建时间排序。 */
function numbered(ps: Proposal[]): Array<{ n: number; p: Proposal }> {
  return [...ps]
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.proposal_id.localeCompare(b.proposal_id))
    .map((p, i) => ({ n: i + 1, p }));
}

function undoable(p: Proposal): boolean {
  return (
    (p.level === 'reversible' || p.level === 'reversible_recreatable') &&
    p.state === 'dispatched' &&
    p.execution !== null &&
    ['verified', 'verifying'].includes(p.execution.phase)
  );
}

/**
 * 从事件状态生成渠道无关的消息（DESIGN §11、ADR 0125）：模板渲染，中英文文案固定，数值只取确定性数据。
 */
export function composeMessage(i: ComposeInput): { message: NotifyMessage; targets: ButtonTarget[] } {
  const t = T[i.language];
  const inc = i.incident;
  const names = inc.component_names;
  const links: LinkSettings = { consoleUrl: i.consoleUrl, ...(i.links ?? NO_LINKS) };
  const out = i.research?.state === 'completed' ? i.research.output : null;
  const report = out && i.researchStageA ? i.researchStageA : i.stageA;
  const stageCards = report?.cards ?? [];
  const members = inc.members.filter((m) => m.left_version === null);
  const alertsById = new Map(i.alerts.map((a) => [a.alert_id, a]));
  const tz = i.timeZone ?? 'UTC';
  const day: Day = { date: wallClock(new Date(inc.first_firing_at), tz).date, tz };
  const cards = new Map<string, EvidenceResult>([...stageCards, ...(out?.check_cards ?? [])].map((c) => [c.ref, c]));
  const alertsByRef = new Map<string, Alert>();
  members.forEach((m, k) => {
    const a = alertsById.get(m.alert_id);
    if (a) {
      alertsByRef.set(`alert:${k + 1}`, a);
    }
  });
  const changesByRef = new Map(inc.changes.map((c, k) => [`change:${k + 1}`, c]));
  const x: ComposeContext = {
    t,
    lang: i.language,
    inc,
    names,
    links,
    day,
    cards,
    alertsByRef,
    alertsById,
    changesByRef,
  };
  const alerts = members.map((m) => alertsById.get(m.alert_id)).filter((a): a is Alert => !!a);
  const rules = out ? [] : (report?.rule_conclusions ?? []);
  const root = out?.conclusion.root_component ?? rules[0]?.root_component ?? inc.root.component;
  const rootShort = root ? shortName(root, names) : t.noRoot;
  const rootTitle = root ? (names?.[root] ?? displayKey(root)) : null;

  const why = (stage: ReasonStage, code: string) => reasonText(stage, code, i.language);
  let banner: string | null = null;
  if (!i.stageA) {
    const m = i.stageAMissing ?? null;
    banner = t.banner.stageAMissing(
      m?.code
        ? `${why('stage_a', m.code)}${m.code === 'stage_a_failed' && m.detail ? t.paren(m.detail.slice(0, 200)) : ''}`
        : t.banner.stageARunning,
    );
  } else if (i.stageA.degraded) {
    banner = t.banner.degraded;
  } else if (i.stageA.observability_blind) {
    banner = t.banner.blind;
  }
  let researchStatus: NotifyRun[] | null = null;
  const status = (label: string, reason?: string) => [B(label), ...(reason ? [P(` · ${reason}`)] : [])];
  if (i.researchPending) {
    researchStatus = status(t.head.pending);
  } else if (i.research?.state === 'failed') {
    researchStatus = status(t.head.failed, why('research', researchFailure(i.research)));
  } else if (i.research?.state === 'stage_a_only') {
    researchStatus = status(t.head.none, why('research', researchFailure(i.research)));
  } else if (i.stageAOnlyReason) {
    researchStatus = status(t.head.none, why('research', i.stageAOnlyReason));
  }
  if (i.upstreamImpact?.length) {
    const impact = t.upstreamImpact(i.upstreamImpact.slice(0, 3).join(t.list));
    banner = banner ? `${impact}${i.language === 'zh' ? '；' : '; '}${banner}` : impact;
  }

  // ---- 症状短语：头条告警组（ADR 0190）；目录标题优先，没有时取告警注解的第一句（ADR 0211），再没有时为告警名 ----
  const titleOf = (a: Alert) => {
    const said = alertStatement(a);
    return i.alertTitle?.(a) ?? (said ? clipText(firstSentence(said), HEADLINE_SYMPTOM_MAX) : a.alertname);
  };
  const firing = members.filter((m) => m.status === 'firing');
  // 合并后的事件没有仍在其中的成员，症状短语取合并前的全部成员，标题不会只剩根因
  const pool = headlineMembers(members.length ? members : inc.members);
  const symptoms = [
    ...new Set(
      pool.map((m) => {
        const a = alertsById.get(m.alert_id);
        return a ? titleOf(a) : m.alertname;
      }),
    ),
  ].slice(0, 3);
  // 头条告警：头条告警组里最早开始的一条，现象行的兜底取它的注解
  const headlineAlert =
    [...pool]
      .sort((a, b) => ms(a.starts_at) - ms(b.starts_at))
      .map((m) => alertsById.get(m.alert_id))
      .find((a): a is Alert => !!a) ?? null;
  const headline: NotifyRun[] = [
    ...(i.service ? [P(`[${i.service.domain}/${i.service.service}] `)] : []),
    P(`${rootShort}${t.colon}${symptoms.join(t.list)}`),
  ];

  // ---- 现状：问题陈述 ----
  const relevant = new Set([...inc.components, ...inc.candidates.map((c) => c.component), ...(root ? [root] : [])]);
  const changes = inc.changes.filter((c) => c.targets.some((k) => relevant.has(k)));
  const namespaces = [
    ...new Set(
      inc.components
        .map((k) => {
          try {
            return parseStoredKey(k).namespace;
          } catch {
            return null;
          }
        })
        .filter((n): n is string => !!n && !n.startsWith('argocd')),
    ),
  ].slice(0, 2);
  const nowIso = i.research?.finished_at ?? i.stageA?.rendered_at ?? inc.updated_at;
  const symptomMembers = members.filter((m) => m.role === 'symptom').map((m) => m.starts_at);
  const symptomAt = symptomMembers.length ? symptomMembers.reduce((a, b) => (ms(a) <= ms(b) ? a : b)) : null;
  const firstAlert = inc.first_firing_at;
  const impactCards = stageCards.filter((c) => c.impact && c.verdict === 'abnormal');
  const statement: NotifyRun[] = [
    C(`${inc.cluster_id}${namespaces.length ? `/${namespaces.join(',')}` : ''}`),
    P(t.colon),
  ];
  if (changes.length) {
    const split = changeRuns(t, changes, day);
    statement.push(
      ...joinRuns(
        [
          ...split.each.map((c) => [
            P(`${changeWord(t, c, inc)} `),
            C(changeSubject(c) ?? c.kind),
            P(`（${clock(c.time, day)}）`),
          ]),
          ...(split.pending ? [split.pending] : []),
        ],
        t.and,
      ),
      P(t.duringComma),
    );
  }
  statement.push(B(rootShort), P(t.colon), P(symptoms.join(t.list)), P(t.stop2));
  statement.push(C(clock(firstAlert, day)), P(t.firstAlertSince));
  if (symptomAt) {
    statement.push(P(t.sep), C(clock(symptomAt, day)), P(t.symptomsSince));
  }
  statement.push(P(t.sep));
  if (inc.state === 'resolved' && inc.ended_at) {
    statement.push(C(clock(inc.ended_at, day)), P(t.resolvedAfter), P(durationText(t, firstAlert, inc.ended_at)));
  } else {
    statement.push(P(t.asOf), C(clock(nowIso, day)), P(t.notResolved));
  }
  statement.push(P(t.stop2));
  if (impactCards.length) {
    statement.push(
      P(t.impact),
      ...joinRuns(
        impactCards.map((c) => [
          P(`${cardTitle(c, i.language)} `),
          C(c.value ?? '-'),
          ...(c.threshold !== null ? [P(`（${t.threshold}`), C(fmtNum(c.threshold, c.unit)), P('）')] : []),
        ]),
        t.list,
      ),
      P(t.stop2),
    );
  }
  statement.push(P(t.statementTail(members.length, firing.length, inc.components.length)));
  const situation: NotifyBlock[] = [text(statement)];
  if (i.claim) {
    situation.push(text([P(t.claimed(i.claim.principal_id))]));
  }
  if (i.feedback && !i.feedback.stale) {
    situation.push(text([P(t.feedback(fbVerdict(i.feedback), i.feedback.principal_id))]));
  }
  const headlineIds = new Set(pool.map((m) => m.alert_id));
  const quoted = [...alerts].sort((a, b) => Number(headlineIds.has(b.alert_id)) - Number(headlineIds.has(a.alert_id)));
  const seenQuotes = new Set<string>();
  for (const a of quoted) {
    if (seenQuotes.size >= 3) {
      break;
    }
    const s = a.annotations.summary ?? a.annotations.description;
    if (!s || seenQuotes.has(s)) {
      continue;
    }
    seenQuotes.add(s);
    const source = `${t.alertFiring} ${a.alertname}`;
    situation.push({
      type: 'quote',
      text: s,
      source,
      model_generated: false,
      scope: seenQuotes.size === 1 ? 'all' : 'full',
    });
  }

  // ---- 时间线 ----
  interface Entry {
    at: string;
    runs: NotifyRun[];
    key: boolean;
  }
  const entries: Entry[] = [];
  const alertRun = (a: Alert | undefined, name: string): NotifyRun => {
    const href = a ? alertLink(links, a) : null;
    return href ? L(name, href) : B(name);
  };
  const firstMember = [...inc.members].sort((a, b) => ms(a.starts_at) - ms(b.starts_at))[0];
  const createdTogether = firstMember !== undefined && Math.abs(ms(firstMember.starts_at) - ms(inc.created_at)) < 1000;
  if (firstMember) {
    entries.push({
      at: firstMember.starts_at,
      key: true,
      runs: [
        P(`${t.firstAlert} `),
        alertRun(alertsById.get(firstMember.alert_id), firstMember.alertname),
        ...(firstMember.component ? [P(' · '), C(shortName(firstMember.component, names))] : []),
        ...(createdTogether ? [P(`${t.sep}${t.created}`)] : []),
      ],
    });
  }
  if (!createdTogether) {
    entries.push({ at: inc.created_at, key: true, runs: [P(t.created)] });
  }
  const firstCard = report?.timeline.find((e) => e.kind === 'card_abnormal' && e.ref && cards.get(e.ref));
  if (firstCard) {
    const c = cards.get(firstCard.ref!)!;
    entries.push({
      at: firstCard.at,
      key: true,
      runs: [P(`${t.firstCard} `), C(c.ref), P(' '), B(cardTitle(c, i.language)), P(t.colon), ...measure(t, c)],
    });
  }
  inc.changes.forEach((c) => {
    const href = changeLink(links, c);
    entries.push({
      at: c.time,
      key: true,
      runs: [
        P(`${t.change} `),
        href ? L(changeTitle(t, c, inc), href) : C(changeTitle(t, c, inc)),
        P(gradeNote(t, inc, c)),
        P(' → '),
        P(
          c.targets
            .filter((k) => !k.startsWith('Job:') && !k.startsWith('Application.argoproj.io:'))
            .map((k) => parseStoredKey(k).name)
            .join(t.list),
        ),
      ],
    });
  });
  const firstCritical = [...members]
    .filter((m) => m.severity === 'critical')
    .sort((a, b) => ms(a.starts_at) - ms(b.starts_at))[0];
  if (firstCritical && firstCritical !== firstMember) {
    entries.push({
      at: firstCritical.starts_at,
      key: true,
      runs: [P(`${t.escalated} `), alertRun(alertsById.get(firstCritical.alert_id), firstCritical.alertname)],
    });
  }
  if (symptomAt) {
    const sm = members.filter((m) => m.role === 'symptom' && m.starts_at === symptomAt);
    const names2 = sm.map((m) => [alertRun(alertsById.get(m.alert_id), m.alertname)]);
    entries.push({ at: symptomAt, key: true, runs: [P(`${t.symptom} `), ...joinRuns(names2, t.list)] });
  }
  for (const m of members) {
    if (m === firstMember || m === firstCritical || (m.role === 'symptom' && m.starts_at === symptomAt)) {
      continue;
    }
    entries.push({
      at: m.starts_at,
      key: false,
      runs: [
        P(`${t.alertFiring} `),
        alertRun(alertsById.get(m.alert_id), m.alertname),
        ...(m.component ? [P(' · '), C(shortName(m.component, names))] : []),
      ],
    });
    if (m.ends_at) {
      entries.push({ at: m.ends_at, key: false, runs: [P(`${t.alertResolved} `), P(m.alertname)] });
    }
  }
  if (report) {
    const counts = (v: string) => report.cards.filter((c) => c.verdict === v).length;
    const stageALine = t.stageA(report.cards.length, counts('abnormal'), counts('normal'), counts('undeterminable'));
    entries.push({ at: report.rendered_at, key: true, runs: [P(stageALine)] });
  }
  if (out && i.research?.finished_at) {
    const researchLine = t.research(out.hypotheses.length, out.next_checks.length);
    entries.push({ at: i.research.finished_at, key: true, runs: [P(researchLine)] });
  }
  if (inc.state === 'resolved' && inc.ended_at) {
    entries.push({ at: inc.ended_at, key: true, runs: [P(t.resolvedAt)] });
  }
  entries.sort((a, b) => ms(a.at) - ms(b.at));
  const timeline: NotifyBlock[] = [];
  let keyLines = 0;
  for (const e of entries) {
    const scope: Scope = e.key && keyLines < 9 ? 'all' : 'full';
    if (scope === 'all') {
      keyLines++;
    }
    timeline.push(item([C(clock(e.at, day)), P(' '), ...e.runs], { scope }));
  }

  // ---- 关键问题 ----
  const keyIssue: NotifyBlock[] = [];
  const chosen = out ? (out.hypotheses.find((h) => h.id === out.conclusion.hypothesis_id) ?? null) : null;
  if (out) {
    keyIssue.push(
      text([
        B(`${t.conclusion}${t.level[out.conclusion.level] ?? out.conclusion.level}（${out.conclusion.level}）`),
        ...(chosen ? [P(' · '), C(shortName(chosen.root_component, names)), P(`（${chosen.id}）`)] : []),
      ]),
    );
    if (out.last_resort_route) {
      keyIssue.push(
        text([
          B(t.lastResort),
          C(out.last_resort_route.route_id),
          P(`（${out.last_resort_route.model}）${t.sep}${t.lastResortWhy}`),
        ]),
      );
    }
  } else {
    // 没有模型结论时先写研判的状态（研判中、失败或没有研判，结论块不再写它，ADR 0211），再写规则判定（ADR 0178），
    // 再写阶段 A 的根因候选
    if (researchStatus) {
      keyIssue.push(text([P(t.researchLine), ...researchStatus]));
    }
    keyIssue.push(...ruleBlocks(x, rules));
    const top = inc.candidates[0];
    const ambiguity = inc.root.ambiguous ? `${t.sep}${t.ambiguous(inc.root.margin)}` : '';
    const candidate = inc.root.component ? shortName(inc.root.component, names) : t.noRoot;
    keyIssue.push(
      text([B(t.stageACandidate), C(candidate), ...(top ? [P(`（${t.score(top.score)}${ambiguity}）`)] : [])]),
    );
    inc.candidates.slice(1, 3).forEach((c, k) => {
      keyIssue.push(item([P(`${k + 2}. `), C(shortName(c.component, names)), P(`（${t.score(c.score)}）`)]));
    });
  }
  const disposition = out?.disposition ?? i.stageA?.disposition ?? null;
  const stageA = i.stageA;
  if (disposition !== null && stageA) {
    keyIssue.push(
      text([
        P(t.dispositionLine),
        B(t.disposition[disposition] ?? disposition),
        P(` · ${t.stageAReason}${t.dispositionReason[stageA.disposition_reason] ?? stageA.disposition_reason}`),
        ...(inc.root.ambiguous && inc.candidates[0]
          ? [P(`（${t.candidates(inc.candidates.length, inc.candidates[0].score, inc.root.margin)}）`)]
          : []),
      ]),
    );
  }
  if (out) {
    keyIssue.push(...ladderBlocks(x, out, chosen));
    if (chosen) {
      keyIssue.push(text([I(`${t.model}${t.mechanism}${chosen.mechanism}`)], { model: true }));
      keyIssue.push(...sampleLines(t, i.language, chosen.mechanism_refs ?? [], cards, (c) => why('stage_a', c)));
      keyIssue.push(...controlLines(t, cards));
    }
    if (out.summary) {
      keyIssue.push(text([I(`${t.model}${t.summary}${out.summary}`)], { model: true, scope: 'full' }));
    }
    if (i.researchRootMismatch && out.conclusion.root_component && inc.root.component) {
      const mismatch = t.rootMismatch(
        shortName(out.conclusion.root_component, names),
        shortName(inc.root.component, names),
      );
      keyIssue.push(text([P(mismatch)]));
    }
    if (out.stop_reason) {
      keyIssue.push(text([P(t.stop), P(why('research', out.stop_reason))], { scope: 'full' }));
    }
    keyIssue.push(text([P(t.hypotheses)], { scope: 'full' }));
    for (const h of hypothesisOrder(out)) {
      if (h.id === chosen?.id) {
        continue;
      }
      keyIssue.push(item([C(hypLabel(x, h)), P(` · ${t.status[h.status] ?? h.status}`)], { scope: 'full' }));
      keyIssue.push(text([I(`${t.model}${t.mechanism}${h.mechanism}`)], { model: true, scope: 'full', indent: 1 }));
    }
  }

  // ---- 拓扑联系 ----
  const topology = topologySection(x, i.subgraph ?? null, root, alerts);

  // ---- 解决方案 ----
  const remedy: NotifyBlock[] = [];
  const nums = numbered(i.proposals.filter((p) => p.state !== 'duplicate'));
  for (const { n, p } of nums) {
    remedy.push(
      item([
        B(t.proposal(n)),
        C(p.action),
        P(' → '),
        C(p.target.display),
        P(`（${t.tier(p.tier)}${t.sep}${t.proposalState[p.state] ?? p.state}）`),
      ]),
    );
    const v = i.actionVerify?.(p.action);
    if (v && v.checks.length) {
      remedy.push(text([P(t.verify), P(t.verifyAction(v.windowSeconds, v.checks.join('；')))], { indent: 1 }));
    }
    if (p.execution) {
      remedy.push(text([P(t.execution), C(p.execution.phase)], { indent: 1 }));
    }
    const pr = i.pulls?.get(p.proposal_id);
    if (pr) {
      remedy.push(text([P(t.pull), L(pr, pr)], { indent: 1 }));
    }
    if (p.state === 'awaiting_approval' && p.tier === 'H') {
      remedy.push(text([P(t.hTier)], { indent: 1 }));
    }
  }
  (out?.recommendations ?? []).forEach((r, k) => {
    const scope: Scope = k < 3 ? 'all' : 'full';
    const runs: NotifyRun[] = [C(r.id), P(' '), r.generated_by === 'model' ? I(`${t.model}${r.title}`) : B(r.title)];
    if (r.action_id) {
      runs.push(P(' · '), C(r.action_id));
    }
    remedy.push(item(runs, { scope, model: r.generated_by === 'model' }));
    if (r.steps.length) {
      const steps = [I(`${t.model}${t.steps}`), ...codeList(r.steps, '；')];
      remedy.push(text(steps, { scope: 'full', model: true, indent: 1 }));
    }
    const refCards = r.evidence_refs.filter((e) => cards.get(e)?.verdict === 'abnormal');
    const refAlerts = r.evidence_refs.filter((e) => {
      const a = alertsByRef.get(e);
      return a && a.status === 'firing';
    });
    const verify: NotifyRun[][] = [];
    if (refCards.length) {
      verify.push([P(t.verifyCards(refCards.join(t.list)))]);
    }
    if (refAlerts.length) {
      verify.push([P(t.verifyAlerts(refAlerts.map((e) => alertsByRef.get(e)!.alertname).join(t.list)))]);
    }
    if (r.action_id) {
      const v = i.actionVerify?.(r.action_id);
      if (v && v.checks.length) {
        verify.push([P(t.verifyAction(v.windowSeconds, v.checks.join('；')))]);
      }
    }
    const verifyRuns = verify.length ? joinRuns(verify, '；') : [P(t.verifyNone)];
    remedy.push(text([P(t.verify), ...verifyRuns], { scope, indent: 1 }));
  });
  if (i.stageA?.runbooks.length) {
    remedy.push(text([P(t.runbook), ...codeList(i.stageA.runbooks.slice(0, 3), t.list)]));
  }
  if (!remedy.length) {
    remedy.push(text([P(t.noRemedy)]));
  }

  // ---- 证据链 ----
  const evidence = evidenceBlocks(x, out, stageCards, i.subgraph ?? null);

  // ---- 业务关键信号 ----
  const signals = signalsBlocks(x, [...cards.values()]);

  // ---- 结论块（ADR 0204、0211）：标题之下按需写根因、现象、影响、下一步各一行，聊天渠道的首屏只有它们 ----
  // 根因行只在结论站得住时出现：模型结论为证据一致或可能，或有规则判定；待确认、无法判定、研判中或失败时不写，
  // 研判的状态与档位在关键问题段
  let rootRuns: NotifyRun[] | null = null;
  if (out && chosen && (out.conclusion.level === 'evidence_consistent' || out.conclusion.level === 'likely')) {
    const sentence = out.summary ? summaryLead(out.summary) : '';
    rootRuns = [
      ...(sentence
        ? [I(`${t.head.modelLevel(t.level[out.conclusion.level] ?? out.conclusion.level)}${sentence}`)]
        : [
            I(t.head.modelLevel(t.level[out.conclusion.level] ?? out.conclusion.level)),
            C(shortName(chosen.root_component, names)),
          ]),
    ];
  } else if (rules[0]) {
    const mechanism =
      rules[0].mechanism[i.language === 'zh' ? 'zh-CN' : 'en'] ?? rules[0].mechanism['zh-CN'] ?? rules[0].mechanism.en;
    rootRuns = [
      P(t.head.rule),
      ...(mechanism ? [P(clipText(mechanism, HEAD_SAY_MAX))] : [C(shortName(rules[0].root_component, names))]),
    ];
  }
  const { runs: headImpact, titles: impactTitles } = impactRuns(x, [
    ...impactCards,
    ...businessSignals([...cards.values()])
      .filter((s) => !s.near)
      .map((s) => s.card),
  ]);
  // 现象行：异常的检查；没有时为头条告警的描述（标题已经用了它的摘要），描述也没有时为摘要
  const lead = headlineAlert ? alertLead(headlineAlert, i.alertTitle?.(headlineAlert) ?? null) : null;
  const symptom = report ? symptomRuns(x, stageCards, root, impactTitles, lead) : lead ? [P(lead)] : [];
  // 影响行：当前的影响；阶段 A 没有发现影响时写“当前未影响业务”，再写若持续会波及的业务对象（观测失明时不下这个判断）
  let impactLine: NotifyRun[] | null = null;
  if (headImpact.length) {
    impactLine = headImpact;
  } else if (report && !report.observability_blind && !i.upstreamImpact?.length) {
    const blast = blastRadius(i.subgraph ?? null, root, i.objectService);
    impactLine = [P(t.head.noImpact), ...(blast.length ? [P(t.head.ifPersists(blast.join(t.list)))] : [])];
  }
  const firstRecommendation = out?.recommendations[0];
  const nextByModel = !nums[0] && firstRecommendation?.generated_by === 'model';
  let nextRuns: NotifyRun[] | null = null;
  if (nums[0]) {
    const { n, p } = nums[0];
    nextRuns = [P(t.head.proposal(n)), C(p.action), P(' → '), C(p.target.display)];
  } else if (firstRecommendation) {
    nextRuns =
      firstRecommendation.generated_by === 'model'
        ? [I(`${t.model}${firstRecommendation.title}`)]
        : [B(firstRecommendation.title)];
  } else if (i.stageA?.runbooks.length) {
    nextRuns = [P(t.head.runbook), ...codeList(i.stageA.runbooks.slice(0, 2), t.list)];
  }
  const brief: NotifyBlock[] = [
    ...(rootRuns ? [text([P(t.briefRoot), ...rootRuns], { model: !!out })] : []),
    ...(symptom.length ? [text([P(t.briefSymptom), ...symptom])] : []),
    ...(impactLine ? [text([P(t.briefImpact), ...impactLine])] : []),
    ...(nextRuns ? [text([P(t.briefNext), ...nextRuns], { model: nextByModel })] : []),
  ];
  // 状态行末尾的处置建议：无法判定或还没有阶段 A 报告时不写
  const advice = disposition !== null && stageA ? (t.advice[disposition] ?? null) : null;

  const sections: NotifySection[] = [
    { kind: 'situation', title: t.sec.situation, priority: 0, blocks: situation },
    ...(signals.length
      ? [
          {
            kind: 'signals' as const,
            title: t.sec.signals,
            priority: 7,
            omitted: t.omitted.signals,
            blocks: signals,
          },
        ]
      : []),
    {
      kind: 'situation',
      title: t.timelineHead(day.date.slice(5), tzLabel(tz, new Date(inc.first_firing_at))),
      priority: 4,
      omitted: t.omitted.timeline,
      blocks: timeline,
    },
    { kind: 'key_issue', title: t.sec.key_issue, priority: 6, omitted: t.omitted.key_issue, blocks: keyIssue },
    { kind: 'topology', title: t.sec.topology, priority: 3, omitted: t.omitted.topology, blocks: topology },
    { kind: 'remedy', title: t.sec.remedy, priority: 5, omitted: t.omitted.remedy, blocks: remedy },
    {
      kind: 'evidence',
      title: t.sec.evidence,
      priority: 2,
      folded: true,
      omitted: t.omitted.evidence,
      blocks: evidence,
    },
  ];

  const buttons: NotifyButton[] = [];
  const targets: ButtonTarget[] = [];
  const base = {
    incidentId: inc.incident_id,
    incidentVersion: inc.incident_version,
    researchRunId: i.research?.run_id ?? null,
    rootComponent: null,
    disposition: null,
    choices: [] as string[],
  };
  const add = (kind: NotifyButton['kind'], label: string, key: string, extra: Partial<ButtonTarget> = {}) => {
    buttons.push({ kind, label, callback: key, url: null });
    targets.push({ ...base, key, kind, proposalId: null, tier: null, ...extra });
  };
  const consoleLink = (path: string) => `${i.consoleUrl.replace(/\/+$/, '')}${path}`;
  for (const { n, p } of nums) {
    if (p.state === 'awaiting_approval') {
      if (p.tier === 'L') {
        add('approve', t.approve(n), `approve:${p.proposal_id}`, { proposalId: p.proposal_id, tier: 'L' });
      } else {
        buttons.push({
          kind: 'open_console',
          label: t.approveInConsole(n),
          callback: null,
          url: consoleLink(`/actions/${p.proposal_id}`),
        });
      }
      add('reject', t.reject(n), `reject:${p.proposal_id}`, { proposalId: p.proposal_id, tier: p.tier });
    } else if (undoable(p)) {
      add('undo', t.undo(n), `undo:${p.proposal_id}`, { proposalId: p.proposal_id, tier: p.tier });
    }
  }
  const concluded = out?.conclusion.root_component ?? (i.research ? null : inc.root.component);
  const scope = i.research?.run_id ?? `v${inc.incident_version}`;
  if (concluded) {
    const choices = [
      ...new Set([
        ...inc.components,
        ...inc.candidates.map((c) => c.component),
        ...(out?.hypotheses.map((h) => h.root_component) ?? []),
      ]),
    ];
    add('feedback_confirm', t.fbConfirm, `fbc:${scope}`, { rootComponent: concluded });
    add('feedback_reject', t.fbReject, `fbr:${scope}`, { choices });
  }
  if (disposition !== null) {
    add('disposition_confirm', t.dpConfirm, `dpc:${scope}`, { disposition });
    add('disposition_reject', t.dpReject, `dpr:${scope}`, { disposition });
  }
  if (inc.state === 'resolved') {
    add('resolved_confirm', t.resolved, `rc:${inc.incident_id}`);
  } else if (inc.state === 'firing' && !i.claim) {
    add('claim', t.claim, `cl:${inc.incident_id}`);
  }
  buttons.push({
    kind: 'open_console',
    label: t.open,
    callback: null,
    url: consoleIncident(links, inc.incident_id),
  });

  return {
    message: {
      incident_id: inc.incident_id,
      incident_version: inc.incident_version,
      prefix: i.prefix,
      severity: inc.severity,
      title: `${t.title(rootTitle, members.length)} · ${t.state[inc.state] ?? inc.state}`.slice(0, 200),
      headline,
      brief,
      sections,
      buttons,
      banner,
      advice,
    },
    targets,
  };
}

/**
 * 已结束事件的消息成功编辑满上限后的最后一次编辑（ADR 0173）
 */
export function finalMessage(d: DesiredIncidentMessage): DesiredIncidentMessage {
  const t = T[d.language];
  const open = [...d.message.buttons].reverse().find((b) => b.kind === 'open_console' && b.url !== null);
  if (!open?.url) {
    throw new Error(`事件 ${d.incidentId} 的消息没有打开控制台的按钮`);
  }
  const situation = d.message.sections.find((s) => s.kind === 'situation');
  const keyIssue = d.message.sections.find((s) => s.kind === 'key_issue');
  const note = text([P(t.finalNote), L(t.console, open.url)]);
  const sections: NotifySection[] = [
    situation
      ? { ...situation, blocks: [...situation.blocks, note] }
      : { kind: 'situation', title: t.sec.situation, priority: 0, blocks: [note] },
    ...(keyIssue ? [keyIssue] : []),
  ];
  return { ...d, message: { ...d.message, sections, buttons: [open] }, targets: [] };
}

export function laneOf(inc: Incident, proposals: Proposal[]): DesiredIncidentMessage['lane'] {
  if (inc.state === 'resolved' || inc.state === 'merged') {
    return 'recovery';
  }
  if (inc.severity === 'critical' || proposals.some((p) => p.state === 'awaiting_approval')) {
    return 'urgent';
  }
  return 'edit';
}
