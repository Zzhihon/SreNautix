import { describe, expect, it } from 'vitest';
import { opsRepositories, parseServerConfig } from '../../src/config/server.js';
import { GitHubError } from '../../src/github/app.js';
import {
  classifyCommit,
  effectiveAllowedBots,
  formatWatchdogNotice,
  isPathAllowed,
  MainWatchdogService,
  type GitHubCommitItem,
  type UnexpectedCommit,
  type WatchdogGitHubClient,
} from '../../src/github/watchdog.js';
import { gitWatchdogConfig, type GitWatchdogConfig } from '../../src/github/watchdog-config.js';
import { ServerMetrics } from '../../src/kernel/metrics.js';

const REPO = 'CCH-HQ/cchp-k8s-ops';
const SHA_1 = '1111111111111111111111111111111111111111';
const SHA_2 = '2222222222222222222222222222222222222222';
const SHA_3 = '3333333333333333333333333333333333333333';
const T0 = Date.parse('2026-12-25T05:00:00Z');

interface FakeRoutes {
  commits?: Record<string, GitHubCommitItem[] | Error>;
  commitFiles?: Record<string, Array<{ filename: string; previous_filename?: string }> | Error>;
  commitPulls?: Record<string, Array<{ number: number; merged_at: string | null }> | Error>;
  pulls?: Record<
    number,
    { number: number; merged_at: string | null; merged_by: { login: string; type?: string } | null } | Error
  >;
}

function makeFakeGitHub(routes: FakeRoutes): { client: WatchdogGitHubClient; calls: string[] } {
  const calls: string[] = [];
  const client: WatchdogGitHubClient = {
    async api<T>(method: string, path: string): Promise<T> {
      calls.push(`${method} ${path}`);
      const [pathname, query] = path.split('?');
      const params = new URLSearchParams(query ?? '');
      const listMatch = /^\/repos\/([^/]+\/[^/]+)\/commits$/.exec(pathname!);
      if (listMatch) {
        const repo = listMatch[1]!;
        const page = Number(params.get('page') ?? '1');
        if (page > 1) {
          return [] as T;
        }
        const entry = routes.commits?.[repo] ?? [];
        if (entry instanceof Error) {
          throw entry;
        }
        return entry as T;
      }
      const pullsMatch = /^\/repos\/[^/]+\/[^/]+\/commits\/([0-9a-f]+)\/pulls$/.exec(pathname!);
      if (pullsMatch) {
        const sha = pullsMatch[1]!;
        const entry = routes.commitPulls?.[sha] ?? [];
        if (entry instanceof Error) {
          throw entry;
        }
        return entry as T;
      }
      const detailMatch = /^\/repos\/[^/]+\/[^/]+\/commits\/([0-9a-f]+)$/.exec(pathname!);
      if (detailMatch) {
        const sha = detailMatch[1]!;
        const entry = routes.commitFiles?.[sha] ?? [];
        if (entry instanceof Error) {
          throw entry;
        }
        return { sha, files: entry } as T;
      }
      const prMatch = /^\/repos\/[^/]+\/[^/]+\/pulls\/(\d+)$/.exec(pathname!);
      if (prMatch) {
        const num = Number(prMatch[1]);
        const entry = routes.pulls?.[num];
        if (entry instanceof Error) {
          throw entry;
        }
        if (!entry) {
          throw new GitHubError(404, 'get_pr', 'Not Found');
        }
        return entry as T;
      }
      throw new Error(`未预期的 GitHub API 调用：${method} ${path}`);
    },
  };
  return { client, calls };
}

function minimalServerConfig(extra: Record<string, unknown> = {}) {
  return {
    cluster_id: 'cchp',
    profile: 'observe',
    public_url: 'https://srenautix.example.com',
    ingest: { sources: [{ id: 'am', kind: 'alertmanager', token_file: '/t' }] },
    datasources: { prometheus: { url: 'http://127.0.0.1:9' } },
    packs: { dirs: ['/packs'] },
    callers: { tokens_file: '/callers.yaml' },
    identity: { bindings_dir: '/bindings' },
    audit: { checkpoint_key_file: '/checkpoint.pem' },
    ...extra,
  };
}

