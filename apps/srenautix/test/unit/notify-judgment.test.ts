import { describe, expect, it } from 'vitest';
import type { EvidenceResult } from '@srenautix/contract';
import { composeMessage, type ComposeInput } from '../../src/notify/compose.js';
import { releaseRolloutInput } from '../support/report-fixture.js';

// 结论块按需写根因、现象、影响、下一步（ADR 0211）：没有有效内容的行不出现；处置建议写在状态行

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

/** 研判完成、档位为 level、结论摘要为 summary 的发布事故 */
const concluded = (level: 'evidence_consistent' | 'likely' | 'inconclusive' | 'undetermined', summary: string) => {
  const input = releaseRolloutInput();
  const output = input.research!.output!;
  return {
    ...input,
    research: {
      ...input.research!,
      conclusion_level: level,
      output: { ...output, summary, conclusion: { ...output.conclusion, level } },
    },
  } as ComposeInput;
};

const NODE = 'Node:storage-03';

/**
 * 参考部署 2026-12-16 的 storage-03 事件：根盘写满预测告警触发，阶段 A 里异常的只有告警条件卡，其余检查正常，
 * 研判档位待确认、处置忽略。节点上运行着数据库与缓存的 Pod 和底座组件
 */
function storageForecast(): ComposeInput {
  const base = releaseRolloutInput();
  const template = base.stageA!.cards[0]!;
  const card = (n: number, over: Partial<EvidenceResult>): EvidenceResult => ({
    ...template,
    ref: `card:${n}`,
    impact: false,
    conditions: [],
    anomaly_started_at: null,
    entity: { cluster_id: 'cchp', kind: 'Node', namespace: null, name: 'storage-03', uid: null },
    ...over,
  });
  const normal = (n: number, id: string, zh: string, value: string) =>
    card(n, {
      card_id: `builtin/node-disk/${id}`,
      title: { 'zh-CN': zh, en: zh },
      verdict: 'normal',
      value,
      reason: { kind: 'rule', text: '没有命中任何异常条件' },
    });
  const member = {
    ...base.incident.members[0]!,
    alertname: 'NodeRootFilesystemFillForecast',
    role: 'symptom' as const,
  };
  member.status = 'firing';
  member.left_version = null;
  member.component = NODE;
  const alert = {
    ...base.alerts[0]!,
    alert_id: member.alert_id,
    alertname: 'NodeRootFilesystemFillForecast',
    status: 'firing' as const,
    annotations: {
      summary: '节点 storage-03 根文件系统按 12h 趋势将在 3 天内低于 15%',
      description:
        '剩余空间低于 50%，且按近 12h 线性趋势 3 天内低于 15%。15% 是 SeaweedFS 的最小剩余空间与 kubelet 驱逐线之上的余量。',
    },
  };
  const pod = (namespace: string, name: string) => ({
    component: `Pod:${namespace}/${name}`,
    kind: 'Pod',
    namespace,
    name,
    role: 'neighbor' as const,
    alerts: [],
    hops: 1,
  });
  const pods = [
    pod('kube-system', 'cilium-x2v9k'),
    pod('cchp-data', 'dragonfly-1'),
    pod('cchp-data', 'cchp-postgres-2'),
    pod('cchp-tunnel', 'cloudflared-7d9f'),
    pod('cchp-prod', 'archive-exporter-0'),
  ];
  const services: Record<string, { title: string; tier: 'core' | 'supporting' | 'foundation' }> = {
    'cilium-x2v9k': { title: '集群组件', tier: 'foundation' },
    'dragonfly-1': { title: 'Dragonfly 缓存', tier: 'core' },
    'cchp-postgres-2': { title: 'PostgreSQL', tier: 'core' },
    'cloudflared-7d9f': { title: '网关', tier: 'core' },
    'archive-exporter-0': { title: '归档导出', tier: 'supporting' },
  };
  return {
    ...base,
    incident: {
      ...base.incident,
      severity: 'warning',
      state: 'firing',
      root: { ...base.incident.root, component: NODE, ambiguous: false },
      candidates: [],
      components: [NODE],
      changes: [],
      members: [member],
    },
    alerts: [alert],
    stageA: {
      ...base.stageA!,
      disposition: 'ignore',
      rule_conclusions: [],
      cards: [
        normal(1, 'root-usage', '根盘使用率', '69.1%'),
        normal(2, 'evictions', 'kubelet 磁盘驱逐', '0'),
        normal(3, 'image-gc', '镜像回收失败', '0'),
        card(4, {
          card_id: 'builtin/alert-condition/node-root-filesystem-fill-forecast',
          title: { 'zh-CN': '告警 NodeRootFilesystemFillForecast 状态', en: 'Alert state' },
          verdict: 'abnormal',
          value: '触发中',
          anomaly_started_at: '2026-10-20T15:50:00.000Z',
          reason: { kind: 'rule', text: '告警 NodeRootFilesystemFillForecast 在窗口内处于 firing 状态' },
        }),
      ],
    },
    researchStageA: null,
    research: null,
    researchRootMismatch: false,
    alertTitle: () => null,
    subgraph: {
      topology_version: 1,
      root: NODE,
      nodes: [
        { component: NODE, kind: 'Node', namespace: null, name: 'storage-03', role: 'root', alerts: [], hops: 0 },
        ...pods,
      ],
      edges: pods.map((p) => ({
        from: p.component,
        to: NODE,
        relation: 'runs_on',
        provenance: 'runtime' as const,
        confidence: 1,
        scope: 'instance' as const,
      })),
    } as ComposeInput['subgraph'],
    objectService: (o) => services[o.name] ?? null,
  };
}

