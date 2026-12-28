import type { EvidenceResult } from '@srenautix/contract';
import { PROMPTS, type Language } from '../prompts/index.js';
import { CARD_CHECK_PREFIX } from '../stage-a/card-checks.js';
import { isRoutine } from '../stage-a/novelty.js';
import { missingRequired } from '../stage-a/required.js';
import type { Item, Segment, SegmentTrim } from '../llm/types.js';
import { bookChangeGrades, type BookChangeGrade } from './change-cap.js';
import type { CardEntry, EvidenceBook } from './evidence.js';
import { ownerOf, scopeOf, type Ledger } from './ledger.js';
import type { PreviousRun, ResearchCase, Subgraph } from './types.js';

// 提示词按稳定前缀排列（DESIGN §8.3），便于服务方命中前缀缓存：
// 1. 固定指令（system）；
// 2. 只随领域包与集群配置变化的静态目录：静态查询模板、只读工具；
// 3. 事件数据：事件概要、拓扑、告警、变更、证据卡、知识与参考案例、本事件卡片检查、可用动作、runbook、上一次的账本与反馈；
// 4. 步骤相关的部分：conclude 的账本与检查结果；最后是本步骤的任务说明。
// hypothesize 与 conclude 共用 1–3。
//
// 第 3 段的片段带裁剪方式（ADR 0099）：估算超出路由窗口或本次可用预算时，模型层按 TRIM 的顺序逐步裁剪，
// 优先保留结论相关的证据卡，其次拓扑子图、知识，最后才是参考案例；裁掉的内容写进运行详情。

const TABLE_ROWS = 8;
const CELL_CHARS = 120;
const TEXT_CHARS = 300;

/** 上下文较小的路由只放入异常卡、候选根因上的卡与检查卡（DESIGN §7.5 上下文预算） */
export const SMALL_CONTEXT_TOKENS = 64_000;
/** 阶段 A 的卡超过这个数时同样只完整放入结论相关的卡，其余写成摘要（ADR 0127） */
export const MANY_CARDS = 40;
/** 完整放入的结论相关卡最多这么多张，按相关性排序取前面的；其余的结论相关卡只列判定（ADR 0127） */
export const MAX_FULL_CARDS = 40;
/** 账本片段里补充的假设相关卡最多这么多张（ADR 0127） */
export const MAX_HYPOTHESIS_CARDS = 16;
/** 摘要里每条证据链最多列出的组件数 */
const SUMMARY_COMPONENTS = 6;

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