describe('git_watchdog 配置解析与校验', () => {
  it('默认关闭，不破坏既有配置，interval 默认 60s', () => {
    const c = parseServerConfig(minimalServerConfig());
    expect(c.git_watchdog).toMatchObject({
      enabled: false,
      interval: '60s',
      lookback: '24h',
      repositories: [],
    });
    expect(opsRepositories(c)).toEqual([]);
  });

  it('支持字符串与对象（allowed_paths）两种 allowed_bots 写法，并把仓库加入 opsRepositories', () => {
    const c = parseServerConfig(
      minimalServerConfig({
        github_app: { app_id: '5379322', installation_id: '173251307', private_key_file: '/key.pem' },
        git_watchdog: {
          enabled: true,
          app_bot: 'srenautix[bot]',
          allowed_bots: ['dependabot[bot]'],
          repositories: [
            {
              repo: REPO,
              branch: 'main',
              allowed_bots: [{ login: 'cchp-release-writer[bot]', allowed_paths: ['apps/cchp/prod/release.json'] }],
            },
          ],
        },
      }),
    );
    expect(c.git_watchdog.allowed_bots).toEqual([{ login: 'dependabot[bot]', allowed_paths: [] }]);
    expect(c.git_watchdog.repositories[0]?.allowed_bots).toEqual([
      { login: 'cchp-release-writer[bot]', allowed_paths: ['apps/cchp/prod/release.json'] },
    ]);
    expect(opsRepositories(c)).toContain(REPO);
  });

  it('启用时缺少 github_app、缺少仓库、豁免自身 app_bot 或含非法路径时拒绝', () => {
    expect(() =>
      parseServerConfig(
        minimalServerConfig({
          git_watchdog: { enabled: true, repositories: [{ repo: REPO }] },
        }),
      ),
    ).toThrow(/github_app/);

    expect(() =>
      parseServerConfig(
        minimalServerConfig({
          github_app: { app_id: '1', installation_id: '2', private_key_file: '/key.pem' },
          git_watchdog: { enabled: true, repositories: [] },
        }),
      ),
    ).toThrow(/repositories/);

    expect(() =>
      parseServerConfig(
        minimalServerConfig({
          github_app: { app_id: '1', installation_id: '2', private_key_file: '/key.pem' },
          git_watchdog: {
            enabled: true,
            app_bot: 'srenautix[bot]',
            repositories: [{ repo: REPO, allowed_bots: ['srenautix[bot]'] }],
          },
        }),
      ),
    ).toThrow(/不能豁免自身的 app_bot/);

    expect(() =>
      gitWatchdogConfig.parse({
        enabled: true,
        repositories: [{ repo: REPO, allowed_bots: [{ login: 'bot[bot]', allowed_paths: ['../secret'] }] }],
      }),
    ).toThrow(/仓库相对路径/);
  });
});

describe('isPathAllowed 路径匹配', () => {
  it('区分精确文件路径与以 / 结尾的目录前缀', () => {
    expect(isPathAllowed('apps/cchp/prod/release.json', ['apps/cchp/prod/release.json'])).toBe(true);
    expect(isPathAllowed('apps/cchp/prod/release.json.bak', ['apps/cchp/prod/release.json'])).toBe(false);
    expect(isPathAllowed('apps/cchp/prod/a.yaml', ['apps/cchp/prod/'])).toBe(true);
    expect(isPathAllowed('apps/cchp/prod-other/a.yaml', ['apps/cchp/prod/'])).toBe(false);
  });
});