describe('只有告警条件卡异常的预测告警（storage-03）', () => {
  it('标题写告警摘要；首屏是现象、影响与下一步，没有根因行；状态行写“建议暂不处理”', () => {
    const { message } = composeMessage(storageForecast());
    expect(message.headline!.map((r) => r.text).join('')).toBe(
      'Node:storage-03：节点 storage-03 根文件系统按 12h 趋势将在 3 天内低于 15%',
    );
    expect(message.advice).toBe('建议暂不处理');
    const lines = message.brief!.map((b) => b.text);
    expect(lines.map((l) => l.split('：')[0])).toEqual(['现象', '影响', '下一步']);
    // 告警条件卡不算现象：写告警描述的第一句，再说明其余检查都正常
    expect(lines[0]).toBe('现象：剩余空间低于 50%，且按近 12h 线性趋势 3 天内低于 15%；其余 3 项检查正常');
  });

  it('影响行写当前未影响业务，再按子图写节点上核心服务在前的业务对象，底座组件不列', () => {
    const impact = briefLines(storageForecast()).find((l) => l.startsWith('影响：'))!;
    expect(impact).toBe(
      '影响：当前未影响业务；若持续，波及 cchp-postgres-2（PostgreSQL）、cloudflared-7d9f（网关）、dragonfly-1（Dragonfly 缓存）',
    );
  });

  it('没有服务目录时只写当前未影响业务', () => {
    const impact = briefLines({ ...storageForecast(), objectService: undefined }).find((l) => l.startsWith('影响：'));
    expect(impact).toBe('影响：当前未影响业务');
  });

  it('领域包声明的条件卡（以 /condition 结尾）同样不算现象', () => {
    const input = storageForecast();
    input.stageA!.cards[3] = { ...input.stageA!.cards[3]!, card_id: 'kps-conditions/node/condition' };
    expect(briefLines(input)[0]).toMatch(/^现象：剩余空间低于 50%/);
  });

  it('处置无法判定时不给建议', () => {
    const input = storageForecast();
    expect(composeMessage({ ...input, stageA: { ...input.stageA!, disposition: 'undetermined' } }).message.advice).toBe(
      null,
    );
  });
});

describe('根因行', () => {
  it('档位为可能时写【模型·可能】与结论摘要的第一个分句，去掉证据与假设编号；完整摘要在关键问题段', () => {
    const summary =
      '根因指向 12:12 开始的 canary 发布（card:3、alert:1）：gateway 新副本停在初始化（h2） card:7；第一步读取 init 容器日志。';
    const { message } = composeMessage(concluded('likely', summary));
    const root = message.brief![0]!;
    expect(root.text).toBe('根因：【模型·可能】根因指向 12:12 开始的 canary 发布：gateway 新副本停在初始化');
    expect(root.model_generated).toBe(true);
    expect(JSON.stringify(message.sections)).toContain(`【模型】摘要：${summary}`);
  });

  it.each(['inconclusive', 'undetermined'] as const)('档位为 %s 时不写根因行', (level) => {
    const lines = briefLines(concluded(level, '根因无法判定：唯一异常证据只是告警条件本身（card:19）。'));
    expect(lines.some((l) => l.startsWith('根因：'))).toBe(false);
    expect(lines[0]).toMatch(/^现象：/);
  });

  it('模型研判失败时不写根因行，现象行写阶段 A 的异常卡：根因上的卡在前，不重复影响行已列出的检查', () => {
    const lines = briefLines(failed());
    expect(lines.some((l) => l.startsWith('根因：') || l.includes('模型研判失败'))).toBe(false);
    // 这个事件的根因是 argocd 的 Application acme-prod，它的卡排在最前
    expect(lines[0]).toMatch(/^现象：acme-prod 健康与同步状态：1 个应用不健康；/);
    const impact = lines.find((l) => l.startsWith('影响：'))!;
    expect(impact).toContain('内存占 limit 与 OOM');
    expect(lines[0]).not.toContain('内存占 limit 与 OOM');
  });

  it('英文消息的行标签', () => {
    const lines = briefLines({ ...failed(), language: 'en' });
    expect(lines[0]).toMatch(/^Symptom: /);
    expect(lines.some((l) => l.startsWith('Impact: '))).toBe(true);
  });

  it('没有阶段 A 报告时不判断影响，也不给建议', () => {
    const { message } = composeMessage({ ...failed(), stageA: null, researchStageA: null, stageAMissing: null });
    expect(message.brief!.some((b) => b.text.startsWith('影响：'))).toBe(false);
    expect(message.advice).toBe(null);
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