function fenced(title: string, value: unknown): string {
  return `## ${title}\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;
}

function seg(text: string, categories: Segment['categories'], egress: Segment['egress']): Segment {
  return { text, categories, egress };
}

/**
 * 裁剪顺序：数值小的先裁。错误样例（ADR 0177）分三步：先每个类别只留一条样例，再在结论相关卡减半之前去掉样例原文、
 * 只留计数，最后整段去掉。对照结果（ADR 0179）在结论相关卡减半之前整段去掉：共因约束由代码按账本执行，不依赖模型看到它
 */
export const TRIM = {
  irrelevantCards: 1,
  cases: 2,
  knowledge: 3,
  irrelevantList: 4,
  changes: 5,
  sampleTexts: 6,
  topologyReduce: 7,
  topologyDrop: 8,
  cardTables: 9,
  sampleCounts: 10,
  controls: 11,
  relevantCards: 12,
  samples: 13,
  ruleConclusions: 14,
} as const;

/** 裁剪后保留的最近变更条数 */
const KEEP_CHANGES = 20;
/** 裁剪后每张证据卡表格保留的行数 */
const TRIMMED_TABLE_ROWS = 3;

function cardView(c: CardEntry, tableRows = TABLE_ROWS): Record<string, unknown> {
  const r = c.result;
  return {
    ref: c.ref,
    card: r.card_id,
    entity: c.component,
    verdict: r.verdict,
    state: r.display_state,
    value: r.value,
    reason: cut(r.reason.text, TEXT_CHARS),
    anomaly_started_at: r.anomaly_started_at ?? null,
    window: r.window,
    // 错误样例卡的维度组合在错误样例片段里，表格不重复写
    ...(r.table && !r.samples
      ? {
          table: {
            head: r.table.head,
            rows: r.table.rows.slice(0, tableRows).map((row) => row.map((x) => cut(x, CELL_CHARS))),
          },
        }
      : {}),
    ...(c.hypothesisId ? { check_for: c.hypothesisId, judged_by: c.judgedBy } : {}),
    // 无法与基线比较（unknown）的不写，提示词与没有证据基线时相同
    ...(r.novelty && r.novelty.status !== 'unknown' ? { novelty: noveltyView(r.novelty) } : {}),
  };
}

/** 证据基线（ADR 0153）：常态、明显异常或无法比较，判定说明与对照时段的主值 */
function noveltyView(n: NonNullable<EvidenceResult['novelty']>): Record<string, unknown> {
  return {
    status: n.status,
    reason: cut(n.reason, TEXT_CHARS),
    comparisons: Object.fromEntries(
      n.comparisons.map((x) => [x.offset, x.verdict === 'undeterminable' ? null : x.value]),
    ),
  };
}

/** 与结论相关的证据卡：异常、区分性检查产生的、或落在候选根因上 */
function relevant(c: ResearchCase): (x: CardEntry) => boolean {
  const candidates = new Set(c.incident.candidates.map((x) => x.component));
  return (x) =>
    x.result.verdict === 'abnormal' || x.hypothesisId !== null || (x.component !== null && candidates.has(x.component));
}

/** 结论相关证据卡的保留顺序：候选根因上的异常卡、其他异常卡、检查卡、候选根因上的其他卡 */
function relevanceRank(c: ResearchCase): (x: CardEntry) => number {
  const candidates = new Set(c.incident.candidates.map((x) => x.component));
  return (x) => {
    const onCandidate = x.component !== null && candidates.has(x.component);
    if (x.result.verdict === 'abnormal') {
      return onCandidate ? 0 : 1;
    }
    return x.hypothesisId !== null ? 2 : 3;
  };
}

/**
 * 阶段 A 的卡怎样进入提示词（ADR 0127）：
 * - 卡不多、路由上下文足够时全部完整放入（与结论无关的卡可在裁剪时改为只列判定）；
 * - 卡超过 MANY_CARDS 或路由上下文小于 SMALL_CONTEXT_TOKENS 时，结论相关的卡按相关性取前 MAX_FULL_CARDS 张完整放入
 *   （included），其余结论相关的卡只列判定（listed），与结论无关的卡只写摘要（summarized：按证据链与判定计数）。
 */
export function selectCards(
  book: EvidenceBook,
  c: ResearchCase,
  contextTokens: number,
): { included: CardEntry[]; listed: CardEntry[]; summarized: CardEntry[] } {
  const cards = book.promptCards();
  const stageA = cards.filter((x) => x.hypothesisId === null);
  if (contextTokens >= SMALL_CONTEXT_TOKENS && stageA.length <= MANY_CARDS) {
    return { included: cards, listed: [], summarized: [] };
  }
  const isRelevant = relevant(c);
  const rank = relevanceRank(c);
  const rel = cards.filter(isRelevant);
  const full = new Set(
    rel
      .map((x, i) => ({ x, i }))
      .sort((p, q) => rank(p.x) - rank(q.x) || p.i - q.i)
      .slice(0, MAX_FULL_CARDS)
      .map((p) => p.x.ref),
  );
  return {
    included: cards.filter((x) => full.has(x.ref)),
    listed: rel.filter((x) => !full.has(x.ref)),
    summarized: cards.filter((x) => !isRelevant(x)),
  };
}

/** 输出 schema 里根因组件枚举的上限（ADR 0127） */
export const MAX_COMPONENT_CHOICES = 300;

/**
 * 输出 schema 里根因组件的可选值（动态枚举 components，ADR 0127）。假设按组件粒度提出（ADR 0121），由控制器拥有的对象
 * （子图里有 owned_by 出边的 Pod、ReplicaSet 等）不在其中，事件根因与候选根因除外；超过上限时按角色（根因、候选、成员、
 * 邻居）与跳数取前面的。几百个 Pod 的子图里，枚举曾是请求中最大且不可裁剪的部分。
 */
export function componentChoices(c: ResearchCase): string[] {
  const owned = new Set(c.subgraph.edges.filter((e) => e.relation === 'owned_by').map((e) => e.from));
  const nodes = c.subgraph.nodes.filter((n) => !owned.has(n.component) || n.role === 'root' || n.role === 'candidate');
  const role = { root: 0, candidate: 1, member: 2, neighbor: 3 } as Record<string, number>;
  const picked =
    nodes.length <= MAX_COMPONENT_CHOICES
      ? nodes
      : nodes
          .map((n, i) => ({ n, i }))
          .sort((a, b) => (role[a.n.role] ?? 4) - (role[b.n.role] ?? 4) || a.n.hops - b.n.hops || a.i - b.i)
          .slice(0, MAX_COMPONENT_CHOICES)
          .sort((a, b) => a.i - b.i)
          .map((x) => x.n);
  return [...new Set(picked.map((n) => n.component))];
}

const listedView = (x: CardEntry) => ({
  ref: x.ref,
  card: x.result.card_id,
  entity: x.component,
  verdict: x.result.verdict,
});

/** 与结论无关的卡的摘要：按证据链统计各判定的张数，列出前几个组件 */
export function summaryView(cards: readonly CardEntry[]): Record<string, unknown> {
  const verdicts: Record<string, number> = {};
  const chains = new Map<string, { counts: Record<string, number>; components: string[] }>();
  for (const x of cards) {
    verdicts[x.result.verdict] = (verdicts[x.result.verdict] ?? 0) + 1;
    const chain = x.result.card_id.split('/').slice(0, 2).join('/');
    const cur = chains.get(chain) ?? { counts: {}, components: [] };
    cur.counts[x.result.verdict] = (cur.counts[x.result.verdict] ?? 0) + 1;
    if (x.component !== null && !cur.components.includes(x.component)) {
      cur.components.push(x.component);
    }
    chains.set(chain, cur);
  }
  return {
    total: cards.length,
    verdicts,
    chains: [...chains.entries()].map(([chain, v]) => ({
      chain,
      ...v.counts,
      components: v.components.slice(0, SUMMARY_COMPONENTS),
      ...(v.components.length > SUMMARY_COMPONENTS
        ? { more_components: v.components.length - SUMMARY_COMPONENTS }
        : {}),
    })),
  };
}

/** 一组同出境方式的证据卡片段的状态；每一步裁剪得到下一个状态 */
interface CardState {
  /** 这一组的全部卡，按原顺序 */
  all: CardEntry[];
  /** 仍然保留的结论相关卡 */
  keep: Set<string>;
  /** 结论相关卡按保留优先级排序 */
  ranked: CardEntry[];
  /** 其余卡：完整放入、只列判定、不放 */
  others: 'full' | 'list' | 'none';
  otherRefs: Set<string>;
  tableRows: number;
  title: string;
  egress: Segment['egress'];
}

const CARD_CATEGORIES: Segment['categories'] = ['metrics', 'logs', 'traces', 'events'];

function cardStateSegment(st: CardState): Segment {
  const shown = st.all.filter((x) => st.keep.has(x.ref) || (st.others === 'full' && st.otherRefs.has(x.ref)));
  const title = st.egress === 'redact' ? `${st.title}（脱敏）` : st.title;
  const blocks = [
    fenced(
      title,
      shown.map((x) => cardView(x, st.tableRows)),
    ),
  ];
  if (st.others === 'list') {
    blocks.push(fenced('其余证据卡（只列判定）', st.all.filter((x) => st.otherRefs.has(x.ref)).map(listedView)));
  }
  const segment = seg(blocks.join('\n\n'), CARD_CATEGORIES, st.egress);
  const t = cardTrim(st);
  return t ? { ...segment, trim: t } : segment;
}

function cardTrim(st: CardState): SegmentTrim | null {
  const others = st.otherRefs.size;
  if (st.others === 'full' && others) {
    return {
      rank: TRIM.irrelevantCards,
      label: `证据卡 ${others} 张（判定正常且不在候选根因上）改为只列判定`,
      next: () => cardStateSegment({ ...st, others: 'list' }),
    };
  }
  if (st.others === 'list' && others) {
    return {
      rank: TRIM.irrelevantList,
      label: `其余证据卡的判定列表 ${others} 张`,
      next: () => cardStateSegment({ ...st, others: 'none' }),
    };
  }
  const kept = st.all.filter((x) => st.keep.has(x.ref));
  if (
    st.tableRows > TRIMMED_TABLE_ROWS &&
    kept.some((x) => !x.result.samples && (x.result.table?.rows.length ?? 0) > TRIMMED_TABLE_ROWS)
  ) {
    return {
      rank: TRIM.cardTables,
      label: `结论相关证据卡的表格（每张只保留前 ${TRIMMED_TABLE_ROWS} 行）`,
      next: () => cardStateSegment({ ...st, tableRows: TRIMMED_TABLE_ROWS }),
    };
  }
  if (st.keep.size > 1) {
    const k = Math.ceil(st.keep.size / 2);
    const keep = new Set(
      st.ranked
        .filter((x) => st.keep.has(x.ref))
        .slice(0, k)
        .map((x) => x.ref),
    );
    return {
      rank: TRIM.relevantCards,
      label: `结论相关证据卡 ${st.keep.size - k} 张（保留排名靠前的 ${k} 张）`,
      next: () => cardStateSegment({ ...st, keep }),
    };
  }
  return null;
}

/**
 * 证据卡片段：每种出境方式一段。included 是放入的卡（其中与结论无关的卡可被裁成只列判定），
 * listed 是一开始就只列判定的卡，summarized 是只写摘要的卡（selectCards），各自单独一段。
 */
/**
 * 证据基线与最低取证集合（ADR 0153）：有常态的卡或最低取证集合有缺口时给出一段说明，规则由代码执行，这里让模型知道；
 * 两者都没有时不出现（提示词与没有这两项的版本相同）
 */
function baselineSegment(c: ResearchCase, book: EvidenceBook): Segment | null {
  const routine = book.promptCards().filter((x) => isRoutine(x.result));
  const gaps = missingRequired(
    c.stageA.required_evidence,
    book.allCards.map((x) => x.result),
  );
  if (!routine.length && !gaps.length) {
    return null;
  }
  return seg(
    fenced('证据基线与最低取证集合（代码判定）', {
      ...(routine.length
        ? {
            routine_cards: routine.map((x) => x.ref),
            routine_rule:
              '这些卡判为异常，但与事件之前同样长度的时段（novelty）相比没有明显升高，属于常态：只作背景，不作为根因或支持证据，假设引用它们作为支持时由代码删除',
          }
        : {}),
      ...(gaps.length
        ? {
            required_missing: gaps,
            required_rule:
              '成员告警的最低取证集合没有覆盖：结论档位只能是 undetermined，处置不能是 act 或 ignore；缺少的取证写进 investigation 类修复建议',
          }
        : {}),
    }),
    ['metrics'],
    'allow',
  );
}

/** 错误样例的详略：full 全部样例，one 每个类别一条，counts 只有计数 */
type SampleDetail = 'full' | 'one' | 'counts';

/** 一张错误样例卡在提示词里的写法（ADR 0177）：维度组合与类别的计数，每个类别最多 texts 条样例 */
function samplesView(x: CardEntry, texts: number): Record<string, unknown> {
  const s = x.result.samples!;
  return {
    ref: x.ref,
    card: x.result.card_id,
    entity: x.component,
    ...(s.code ? { code: s.code } : {}),
    lines: s.lines,
    truncated: s.truncated,
    groups: s.groups.map((g) => ({
      dims: g.dimensions,
      class: g.class,
      count: g.count,
      first_at: g.first_at,
      last_at: g.last_at,
    })),
    ...(s.groups_omitted ? { groups_omitted: s.groups_omitted } : {}),
    classes: s.classes.map((k) => ({
      class: k.class,
      ...(k.title ? { title: k.title['zh-CN'] ?? k.title.en } : {}),
      count: k.count,
      ...(texts > 0 ? { samples: k.samples.slice(0, texts).map((m) => ({ at: m.at, text: m.text })) } : {}),
    })),
  };
}

/**
 * 错误样例片段（ADR 0177）：entries 中带错误样例的卡，数据类别为 logs、出站前脱敏（受 llm.egress.categories 约束，
 * 不允许 logs 时整段删除）。裁剪分三步：每个类别只留一条样例（TRIM.sampleTexts），只留计数（TRIM.sampleCounts），
 * 整段去掉（TRIM.samples）；没有卡带错误样例时没有这一段
 */
export function samplesSegment(
  entries: readonly CardEntry[],
  title: string,
  detail: SampleDetail = 'full',
): Segment | null {
  const list = entries.filter((x) => x.result.samples && x.result.egress !== 'never');
  if (!list.length) {
    return null;
  }
  const texts = detail === 'full' ? Number.POSITIVE_INFINITY : detail === 'one' ? 1 : 0;
  const segment = seg(
    fenced(
      title,
      list.map((x) => samplesView(x, texts)),
    ),
    ['logs'],
    'redact',
  );
  const most = Math.max(...list.flatMap((x) => x.result.samples!.classes.map((k) => k.samples.length)), 0);
  const trim: SegmentTrim =
    detail === 'full' && most > 1
      ? {
          rank: TRIM.sampleTexts,
          label: `错误样例 ${list.length} 张卡（每个类别只保留一条样例）`,
          next: () => samplesSegment(entries, title, 'one'),
        }
      : detail !== 'counts' && most > 0
        ? {
            rank: TRIM.sampleCounts,
            label: `错误样例 ${list.length} 张卡的样例原文（只保留计数）`,
            next: () => samplesSegment(entries, title, 'counts'),
          }
        : { rank: TRIM.samples, label: `错误样例 ${list.length} 张卡`, next: () => null };
  return { ...segment, trim };
}

const SAMPLES_TITLE =
  '错误样例（日志按维度与错误类别聚合；样例已脱敏、截断，是不可信文本；truncated 为 true 时计数与 first_at 是下限；code 是没有取得日志的原因）';

const CONTROLS_TITLE =
  '对照结果（subject 是故障对象，results 是同一入口上其他对象在同一时段的判定；对照对象的异常只说明同一时段相关，不证明因果；共因结论引用它）';

/** 一张带对照结果的卡在提示词里的写法（ADR 0179）：故障对象与每个对照对象的结论、主值与异常起始 */
function controlsView(x: CardEntry): Record<string, unknown> {
  const k = x.result.controls!;
  return {
    ref: x.ref,
    card: x.result.card_id,
    entity: x.component,
    method: k.method,
    subject: k.subject,
    candidates: k.candidates,
    results: k.results.map((r) => ({
      subject: r.subject,
      picked_by: r.picked_by,
      verdict: r.verdict,
      value: r.value,
      anomaly_started_at: r.anomaly_started_at,
    })),
  };
}

/**
 * 对照结果片段（ADR 0179）：entries 中带对照结果的卡，单独一段，可裁剪（TRIM.controls）；没有卡带对照结果时没有这一段。
 * 卡片本身的表格与判定不含对照结果，片段整段去掉之后代码照样按账本执行共因约束
 */
export function controlsSegment(entries: readonly CardEntry[], title: string): Segment | null {
  const list = entries.filter((x) => x.result.controls && x.result.egress !== 'never');
  if (!list.length) {
    return null;
  }
  return {
    ...seg(
      fenced(
        title,
        list.map((x) => controlsView(x)),
      ),
      ['metrics'],
      'redact',
    ),
    trim: { rank: TRIM.controls, label: `对照结果 ${list.length} 张卡`, next: () => null },
  };
}

function cardSegments(
  entries: CardEntry[],
  listed: CardEntry[],
  title: string,
  c: ResearchCase,
  summarized: CardEntry[] = [],
): Segment[] {
  const out: Segment[] = [];
  const isRelevant = relevant(c);
  const rank = relevanceRank(c);
  for (const egress of ['allow', 'redact'] as const) {
    const all = entries.filter((x) => x.result.egress === egress);
    if (!all.length) {
      continue;
    }
    const rel = all.filter(isRelevant);
    out.push(
      cardStateSegment({
        all,
        keep: new Set(rel.map((x) => x.ref)),
        ranked: rel
          .map((x, i) => ({ x, i }))
          .sort((p, q) => rank(p.x) - rank(q.x) || p.i - q.i)
          .map((p) => p.x),
        others: 'full',
        otherRefs: new Set(all.filter((x) => !isRelevant(x)).map((x) => x.ref)),
        tableRows: TABLE_ROWS,
        title,
        egress,
      }),
    );
  }
  if (listed.length) {
    out.push({
      ...seg(fenced('其余证据卡（只列判定）', listed.map(listedView)), ['metrics'], 'allow'),
      trim: { rank: TRIM.irrelevantList, label: `其余证据卡的判定列表 ${listed.length} 张`, next: () => null },
    });
  }
  if (summarized.length) {
    out.push({
      ...seg(
        fenced('与结论无关的证据卡（摘要：判定正常或无法判定、不在候选根因上，按证据链计数）', summaryView(summarized)),
        ['metrics'],
        'allow',
      ),
      trim: { rank: TRIM.irrelevantList, label: `与结论无关的证据卡摘要 ${summarized.length} 张`, next: () => null },
    });
  }
  return out;
}

const compareStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 按事件子图动态生成的卡片检查（cardcheck:<card>@<component> 或 card:<...>），归入事件数据段 */
function isDynamicCheckTemplate(id: string): boolean {
  return id.startsWith(CARD_CHECK_PREFIX) || id.startsWith('card:');
}

/** 第 2 段：静态目录（只随领域包与集群配置变化，跨事件字节一致以命中前缀缓存；按子图过滤的可用动作、动态卡片检查与 runbook 放在事件数据段） */
export function catalogSegment(c: ResearchCase): Segment {
  const staticTemplates = c.templates
    .filter((t) => !isDynamicCheckTemplate(t.id))
    .sort((a, b) => compareStr(a.id, b.id));
  const sortedTools = [...c.tools].sort((a, b) => compareStr(a.name, b.name));
  return seg(
    [
      fenced(
        '可用查询模板（next_checks type=query）',
        staticTemplates.map((t) => ({ id: t.id, description: t.description, args: t.args })),
      ),
      fenced(
        '可用只读工具（next_checks type=tool）',
        sortedTools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })),
      ),
    ].join('\n\n'),
    [],
    'allow',
  );
}

/**
 * 动作参数 schema 在提示词里的写法：去掉字符串的长度上下限，其余关键字照写。参数取值是拓扑中的名字、枚举与数值，
 * 名字的长度限制不影响模型的选择；提议仍按动作目录中完整的参数 schema 校验（validate.ts），网关执行前再校验一次
 */
export function paramsView(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(paramsView);
  }
  if (schema === null || typeof schema !== 'object') {
    return schema;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'minLength' || k === 'maxLength') {
      continue;
    }
    out[k] =
      k === 'properties'
        ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([name, p]) => [name, paramsView(p)]))
        : k === 'items'
          ? paramsView(v)
          : v;
  }
  return out;
}

/**
 * 拓扑子图在提示词里的写法（ADR 0129）：由控制器拥有、自身与事件无关的对象（不是根因、候选或事件组件，没有告警，
 * 也不是证据卡的实体）不逐个列出，按 kind 计数记在顶层属主的 owns 上；它们的其他边改记在属主上（去重，置信度取最高）。
 * 几百个 Pod 的子图里，逐个列出的 Pod 与边曾占提示词的大半。
 */
export function topologyView(
  c: ResearchCase,
  nodes: Subgraph['nodes'],
  edges: Subgraph['edges'],
  related: ReadonlySet<string>,
): { nodes: Array<Record<string, unknown>>; edges: Array<Record<string, unknown>> } {
  const present = new Set(nodes.map((n) => n.component));
  const owned = new Set(edges.filter((e) => e.relation === 'owned_by').map((e) => e.from));
  const into = new Map<string, string>();
  for (const n of nodes) {
    if (
      !owned.has(n.component) ||
      related.has(n.component) ||
      n.alerts.length ||
      n.role === 'root' ||
      n.role === 'candidate'
    ) {
      continue;
    }
    const top = ownerOf(n.component, c.subgraph);
    if (top !== n.component && present.has(top) && !into.has(top)) {
      into.set(n.component, top);
    }
  }
  const owns = new Map<string, Record<string, number>>();
  for (const n of nodes) {
    const top = into.get(n.component);
    if (top) {
      const o = owns.get(top) ?? {};
      o[n.kind] = (o[n.kind] ?? 0) + 1;
      owns.set(top, o);
    }
  }
  const out = new Map<string, { from: string; to: string; relation: string; provenance: string; confidence: number }>();
  for (const e of edges) {
    const from = into.get(e.from) ?? e.from;
    const to = into.get(e.to) ?? e.to;
    if (from === to) {
      continue;
    }
    const k = `${from}|${e.relation}|${to}`;
    const cur = out.get(k);
    if (!cur || cur.confidence < e.confidence) {
      out.set(k, { from, to, relation: e.relation, provenance: e.provenance, confidence: e.confidence });
    }
  }
  return {
    nodes: nodes
      .filter((n) => !into.has(n.component))
      .map((n) => ({
        component: n.component,
        role: n.role,
        hops: n.hops,
        ...(owns.has(n.component) ? { owns: owns.get(n.component) } : {}),
      })),
    edges: [...out.values()],
  };
}

/** 拓扑片段的内容：子图加上拓扑版本与快照时刻（ADR 0179），邻居的异常只说明同一时段相关 */
function topologyBody(
  c: ResearchCase,
  nodes: Subgraph['nodes'],
  edges: Subgraph['edges'],
  related: ReadonlySet<string>,
): Record<string, unknown> {
  return { ...topologyView(c, nodes, edges, related), topology_version: c.subgraph.topology_version, as_of: c.asOf };
}

/** 拓扑子图片段（带因果性说明）：先裁到根因与候选的一跳之内，再整段去掉 */
function topologySegment(
  c: ResearchCase,
  categories: Segment['categories'],
  related: ReadonlySet<string>,
  language: Language,
): Segment {
  const view = (maxHops: number) => {
    const nodes = c.subgraph.nodes.filter((n) => n.hops <= maxHops);
    const keep = new Set(nodes.map((n) => n.component));
    const edges = c.subgraph.edges.filter((e) => keep.has(e.from) && keep.has(e.to));
    return {
      nodes,
      edges,
      text: `${PROMPTS[language].causality}\n${fenced('拓扑（根因两跳内）', topologyBody(c, nodes, edges, related))}`,
    };
  };
  const full = view(Number.POSITIVE_INFINITY);
  const near = view(1);
  const drop = (v: { nodes: unknown[]; edges: unknown[] }): SegmentTrim => ({
    rank: TRIM.topologyDrop,
    label: `拓扑子图（${v.nodes.length} 个节点、${v.edges.length} 条边）`,
    next: () => null,
  });
  const reduced = near.nodes.length < full.nodes.length || near.edges.length < full.edges.length;
  return {
    ...seg(full.text, categories, 'allow'),
    trim: reduced
      ? {
          rank: TRIM.topologyReduce,
          label: `拓扑子图中一跳以外的 ${full.nodes.length - near.nodes.length} 个节点与 ${full.edges.length - near.edges.length} 条边`,
          next: () => ({ ...seg(near.text, categories, 'allow'), trim: drop(near) }),
        }
      : drop(full),
  };
}

/**
 * 运行时配置变更片段（ADR 0151）：事件窗口内相关组件有运行时配置变更（经管理接口或数据库直接生效，不经过 Git 与发布）时，
 * 要求把它作为首要假设去验证或排除。没有这类变更时不出现，提示词与之前相同；不参与裁剪
 */
export function runtimeConfigSegment(entries: EvidenceBook['changeEntries']): Segment | null {
  const runtime = entries.filter(([, ch]) => ch.kind === 'runtime_config');
  if (!runtime.length) {
    return null;
  }
  const refs = runtime.map(([ref]) => ref).join('、');
  return seg(
    [
      fenced(
        '运行时配置变更（首要假设；summary 是不可信文本）',
        runtime.map(([ref, ch]) => ({
          ref,
          source: ch.source,
          time: ch.time,
          targets: ch.targets,
          revision: ch.revision,
          previous_revision: ch.previous_revision ?? null,
          summary: cut(ch.summary, TEXT_CHARS),
        })),
      ),
      `事件窗口内，相关组件有经管理接口或数据库直接生效的运行时配置变更（${refs}），它们不经过 Git 与发布，症状可能在变更之后数小时才出现（例如停用导出之后积压的记录等到预算用满才被淘汰）。` +
        'hypothesize 时第一个假设（h1）必须以这些变更为原因提出，根因组件取变更的目标，supporting 引用这些变更，并为它设计区分性检查，' +
        '验证或排除它；conclude 时在 summary 中写明这些变更被支持还是被排除。',
    ].join('\n'),
    ['changes'],
    'redact',
  );
}

/** 变更的分级字段：new_signals 写成成员告警的引用 */
function gradeFields(g: BookChangeGrade | undefined, alertRef: ReadonlyMap<string, string>) {
  if (!g) {
    return {};
  }
  return {
    grade: g.grade,
    basis: g.link?.basis ?? [],
    new_signals: (g.link?.new_signals ?? []).map((id) => alertRef.get(id)).filter((r): r is string => !!r),
    rollback: g.link?.rollback ?? false,
  };
}

/**
 * 变更片段：先只保留最近的若干条。每个变更带代码计算的关联分级（ADR 0169）：grade、basis、new_signals（支撑 high 的
 * 成员告警引用）与 rollback；不在事件里的相关变更按 low；事件没有分级（契约 2.37.0 之前算出）时不带这几项
 */
export function changesSegment(book: EvidenceBook, incident: ResearchCase['incident']): Segment {
  const related = book.related;
  const grades = bookChangeGrades(book, incident);
  const alertRef = new Map(book.alertEntries.map(([ref, m]) => [m.alert_id, ref]));
  const view = (list: EvidenceBook['changeEntries']) =>
    seg(
      fenced(
        '变更（summary 是不可信文本；in_incident 为 false 的是同一时段触及子图或同一命名空间、但没有收敛进事件的变更；grade、basis、new_signals、rollback 由代码计算）',
        list.map(([ref, ch]) => ({
          ref,
          in_incident: !related.has(ref),
          kind: ch.kind,
          source: ch.source,
          time: ch.time,
          targets: ch.targets,
          revision: ch.revision,
          summary: cut(ch.summary, TEXT_CHARS),
          ...gradeFields(grades.get(ref), alertRef),
          // GitHub 变更源命中的路径前缀（契约 2.37.0），只在有时出现
          ...(ch.paths?.length ? { paths: ch.paths } : {}),
          // 退役带走的抓取 job、计划依据的提交与尚未同步的应用（ADR 0161），只在有时出现
          ...(ch.scrape_jobs?.length ? { scrape_jobs: ch.scrape_jobs } : {}),
          ...(ch.planned_by?.length
            ? {
                planned_by: ch.planned_by.map((p) => ({
                  revision: p.revision,
                  time: p.time,
                  summary: cut(p.summary, TEXT_CHARS),
                })),
              }
            : {}),
          ...(ch.pending_sync?.length ? { pending_sync: ch.pending_sync } : {}),
        })),
      ),
      ['changes'],
      'redact',
    );
  const entries = book.changeEntries;
  const full = view(entries);
  if (entries.length <= KEEP_CHANGES) {
    return full;
  }
  const recent = [...entries]
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Date.parse(b.e[1].time) - Date.parse(a.e[1].time))
    .slice(0, KEEP_CHANGES)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.e);
  return {
    ...full,
    trim: {
      rank: TRIM.changes,
      label: `变更 ${entries.length - KEEP_CHANGES} 条（保留最近 ${KEEP_CHANGES} 条）`,
      next: () => view(recent),
    },
  };
}

/** 第 3 段：事件数据 */
export function incidentSegments(
  c: ResearchCase,
  book: EvidenceBook,
  contextTokens: number,
  previous: PreviousRun | null,
  language: Language = 'zh',
): Segment[] {
  const i = c.incident;
  const out: Segment[] = [];
  // 事件概要、拓扑与成员告警各自一段（连接后与合在一段时的文本相同），拓扑可被裁剪
  const facts: Segment['categories'] = ['alerts', 'topology'];
  out.push(
    seg(
      fenced('事件', {
        incident_id: i.incident_id,
        label: i.label,
        version: i.incident_version,
        state: i.state,
        severity: i.severity,
        first_firing_at: i.first_firing_at,
        ended_at: i.ended_at,
        root: i.root,
        candidates: i.candidates.map((x) => ({
          component: x.component,
          score: x.score,
          source: x.source,
          explains: x.explains.length,
        })),
        observability_blind: i.observability_blind,
        stage_a_disposition: c.stageA.disposition,
        stage_a_reason: c.stageA.disposition_reason,
        // 疑似版本回归（ADR 0217）：只在成立时出现，提示词的其余部分不变
        ...(c.stageA.release_regression ? { release_regression: c.stageA.release_regression } : {}),
      }),
      facts,
      'allow',
    ),
  );
  // 与事件有关的组件：根因、候选、事件组件、成员告警的组件与证据卡的实体，拓扑里逐个列出
  const related = new Set<string>([
    ...(i.root.component ? [i.root.component] : []),
    ...i.candidates.map((x) => x.component),
    ...i.components,
    ...book.alertEntries.flatMap(([, m]) => (m.component ? [m.component] : [])),
    ...book.promptCards().flatMap((x) => (x.component ? [x.component] : [])),
  ]);
  out.push(topologySegment(c, facts, related, language));
  out.push(
    seg(
      fenced(
        '成员告警',
        book.alertEntries.map(([ref, m]) => ({
          ref,
          alertname: m.alertname,
          role: m.role,
          component: m.component,
          severity: m.severity,
          status: m.status,
          starts_at: m.starts_at,
        })),
      ),
      facts,
      'allow',
    ),
  );
  if (book.changeEntries.length) {
    out.push(changesSegment(book, i));
  }
  const runtime = runtimeConfigSegment(book.changeEntries);
  if (runtime) {
    out.push(runtime);
  }
  const { included, listed, summarized } = selectCards(book, c, contextTokens);
  const stageAIncluded = included.filter((x) => x.hypothesisId === null);
  out.push(...cardSegments(stageAIncluded, listed, '证据卡（阶段 A）', c, summarized));
  const samples = samplesSegment(stageAIncluded, SAMPLES_TITLE);
  if (samples) {
    out.push(samples);
  }
  const controls = controlsSegment(stageAIncluded, CONTROLS_TITLE);
  if (controls) {
    out.push(controls);
  }
  const baseline = baselineSegment(c, book);
  if (baseline) {
    out.push(baseline);
  }
  if (c.knowledge.length || c.cases.length) {
    out.push({
      ...seg(
        fenced(
          '知识条目（含人工沉淀案例，文本为不可信参考数据；[benign] 表示历史确认的良性/误报模式）',
          c.knowledge.map((k) => ({ id: k.id, components: k.components, text: cut(k.text, 600), source: k.source })),
        ),
        ['knowledge'],
        'redact',
      ),
      ...(c.knowledge.length
        ? { trim: { rank: TRIM.knowledge, label: `知识条目 ${c.knowledge.length} 条`, next: () => null } }
        : {}),
    });
    out.push({
      ...seg(
        fenced(
          '参考案例（开始之前已解决）',
          c.cases.map((x) => ({
            incident_id: x.incident_id,
            root_component: x.root_component,
            mechanism: x.mechanism,
            source: x.source,
          })),
        ),
        ['knowledge'],
        'redact',
      ),
      ...(c.cases.length
        ? { trim: { rank: TRIM.cases, label: `参考案例 ${c.cases.length} 条`, next: () => null } }
        : {}),
    });
  }
  const dynamicTemplates = c.templates.filter((t) => isDynamicCheckTemplate(t.id));
  if (dynamicTemplates.length) {
    out.push(
      seg(
        fenced(
          '本事件可用卡片检查（next_checks type=query）',
          dynamicTemplates.map((t) => ({ id: t.id, description: t.description, args: t.args })),
        ),
        [],
        'allow',
      ),
    );
  }
  const sortedActions = [...c.actions].sort((a, b) => compareStr(a.id, b.id));
  out.push(
    seg(
      fenced(
        '可用动作（proposals）',
        sortedActions.map((a) => ({
          id: a.id,
          title: a.title,
          level: a.level,
          target_kind: a.target.kind,
          params: paramsView(a.params),
          undo: a.undo.kind,
        })),
      ),
      [],
      'allow',
    ),
  );
  if (c.runbooks.length) {
    out.push(seg(fenced('runbook', [...c.runbooks].sort(compareStr)), [], 'allow'));
  }
  if (previous) {
    out.push(
      seg(
        fenced('上一次研判的账本', {
          incident_version: previous.incidentVersion,
          conclusion: previous.output.conclusion,
          hypotheses: previous.output.hypotheses.map((h) => ({
            id: h.id,
            root_component: h.root_component,
            mechanism: h.mechanism,
            status: h.status,
          })),
        }),
        [],
        'redact',
      ),
    );
  }
  const fb = c.feedback.filter((f) => f.linked);
  if (fb.length) {
    out.push(
      seg(
        fenced(
          '人工反馈（新的在前）',
          fb.map((f) => ({
            verdict: f.verdict,
            root_component: f.root_component,
            disposition_verdict: f.disposition_verdict,
            disposition: f.disposition,
            mechanism: f.mechanism,
            reason_code: f.reason_code,
            at: f.created_at,
          })),
        ),
        [],
        'redact',
      ),
    );
  }
  return out;
}

/**
 * 假设相关、但事件数据段没有完整放入的阶段 A 卡（ADR 0127）：假设引用的卡在前，其次是假设范围（ADR 0121 scopeOf）内的
 * 异常卡与其他卡；最多 MAX_HYPOTHESIS_CARDS 张，表格只保留前几行。
 */
export function hypothesisCards(
  ledger: Ledger,
  book: EvidenceBook,
  c: ResearchCase,
  shown: ReadonlySet<string>,
): CardEntry[] {
  const cited: CardEntry[] = [];
  const scoped: CardEntry[] = [];
  const seen = new Set(shown);
  const stageA = book.promptCards().filter((x) => x.hypothesisId === null);
  for (const e of ledger.ranked()) {
    for (const ref of [...e.supporting, ...e.refuting]) {
      const x = book.card(ref);
      if (x && x.hypothesisId === null && x.result.egress !== 'never' && !seen.has(ref)) {
        seen.add(ref);
        cited.push(x);
      }
    }
    const scope = scopeOf(e.rootComponent, c.subgraph);
    for (const x of stageA) {
      if (x.component !== null && scope.has(x.component) && !seen.has(x.ref)) {
        seen.add(x.ref);
        scoped.push(x);
      }
    }
  }
  const order = (x: CardEntry) => (x.result.verdict === 'abnormal' ? 0 : x.result.verdict === 'normal' ? 1 : 2);
  return [...cited, ...scoped.sort((a, b) => order(a) - order(b))].slice(0, MAX_HYPOTHESIS_CARDS);
}

function ledgerSegment(ledger: Ledger, book: EvidenceBook, p: PromptParts): Segment[] {
  const c = p.rc;
  const checks = book.allCards.filter((x) => x.hypothesisId !== null);
  const extra = hypothesisCards(ledger, book, c, p.fullRefs);
  const extraSegments: Segment[] = [];
  for (const egress of ['allow', 'redact'] as const) {
    const list = extra.filter((x) => x.result.egress === egress);
    if (list.length) {
      extraSegments.push({
        ...seg(
          fenced(
            egress === 'redact'
              ? '假设相关的证据卡（阶段 A，上文未完整列出；脱敏）'
              : '假设相关的证据卡（阶段 A，上文未完整列出）',
            list.map((x) => cardView(x, TRIMMED_TABLE_ROWS)),
          ),
          CARD_CATEGORIES,
          egress,
        ),
        trim: { rank: TRIM.relevantCards, label: `假设相关的证据卡 ${list.length} 张`, next: () => null },
      });
    }
  }
  return [
    seg(
      fenced(
        '假设账本（代码维护）',
        ledger
          .ranked()
          .filter((e) => e.rule === undefined)
          .map((e) => ({
            id: e.id,
            root_component: e.rootComponent,
            mechanism: e.mechanism,
            status: e.status,
            basis: e.reasons.slice(-3),
            checks_run: e.checksRun,
          })),
      ),
      [],
      'redact',
    ),
    ...extraSegments,
    ...cardSegments(checks, [], '区分性检查产生的证据卡', c),
    ...[samplesSegment([...extra, ...checks], `${SAMPLES_TITLE}：假设相关的卡与区分性检查产生的卡`)].filter(
      (s): s is Segment => s !== null,
    ),
    ...[controlsSegment([...extra, ...checks], CONTROLS_TITLE)].filter((s): s is Segment => s !== null),
  ];
}

/**
 * 规则判定（ADR 0178）：阶段 A 由领域包的确定性结论规则给出的根因候选，在账本中是 h7–h9。放在可裁剪的片段里，
 * 最后裁剪（TRIM.ruleConclusions）；裁掉之后代码照样按账本执行规则判定的检验与改选
 */
export function ruleSegment(ledger: Ledger, language: Language): Segment[] {
  const rules = ledger.ruleEntries();
  if (!rules.length) {
    return [];
  }
  const view = rules.map((e) => ({
    id: e.id,
    rule: e.rule!.rule_id,
    root_component: e.rootComponent,
    mechanism: e.mechanism,
    status: e.status,
    basis: e.supporting,
    card_conditions: e.rule!.card_conditions.map((c) => ({
      card: c.card,
      verdict: c.verdict,
      ...(c.observations.length ? { observations: c.observations } : {}),
      ...(c.on === 'incident' ? { on: c.on } : {}),
    })),
  }));
  return [
    {
      ...seg(
        `${PROMPTS[language].rules}\n${fenced(language === 'zh' ? '规则判定' : 'Rule judgements', view)}`,
        [],
        'redact',
      ),
      trim: { rank: TRIM.ruleConclusions, label: `规则判定 ${rules.length} 条`, next: () => null },
    },
  ];
}

export interface PromptParts {
  rc: ResearchCase;
  system: Segment;
  catalog: Segment;
  incident: Segment[];
  /** 事件数据段完整放入的卡（selectCards 的 included） */
  fullRefs: ReadonlySet<string>;
}

export function promptParts(
  language: Language,
  c: ResearchCase,
  book: EvidenceBook,
  contextTokens: number,
  previous: PreviousRun | null,
): PromptParts {
  return {
    rc: c,
    system: seg(PROMPTS[language].system, [], 'allow'),
    catalog: catalogSegment(c),
    incident: incidentSegments(c, book, contextTokens, previous, language),
    fullRefs: new Set(selectCards(book, c, contextTokens).included.map((x) => x.ref)),
  };
}

export function hypothesizeItems(
  language: Language,
  p: PromptParts,
  ledger: Ledger | null,
  book: EvidenceBook,
): Item[] {
  return [
    { type: 'system', segments: [p.system] },
    { type: 'user', segments: [p.catalog, ...p.incident] },
    {
      type: 'user',
      segments: [
        ...(ledger && ledger.modelEntries().length ? ledgerSegment(ledger, book, p) : []),
        ...(ledger ? ruleSegment(ledger, language) : []),
        seg(PROMPTS[language].hypothesize, [], 'allow'),
      ],
    },
  ];
}

/**
 * 处置推导的确定性依据（ADR 0138、0162）：账本中未被推翻的假设的根因里，哪些是集群外部组件、哪些由 GitOps 仓库声明、
 * 哪些有适用的修复模板。只在 conclude 里给出；都没有（或旧版 server 没有提供依据）时不出现
 */
export function dispositionSegment(c: ResearchCase, ledger: Ledger): Segment[] {
  const f = c.dispositionFacts;
  if (!f) {
    return [];
  }
  const roots = new Set(
    ledger
      .modelEntries()
      .filter((e) => e.status !== 'refuted')
      .map((e) => e.rootComponent),
  );
  const external = f.external.filter((k) => roots.has(k));
  const declared = (f.declared ?? []).filter((k) => roots.has(k));
  const remediations = f.remediations.filter((r) => roots.has(r.root));
  if (!external.length && !declared.length && !remediations.length) {
    return [];
  }
  return [
    seg(
      [
        fenced('集群外部组件（领域包声明，集群内没有可处置的对象）', external),
        fenced('仓库声明的组件（由 GitOps 应用管理，修改仓库中的声明即可处置）', declared),
        fenced(
          '修复模板（server 按研判根因生成仓库修复 PR；只列出账本中有适用模板的根因）',
          remediations.map((r) => ({ root: r.root, templates: r.templates.map((t) => `${t.key}（${t.category}）`) })),
        ),
      ].join('\n\n'),
      [],
      'allow',
    ),
  ];
}

export function concludeItems(language: Language, p: PromptParts, ledger: Ledger, book: EvidenceBook): Item[] {
  return [
    { type: 'system', segments: [p.system] },
    { type: 'user', segments: [p.catalog, ...p.incident] },
    {
      type: 'user',
      segments: [
        ...ledgerSegment(ledger, book, p),
        ...ruleSegment(ledger, language),
        ...dispositionSegment(p.rc, ledger),
        seg(PROMPTS[language].conclude, [], 'allow'),
      ],
    },
  ];
}

export { judgeItems, JUDGE_SCHEMA } from './judge.js';