describe('classifyCommit 提交分类', () => {
  it('正常人工 PR 合并（含 web-flow committer）通过', async () => {
    const { client } = makeFakeGitHub({
      commitPulls: { [SHA_1]: [{ number: 42, merged_at: '2026-12-25T04:55:00Z' }] },
      pulls: { 42: { number: 42, merged_at: '2026-12-25T04:55:00Z', merged_by: { login: 'Zzhihon', type: 'User' } } },
    });
    const commit: GitHubCommitItem = {
      sha: SHA_1,
      author: { login: 'Zzhihon', type: 'User' },
      committer: { login: 'web-flow', type: 'User' },
    };
    const resDefault = await classifyCommit(client, REPO, 'main', commit, {
      appBot: 'srenautix[bot]',
      allowedBots: new Map(),
      requirePr: false,
    });
    expect(resDefault).toBeNull();
    const resRequirePr = await classifyCommit(client, REPO, 'main', commit, {
      appBot: 'srenautix[bot]',
      allowedBots: new Map(),
      requirePr: true,
    });
    expect(resRequirePr).toBeNull();
  });

  it('require_pr=true 时人工直接推送（无已合并 PR）被检出', async () => {
    const { client } = makeFakeGitHub({
      commitPulls: { [SHA_1]: [] },
    });
    const commit: GitHubCommitItem = {
      sha: SHA_1,
      author: { login: 'alice', type: 'User' },
      committer: { login: 'alice', type: 'User' },
    };
    const res = await classifyCommit(client, REPO, 'main', commit, {
      allowedBots: new Map(),
      requirePr: true,
    });
    expect(res).toMatchObject({
      sha: SHA_1,
      actor: 'human',
      login: 'alice',
      reason: 'human_direct_push',
    });
  });

  it('机器人（含 srenautix[bot]）开的 PR 由人工合并时通过', async () => {
    const { client } = makeFakeGitHub({
      commitPulls: { [SHA_1]: [{ number: 101, merged_at: '2026-12-25T04:56:00Z' }] },
      pulls: { 101: { number: 101, merged_at: '2026-12-25T04:56:00Z', merged_by: { login: 'Zzhihon', type: 'User' } } },
    });
    const commit: GitHubCommitItem = {
      sha: SHA_1,
      author: { login: 'srenautix[bot]', type: 'Bot' },
      committer: { login: 'web-flow', type: 'User' },
    };
    const res = await classifyCommit(client, REPO, 'main', commit, {
      appBot: 'srenautix[bot]',
      allowedBots: new Map(),
      requirePr: true,
    });
    expect(res).toBeNull();
  });

  it('放行机器人仅改动 allowed_paths 内的文件时通过（无需查询 pulls）', async () => {
    const { client, calls } = makeFakeGitHub({
      commitFiles: { [SHA_1]: [{ filename: 'apps/cchp/prod/release.json' }] },
    });
    const allowedBots = effectiveAllowedBots(
      [],
      [{ login: 'cchp-release-writer[bot]', allowed_paths: ['apps/cchp/prod/release.json'] }],
      'srenautix[bot]',
    );
    const commit: GitHubCommitItem = {
      sha: SHA_1,
      author: { login: 'cchp-release-writer[bot]', type: 'Bot' },
      committer: { login: 'cchp-release-writer[bot]', type: 'Bot' },
    };
    const res = await classifyCommit(client, REPO, 'main', commit, {
      appBot: 'srenautix[bot]',
      allowedBots,
      requirePr: true,
    });
    expect(res).toBeNull();
    expect(calls.some((c) => c.includes('/pulls'))).toBe(false);
  });

  it('放行机器人改动 allowed_paths 之外的文件（或重命名越界）时判为异常', async () => {
    const { client } = makeFakeGitHub({
      commitFiles: {
        [SHA_1]: [{ filename: 'apps/cchp/prod/release.json' }, { filename: 'platform/argocd/values.yaml' }],
        [SHA_2]: [{ filename: 'apps/cchp/prod/release.json', previous_filename: 'platform/argocd/secret.yaml' }],
      },
      commitPulls: { [SHA_1]: [], [SHA_2]: [] },
    });
    const allowedBots = effectiveAllowedBots(
      [],
      [{ login: 'cchp-release-writer[bot]', allowed_paths: ['apps/cchp/prod/release.json'] }],
      'srenautix[bot]',
    );
    const c1 = await classifyCommit(
      client,
      REPO,
      'main',
      {
        sha: SHA_1,
        html_url: `https://github.com/${REPO}/commit/${SHA_1}`,
        author: { login: 'cchp-release-writer[bot]', type: 'Bot' },
        committer: { login: 'cchp-release-writer[bot]', type: 'Bot' },
      },
      { appBot: 'srenautix[bot]', allowedBots, requirePr: false },
    );
    expect(c1).toMatchObject({
      sha: SHA_1,
      actor: 'other_bot',
      login: 'cchp-release-writer[bot]',
      reason: 'bot_disallowed_path',
      disallowedFiles: ['platform/argocd/values.yaml'],
    });
    expect(formatWatchdogNotice(c1!, 'zh')).toContain('platform/argocd/values.yaml');

    const c2 = await classifyCommit(
      client,
      REPO,
      'main',
      {
        sha: SHA_2,
        author: { login: 'cchp-release-writer[bot]', type: 'Bot' },
        committer: { login: 'cchp-release-writer[bot]', type: 'Bot' },
      },
      { appBot: 'srenautix[bot]', allowedBots, requirePr: false },
    );
    expect(c2).toMatchObject({
      sha: SHA_2,
      reason: 'bot_disallowed_path',
      disallowedFiles: ['platform/argocd/secret.yaml'],
    });
  });

  it('未放行机器人直推与自身 app_bot 直推均判为异常并区分 actor', async () => {
    const { client } = makeFakeGitHub({
      commitPulls: { [SHA_1]: [], [SHA_2]: [] },
    });
    const unknownBot = await classifyCommit(
      client,
      REPO,
      'main',
      {
        sha: SHA_1,
        author: { login: 'rogue-ci[bot]', type: 'Bot' },
        committer: { login: 'rogue-ci[bot]', type: 'Bot' },
      },
      { appBot: 'srenautix[bot]', allowedBots: new Map(), requirePr: false },
    );
    expect(unknownBot).toMatchObject({
      actor: 'other_bot',
      login: 'rogue-ci[bot]',
      reason: 'bot_direct_push',
    });

    const selfBot = await classifyCommit(
      client,
      REPO,
      'main',
      {
        sha: SHA_2,
        author: { login: 'srenautix[bot]', type: 'Bot' },
        committer: { login: 'srenautix[bot]', type: 'Bot' },
      },
      { appBot: 'srenautix[bot]', allowedBots: new Map(), requirePr: false },
    );
    expect(selfBot).toMatchObject({
      actor: 'srenautix',
      login: 'srenautix[bot]',
      reason: 'bot_direct_push',
    });
  });
});

