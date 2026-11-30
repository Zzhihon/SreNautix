import type pg from 'pg';
import { parseDuration, readSecretFile } from '../kernel/files.js';
import type { Loops } from '../kernel/loops.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import type { ProposalService } from '../proposals/service.js';
import type { TopologyStore } from '../topology/store.js';
import { GitHubApp, RepoRoles } from './app.js';
import type { GitHubAppConfig, IssuesConfig } from './config.js';
import { CoverageIssues } from './coverage-issues.js';
import { IssueService, type IssueReport } from './issues.js';

export interface GitHubServicesDeps {
  pool: pg.Pool;
  githubApp?: GitHubAppConfig;
  issues?: IssuesConfig;
  opsRepositories: string[];
  businessRepository: string | null;
  notifyPrefix: string;
  publicUrl: string;
  language: 'zh' | 'en';
  metrics: ServerMetrics;
  topology: TopologyStore;
  issueReport: IssueReport;
  issueExternal: ConstructorParameters<typeof IssueService>[6];
}

/** 组装 GitHub App 安装令牌客户端与事件 Issue 服务。 */
export function buildGitHubServices(d: GitHubServicesDeps): {
  github: GitHubApp | null;
  issues: IssueService | null;
} {
  const gh = d.githubApp;
  const roles = d.businessRepository
    ? new RepoRoles([...d.opsRepositories.map((r) => [r, 'ops'] as const), [d.businessRepository, 'business'] as const])
    : null;
  const github = gh
    ? new GitHubApp(
        {
          apiBase: gh.api_base,
          appId: gh.app_id,
          installationId: gh.installation_id,
          privateKey: readSecretFile('github_app.private_key_file', gh.private_key_file),
        },
        Date.now,
        roles,
      )
    : null;

  const issues =
    github && d.issues?.enabled
      ? new IssueService(
          d.pool,
          github,
          {
            repo: d.issues.repo,
            labels: d.issues.labels,
            titlePrefix: (d.issues.title_prefix ?? d.notifyPrefix).trim(),
            maxPerHour: d.issues.max_per_hour,
            lookbackMs: parseDuration('issues.lookback', d.issues.lookback),
            consoleUrl: d.publicUrl,
            language: d.language,
          },
          d.metrics,
          d.issueReport,
          (clusterId, key, at) => d.topology.ownerOf(clusterId, key, at),
          d.issueExternal,
        )
      : null;

  return { github, issues };
}

export interface IssueLoopsDeps {
  pool: pg.Pool;
  github: GitHubApp;
  issues: IssueService;
  config: IssuesConfig;
  notifyPrefix: string;
  publicUrl: string;
  language: 'zh' | 'en';
  proposals: ProposalService;
  metrics: ServerMetrics;
  loops: Loops;
}

/** 注册 gitops_pr 提议的 Issue 关联钩子，并启动事件 Issue 与拓扑/领域包覆盖缺口 Issue 循环。 */
export function wireIssueLoops(d: IssueLoopsDeps): void {
  d.proposals.setIssueHook({
    refFor: async (incidentId, fromRepo) => {
      const i = await d.issues.ensure(incidentId, 'repo_change');
      return i ? GitHubApp.ref(fromRepo, i.repo, i.number) : null;
    },
    linked: (p, refsInBody) =>
      d.issues.link(p.incident_id, {
        kind: 'proposal',
        url: `${d.publicUrl.replace(/\/+$/, '')}/actions/${p.proposal_id}`,
        title: `${p.action}: ${String((p.params as { title?: unknown }).title ?? p.target.display)}`,
        repo: null,
        number: null,
        refsInBody,
      }),
  });

  const intervalMs = parseDuration('issues.interval', d.config.interval);
  d.loops.every(intervalMs, () => d.issues.runOnce(), '事件 issue');

  // 拓扑与领域包覆盖的缺口（ADR 0171）：每个 (集群, 告警名) 一个 issue，标签另加 coverage，每小时上限与事件 issue 共用
  const coverage = new CoverageIssues(
    d.pool,
    d.github,
    {
      repo: d.config.repo,
      labels: d.config.labels,
      titlePrefix: (d.config.title_prefix ?? d.notifyPrefix).trim(),
      maxPerHour: d.config.max_per_hour,
      lookbackMs: parseDuration('issues.lookback', d.config.lookback),
      consoleUrl: d.publicUrl,
      language: d.language,
    },
    d.metrics,
  );
  d.loops.every(intervalMs, () => coverage.runOnce(), '覆盖缺口 issue');
}

/** 事件 issue 的投递问题（状态条显示为 ChannelDeliveryFailed，channel 为 github-issues）：最近 1 小时重试 3 次以上或放弃的 issue 与评论 */
export async function issueFailures(pool: pg.Pool): Promise<Array<{ channel: string; error: string }>> {
  const r = await pool.query<{ last_error: string }>(
    `SELECT last_error FROM (
       SELECT last_error, updated_at AS at FROM server.github_issues
        WHERE last_error IS NOT NULL AND (state = 'failed' OR (state = 'pending' AND attempts >= 3))
       UNION ALL
       SELECT last_error, next_attempt_at AS at FROM server.github_issue_comments
        WHERE posted_at IS NULL AND attempts >= 3 AND last_error IS NOT NULL) x
      WHERE at > now() - interval '1 hour' ORDER BY at DESC LIMIT 1`,
  );
  return r.rows.map((x) => ({ channel: 'github-issues', error: x.last_error }));
}
