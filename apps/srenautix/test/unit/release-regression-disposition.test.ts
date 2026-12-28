import type { EvidenceResult, Incident, ReleaseRegression } from '@srenautix/contract';
import { describe, expect, it } from 'vitest';
import { composeMessage } from '../../src/notify/compose.js';
import { deriveDisposition, type DispositionInput } from '../../src/research/disposition.js';
import { incidentBook } from '../../src/research/incident.js';
import { disposition } from '../../src/stage-a/report.js';
import { releaseRolloutInput } from '../support/report-fixture.js';
import { incident, researchCase, stageA, stageACards } from '../support/scenario.js';

// 疑似版本回归（ADR 0217）：同一系列在不同版本上反复发生时，阶段 A 与研判的处置为 escalate，结论块写复发行。
// 参考部署 2026-12-25 的 gateway 内存泄漏（CCH-HQ/cchp-k8s-ops#1010 的事件）：同一告警在 canary-88c54c94dc59 上发生
// 两次、在 canary-b60486ff77b7 上又发生一次，研判当时给出 act

const REGRESSION: ReleaseRegression = {
  first_release: 'canary-88c54c94dc59',
  releases: ['canary-88c54c94dc59', 'canary-b60486ff77b7'],
  occurrences: 3,
  first_at: '2026-12-25T08:58:00Z',
  last_at: '2026-12-25T09:36:00Z',
};

const warning = (): Incident => ({ ...incident(), severity: 'warning' });

describe('阶段 A：疑似版本回归', () => {
  const base = { incident: warning(), alerts: [], cards: stageACards(), ruleActions: 0, excludedBy: null };

  it('成立时为 escalate，原因 release_regression；不成立时照旧', () => {
    expect(disposition({ ...base, releaseRegression: REGRESSION })).toEqual({
      disposition: 'escalate',
      reason: 'release_regression',
    });
    expect(disposition({ ...base, releaseRegression: null })).toEqual({
      disposition: 'undetermined',
      reason: 'default',
    });
    expect(disposition(base).reason).toBe('default');
  });

  it('ignore 的判断优先；疑似版本回归先于动作明确的规则提议', () => {
    expect(disposition({ ...base, excludedBy: 'x', releaseRegression: REGRESSION })).toEqual({
      disposition: 'ignore',
      reason: 'pack_exclude',
    });
    expect(disposition({ ...base, ruleActions: 1, releaseRegression: REGRESSION })).toEqual({
      disposition: 'escalate',
      reason: 'release_regression',
    });
    expect(disposition({ ...base, ruleActions: 1 }).disposition).toBe('act');
  });
});

function cardsOf(cards: EvidenceResult[]) {
  return incidentBook(researchCase({ stageA: stageA(cards) })).allCards;
}

function input(over: Partial<DispositionInput> = {}): DispositionInput {
  return {
    model: 'undetermined',
    incident: warning(),
    stageA: { ...stageA(), release_regression: REGRESSION },
    level: 'inconclusive',
    root: null,
    ruleSupport: 0,
    proposals: 0,
    cards: cardsOf(stageACards()),
    facts: null,
    ...over,
  };
}

describe('研判：疑似版本回归', () => {
  it('undetermined 改为 escalate，说明写出发生次数、版本数与首次出现的版本', () => {
    const r = deriveDisposition(input());
    expect(r.disposition).toBe('escalate');
    expect(r.notes.at(-1)).toBe(
      '阶段 A 判为疑似版本回归（3 次发生经过 2 个版本，首次出现在 canary-88c54c94dc59），处置由 undetermined 改为 escalate',
    );
    const without = deriveDisposition(input({ stageA: stageA() }));
    expect(without.disposition).toBe('undetermined');
  });

  it('证据全部正常的 ignore 改为 escalate，不生效的提议仍不生效', () => {
    const normal = stageACards().map((c) => ({
      ...c,
      verdict: c.verdict === 'abnormal' ? ('normal' as const) : c.verdict,
    }));
    const benign = input({ model: 'act', proposals: 2, cards: cardsOf(normal) });
    expect(deriveDisposition({ ...benign, stageA: stageA() })).toMatchObject({
      disposition: 'ignore',
      basis: 'evidence_normal',
    });
    expect(deriveDisposition(benign)).toMatchObject({ disposition: 'escalate', basis: null, dropProposals: true });
  });

  it('act 改为 escalate，提议保留', () => {
    const over = { model: 'act' as const, level: 'likely' as const, root: 'StatefulSet:shop/postgres', proposals: 1 };
    expect(deriveDisposition(input({ ...over, stageA: stageA() })).disposition).toBe('act');
    const r = deriveDisposition(input(over));
    expect(r.disposition).toBe('escalate');
    expect(r.dropProposals).toBeUndefined();
    expect(r.notes.at(-1)).toMatch(/处置由 act 改为 escalate$/);
  });

  it('集群外部组件与阶段 A 给出的 ignore 不变', () => {
    const PROVIDER = 'provider:openai';
    const external = deriveDisposition(
      input({ model: 'ignore', level: 'likely', root: PROVIDER, facts: { external: [PROVIDER], remediations: [] } }),
    );
    expect(external).toMatchObject({ disposition: 'ignore', basis: 'external' });
    const excluded = deriveDisposition(
      input({
        stageA: {
          ...stageA(),
          disposition: 'ignore',
          disposition_reason: 'pack_exclude',
          release_regression: REGRESSION,
        },
      }),
    );
    expect(excluded).toMatchObject({ disposition: 'ignore', basis: 'stage_a' });
  });
});

describe('结论块的复发行', () => {
  const briefLines = (language: 'zh' | 'en', regression: ReleaseRegression | null) => {
    const i = releaseRolloutInput();
    const stage = { ...i.stageA!, ...(regression ? { release_regression: regression } : {}) };
    const { message } = composeMessage({ ...i, language, stageA: stage, researchStageA: stage });
    return (message.brief ?? []).map((b) => b.text);
  };

  it('成立时紧跟根因行，写出发生次数、版本数与首次出现的版本', () => {
    const lines = briefLines('zh', REGRESSION);
    const k = lines.findIndex((l) => l.startsWith('复发：'));
    expect(lines[k]).toBe('复发：同一症状在 2 个版本上发生 3 次，首次出现在 canary-88c54c94dc59，疑似版本回归');
    expect(lines[0]).toMatch(/^根因：/);
    expect(k).toBe(1);
    expect(briefLines('en', REGRESSION)).toContain(
      'Recurrence: the same symptom occurred 3 times across 2 releases, first under canary-88c54c94dc59; suspected release regression',
    );
  });

  it('不成立时没有复发行', () => {
    expect(briefLines('zh', null).some((l) => l.startsWith('复发：'))).toBe(false);
  });
});