describe('MainWatchdogService 指标、容错与独立循环', () => {
  const baseCfg = (over: Partial<GitWatchdogConfig> = {}): GitWatchdogConfig =>
    gitWatchdogConfig.parse({
      enabled: true,
      interval: '60s',
      lookback: '24h',
      app_bot: 'srenautix[bot]',
      repositories: [
        {
          repo: REPO,
          branch: 'main',
          allowed_bots: [{ login: 'cchp-release-writer[bot]', allowed_paths: ['apps/cchp/prod/release.json'] }],
        },
      ],
      ...over,
    });

  it('检出越界提交与未放行机器人提交时递增指标、触发一次通知，不重复计数，过期后归零', async () => {
    let now = T0;
    const routes: FakeRoutes = {
      commits: {
        [REPO]: [
          {
            sha: SHA_1,
            author: { login: 'cchp-release-writer[bot]', type: 'Bot' },
            committer: { login: 'cchp-release-writer[bot]', type: 'Bot' },
          },
          {
            sha: SHA_2,
            author: { login: 'cchp-release-writer[bot]', type: 'Bot' },
            committer: { login: 'cchp-release-writer[bot]', type: 'Bot' },
          },
          {
            sha: SHA_3,
            author: { login: 'unknown-bot[bot]', type: 'Bot' },
            committer: { login: 'unknown-bot[bot]', type: 'Bot' },
          },
        ],
      },
      commitFiles: {
        [SHA_1]: [{ filename: 'apps/cchp/prod/release.json' }],
        [SHA_2]: [{ filename: 'apps/cchp/prod/release.json' }, { filename: 'platform/argocd/app.yaml' }],
      },
      commitPulls: { [SHA_2]: [], [SHA_3]: [] },
    };
    const { client } = makeFakeGitHub(routes);
    const metrics = new ServerMetrics('server', false);
    const notified: UnexpectedCommit[] = [];
    const svc = new MainWatchdogService({
      github: client,
      config: baseCfg(),
      metrics,
      onUnexpected: (u) => {
        notified.push(u);
      },
      now: () => now,
    });

    const first = await svc.runOnce();
    expect(first).toHaveLength(2);
    expect(notified.map((x) => x.sha).sort()).toEqual([SHA_2, SHA_3]);

    // 再次巡检：已判定过的 SHA 不重复计数也不重复发通知
    now += 60_000;
    const second = await svc.runOnce();
    expect(second).toHaveLength(0);
    expect(notified).toHaveLength(2);

    const text = await metrics.registry.metrics();
    expect(text).toContain(
      `srenautix_server_git_main_watchdog_unexpected_commits_total{repo="${REPO}",branch="main",actor="other_bot",reason="bot_disallowed_path"} 1`,
    );
    expect(text).toContain(
      `srenautix_server_git_main_watchdog_unexpected_commits_total{repo="${REPO}",branch="main",actor="other_bot",reason="bot_direct_push"} 1`,
    );
    expect(text).toContain(`srenautix_server_git_main_watchdog_unexpected_commits{repo="${REPO}",branch="main"} 2`);
    expect(text).toContain(
      `srenautix_server_git_main_watchdog_last_check_timestamp_seconds{repo="${REPO}",branch="main"} ${now / 1000}`,
    );

    // 超过 lookback（24h）后清理过期记录，gauge 归零
    routes.commits![REPO] = [];
    now += 25 * 3_600_000;
    await svc.runOnce();
    const afterPrune = await metrics.registry.metrics();
    expect(afterPrune).toContain(
      `srenautix_server_git_main_watchdog_unexpected_commits{repo="${REPO}",branch="main"} 0`,
    );
  });

  it('GitHub API 报错时递增失败指标且不中断巡检与其他仓库检查', async () => {
    const REPO_B = 'CCH-HQ/other-ops';
    const routes: FakeRoutes = {
      commits: {
        [REPO]: new GitHubError(502, 'list_commits', 'Bad Gateway'),
        [REPO_B]: [],
      },
    };
    const { client } = makeFakeGitHub(routes);
    const metrics = new ServerMetrics('server', false);
    const svc = new MainWatchdogService({
      github: client,
      config: baseCfg({
        repositories: [
          { repo: REPO, branch: 'main', require_pr: false, allowed_bots: [] },
          { repo: REPO_B, branch: 'main', require_pr: false, allowed_bots: [] },
        ],
      }),
      metrics,
      now: () => T0,
    });

    await expect(svc.runOnce()).resolves.toEqual([]);
    const text = await metrics.registry.metrics();
    expect(text).toContain(`srenautix_server_git_main_watchdog_failures_total{repo="${REPO}",branch="main"} 1`);
    expect(text).toContain(`srenautix_server_git_main_watchdog_failures_total{repo="${REPO_B}",branch="main"} 0`);
    expect(text).toContain(
      `srenautix_server_git_main_watchdog_last_check_timestamp_seconds{repo="${REPO_B}",branch="main"} ${T0 / 1000}`,
    );
  });

  it('独立周期循环在 AbortSignal 中止时立即干净停止', async () => {
    let ticks = 0;
    const client: WatchdogGitHubClient = {
      async api<T>(): Promise<T> {
        ticks++;
        return [] as T;
      },
    };
    const metrics = new ServerMetrics('server', false);
    const svc = new MainWatchdogService({
      github: client,
      config: baseCfg({ interval: '60s' }),
      metrics,
      now: () => T0,
    });
    const ac = new AbortController();
    const loop = svc.runLoop(ac.signal, () => true);
    // 等待第一轮立即执行完成进入 60s sleep
    await new Promise((r) => setTimeout(r, 20));
    expect(ticks).toBe(1);
    const tStart = Date.now();
    ac.abort();
    await loop;
    // 远小于 60s 间隔即已干净退出
    expect(Date.now() - tStart).toBeLessThan(1_000);
  });
});
