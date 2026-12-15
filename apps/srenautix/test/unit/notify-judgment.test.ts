import { describe, expect, it } from 'vitest';
import { composeMessage, type ComposeInput } from '../../src/notify/compose.js';
import { releaseRolloutInput } from '../support/report-fixture.js';

// 结论块的判断行与影响行（ADR 0210）：结论行之后写出判断本身；影响行写每张卡为什么异常，而不是主值与阈值

const briefLines = (input: ComposeInput) => (composeMessage(input).message.brief ?? []).map((b) => b.text);

const failed = (): ComposeInput => ({
  ...releaseRolloutInput(),
  research: {
    run_id: '0b9a4e1c-0000-4000-8000-000000000001',
    state: 'failed',
    disposition: null,
    conclusion_level: null,
    root_component: null,
    output: null,
    error: { kind: 'model_unavailable', message: 'x' },
  },
});

describe('结论块的判断行', () => {
  it('模型研判完成时第二行是模型的结论摘要，标注【模型】；完整报告里不再重复摘要', () => {
    const input = releaseRolloutInput();
    const summary = input.research!.output!.summary;
    expect(summary).toBeTruthy();
    const { message } = composeMessage(input);
    const judgment = message.brief![1]!;
    expect(judgment.text).toBe(`判断：【模型】${summary}`);
    expect(judgment.model_generated).toBe(true);
    expect(JSON.stringify(message.sections)).not.toContain('摘要：');
  });

  it('模型研判失败时第二行是阶段 A 的异常卡：根因上的卡在前，写命中条件的说明，不重复影响行已列出的检查', () => {
    const lines = briefLines(failed());
    expect(lines[0]).toContain('结论：模型研判失败 · 模型不可用');
    const judgment = lines[1]!;
    // 这个事件的根因是 argocd 的 Application acme-prod，它的卡排在最前
    expect(judgment).toMatch(/^判断：阶段 A 异常：acme-prod 健康与同步状态：1 个应用不健康；/);
    const impact = lines.find((l) => l.startsWith('影响：'))!;
    expect(impact).toContain('内存占 limit 与 OOM');
    // 影响行写了 gateway-4 的内存卡，判断行不再写 gateway 的同一检查
    expect(judgment).not.toContain('内存占 limit 与 OOM');
  });

  it('英文消息的判断行与阶段 A 前缀', () => {
    const lines = briefLines({ ...failed(), language: 'en' });
    expect(lines[1]).toMatch(/^Judgement: stage A abnormal: /);
  });

  it('没有阶段 A 报告、也没有研判时不写判断行', () => {
    const lines = briefLines({ ...failed(), stageA: null, researchStageA: null, stageAMissing: null });
    expect(lines.some((l) => l.startsWith('判断：'))).toBe(false);
  });
});

describe('结论块的影响行', () => {
  it('写命中条件的说明，不写与命中条件无关的主值和阈值', () => {
    const impact = briefLines(releaseRolloutInput()).find((l) => l.startsWith('影响：'))!;
    // 5xx 分层卡的主值是边缘 5xx 的比例，说明写清哪一层超标
    expect(impact).toContain('worker 5xx 来自哪一层：边缘 5xx 峰值 4%，网关自身 5xx 未超标，重试耗尽 1%');
    expect(impact).not.toContain('（阈值');
  });
});

describe('合并后的事件标题', () => {
  it('成员都已离开时标题仍写合并前的症状，不只剩根因', () => {
    const input = releaseRolloutInput();
    const merged: ComposeInput = {
      ...input,
      incident: {
        ...input.incident,
        state: 'merged',
        members: input.incident.members.map((m) => ({ ...m, left_version: input.incident.incident_version })),
      },
    };
    const headline = composeMessage(merged)
      .message.headline!.map((r) => r.text)
      .join('');
    expect(headline).toMatch(/：\S/);
  });
});
