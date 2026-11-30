import type { EvidenceDataSource } from '@srenautix/packs-sdk';
import type pg from 'pg';
import { GitHubApp } from '../github/app.js';
import { ClosureTracker } from '../github/closures.js';
import type { IssueService } from '../github/issues.js';
import { parseDuration } from '../kernel/files.js';
import { logger } from '../kernel/log.js';
import type { Loops } from '../kernel/loops.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import type { Queryable } from '../kernel/store/pool.js';
import type { Closure, FeedbackService } from '../proposals/feedback.js';
import type { ProposalService } from '../proposals/service.js';
import type { PackRuntime } from '../stage-a/packs.js';
import type { ComponentExpander } from '../topology/expand.js';
import type { TopologyStore } from '../topology/store.js';
import type { RemediationConfig } from './config.js';
import { RemediationChanges } from './dedupe.js';
import { GitOpsPulls } from './pulls.js';
import { RemediationService } from './service.js';

export interface RemediationLoopsDeps {
  pool: pg.Pool;
  config: RemediationConfig;
  github: GitHubApp | null;
  issues: IssueService | null;
  feedback: FeedbackService;
  proposals: ProposalService;
  packs: PackRuntime;
  topology: TopologyStore;
  expander: ComponentExpander;
  dataSource(at: number): Promise<EvidenceDataSource>;
  notifyPrefix: string;
  publicUrl: string;
  language: 'zh' | 'en';
  externalAlerts: { components: string[]; alertLabels: Record<string, string[]> };
  metrics: ServerMetrics;
  loops: Loops;
}

/** 启动 gitops_pr 关联、关闭跟踪与自愈补丁生成循环。 */
export function wireRemediationLoops(d: RemediationLoopsDeps): void {
  const closures = (cl: Queryable, x: Closure) => d.feedback.recordClosure(cl, x);
  const rejectedCooldownMs = parseDuration('remediation.rejected_cooldown', d.config.rejected_cooldown);

  if (d.github) {
    const pulls = new GitOpsPulls(d.pool, d.github, d.issues, d.metrics);
    d.loops.every(30_000, () => pulls.runOnce(), 'gitops_pr 的 PR 关联');
    // 关闭的跟踪（ADR 0174）：每 10 分钟刷新打开的自愈 PR 与事件 issue，关闭且没有合并、以 not planned 关闭时写隐式反馈与评测候选
    const tracker = new ClosureTracker(
      d.pool,
      d.github,
      new RemediationChanges(d.pool, d.github, rejectedCooldownMs, closures),
      closures,
    );
    d.loops.every(10 * 60_000, () => tracker.runOnce(), '关闭的跟踪');
  }

  const rm = d.config;
  if (!rm.enabled) {
    return;
  }
  if (!d.github) {
    logger.warn('remediation.enabled 需要 github_app 读取仓库，自愈 PR 不会生成');
    return;
  }

  const github = d.github;
  const issues = d.issues;
  const remediation = new RemediationService(
    d.pool,
    {
      repositories: rm.repositories,
      categories: rm.categories,
      conclusions: rm.conclusions,
      titlePrefix: (rm.title_prefix ?? d.notifyPrefix).trim(),
      language: d.language,
      consoleUrl: d.publicUrl,
      maxPerRun: 2,
      lookbackMs: 6 * 3600_000,
      externalAlerts: d.externalAlerts,
      rejectedCooldownMs,
    },
    {
      packs: () => d.packs.set,
      componentTypes: () => d.packs.componentTypes(),
      componentType: (clusterId, key) => d.topology.componentType(clusterId, key),
      concrete: (clusterId, key, at, hints) => d.expander.concrete(clusterId, key, at, hints),
      owner: (clusterId, key, at) => d.topology.ownerOf(clusterId, key, at),
      managers: (clusterId, key, at) => d.topology.targets(clusterId, key, 'managed_by', at),
      dataSource: (at) => d.dataSource(at),
      github,
      proposals: d.proposals,
      issueRef: issues
        ? async (incidentId, fromRepo) => {
            const i = await issues.ensure(incidentId, 'repo_change');
            return i ? GitHubApp.ref(fromRepo, i.repo, i.number) : null;
          }
        : null,
      linkPull: issues
        ? (incidentId, pull) =>
            issues.link(incidentId, {
              kind: 'pull',
              url: pull.url,
              title: pull.title,
              repo: pull.repo,
              number: pull.number,
              refsInBody: false,
            })
        : null,
      closures,
      metrics: d.metrics,
    },
  );
  d.loops.every(30_000, () => remediation.runOnce(), '自愈 PR');
}
