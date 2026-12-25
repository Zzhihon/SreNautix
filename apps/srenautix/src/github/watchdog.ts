import { parseDuration } from '../kernel/files.js';
import { logger } from '../kernel/log.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import { sleep } from '../kernel/sleep.js';
import type { GitHubApp } from './app.js';
import type { AllowedBotRule, GitWatchdogConfig, WatchdogRepoConfig } from './watchdog-config.js';

/** 异常提交的主体类别（srenautix_server_git_main_watchdog_unexpected_commits_total 的 actor 标签） */
export type WatchdogActor = 'srenautix' | 'other_bot' | 'human';

/** 异常提交的原因（srenautix_server_git_main_watchdog_unexpected_commits_total 的 reason 标签） */
export type WatchdogReason = 'bot_direct_push' | 'bot_merged_pr' | 'bot_disallowed_path' | 'human_direct_push';

/** base 分支上检测到的一个异常提交 */
export interface UnexpectedCommit {
  repo: string;
  branch: string;
  sha: string;
  actor: WatchdogActor;
  login: string;
  reason: WatchdogReason;
  why: string;
  /** 涉及的违规文件路径（路径越界时非空） */
  disallowedFiles: string[];
  htmlUrl: string | null;
}

export interface GitHubAccount {
  login: string;
  type?: string;
}

export interface GitHubCommitItem {
  sha: string;
  html_url?: string;
  author: GitHubAccount | null;
  committer: GitHubAccount | null;
  commit?: {
    message?: string;
    author?: { name?: string; email?: string; date?: string } | null;
    committer?: { name?: string; email?: string; date?: string } | null;
  };
}

interface GitHubCommitDetail {
  sha: string;
  files?: Array<{ filename: string; previous_filename?: string }>;
}

interface GitHubCommitPull {
  number: number;
  merged_at: string | null;
}

interface GitHubPullDetail {
  number: number;
  merged_at: string | null;
  merged_by: GitHubAccount | null;
}

/** 仅依赖只读 api 方法，便于单元测试注入假实现 */
export type WatchdogGitHubClient = Pick<GitHubApp, 'api'>;

const PER_PAGE = 100;
const MAX_PAGES = 5;
/** 与上一次检查重叠 10 分钟，覆盖提交时间早于推送时间的提交（同 ADR 0025） */
const OVERLAP_MS = 10 * 60_000;
/** GitHub 单次 commit 详情最多返回 300 个文件；达到上限视为可能截断，路径校验按保守拒绝处理 */
const GITHUB_COMMIT_FILES_CAP = 300;

/** 路径是否命中放行规则：以 / 结尾表示目录前缀，其余按精确路径匹配 */
export function isPathAllowed(filePath: string, allowedPaths: readonly string[]): boolean {
  for (const rule of allowedPaths) {
    if (rule.endsWith('/')) {
      if (filePath.startsWith(rule)) {
        return true;
      }
    } else if (filePath === rule) {
      return true;
    }
  }
  return false;
}

/** 账号本身是否是机器人（不考虑放行表） */
export function isRawBot(account: GitHubAccount | null | undefined, appBot?: string | null): boolean {
  if (!account) {
    return false;
  }
  if (appBot && account.login.toLowerCase() === appBot.toLowerCase()) {
    return true;
  }
  return account.type === 'Bot' || account.login.endsWith('[bot]');
}

function actorOf(login: string, appBot?: string | null, isBot = true): WatchdogActor {
  if (!isBot) {
    return 'human';
  }
  if (appBot && login.toLowerCase() === appBot.toLowerCase()) {
    return 'srenautix';
  }
  return 'other_bot';
}

/** 合并全局与仓库级放行机器人表（仓库级优先；appBot 永不放行） */
export function effectiveAllowedBots(
  globalBots: readonly AllowedBotRule[],
  repoBots: readonly AllowedBotRule[],
  appBot?: string | null,
): Map<string, AllowedBotRule> {
  const appLower = appBot?.toLowerCase() ?? null;
  const map = new Map<string, AllowedBotRule>();
  for (const b of globalBots) {
    const k = b.login.toLowerCase();
    if (k !== appLower) {
      map.set(k, b);
    }
  }
  for (const b of repoBots) {
    const k = b.login.toLowerCase();
    if (k !== appLower) {
      map.set(k, b);
    }
  }
  return map;
}

export interface ClassifyOptions {
  appBot?: string | null;
  allowedBots: ReadonlyMap<string, AllowedBotRule>;
  requirePr: boolean;
}

interface PathCheckResult {
  allowed: boolean;
  disallowedFiles: string[];
  truncated: boolean;
}

/**
 * 判定单个 base 分支提交是否合法（与 gateway 的 Watchdog.Classify 同口径，并支持每机器人路径白名单与 require_pr）：
 * 1. author 与 committer 都不是机器人：require_pr=false 时直接放行；require_pr=true 时必须属于至少一个已合并 PR；
 * 2. 有机器人参与写入：
 *    - 若所有参与的机器人都被放行，且满足其 allowed_paths（未配置时放行全部路径），直接放行；
 *    - 否则检查提交所属的已合并 PR：若由人工合并，或由放行机器人合并且满足其 allowed_paths，则放行；
 *    - 其余情况（未放行机器人直推、机器人合并 PR、放行机器人触及 allowed_paths 之外的文件）判定为异常提交。
 */
export async function classifyCommit(
  gh: WatchdogGitHubClient,
  repo: string,
  branch: string,
  commit: GitHubCommitItem,
  opts: ClassifyOptions,
): Promise<UnexpectedCommit | null> {
  const { appBot, allowedBots, requirePr } = opts;
  let cachedFiles: { files: string[]; truncated: boolean } | null = null;

  const commitFiles = async (): Promise<{ files: string[]; truncated: boolean }> => {
    if (cachedFiles) {
      return cachedFiles;
    }
    const detail = await gh.api<GitHubCommitDetail>(
      'GET',
      `/repos/${repo}/commits/${encodeURIComponent(commit.sha)}`,
      undefined,
      'watchdog_commit_detail',
    );
    const raw = detail.files ?? [];
    const paths = new Set<string>();
    for (const f of raw) {
      paths.add(f.filename);
      if (f.previous_filename) {
        paths.add(f.previous_filename);
      }
    }
    cachedFiles = { files: [...paths].sort(), truncated: raw.length >= GITHUB_COMMIT_FILES_CAP };
    return cachedFiles;
  };

  const checkAllowedBot = async (account: GitHubAccount): Promise<{ ok: boolean; pathResult?: PathCheckResult }> => {
    const rule = allowedBots.get(account.login.toLowerCase());
    if (!rule) {
      return { ok: false };
    }
    if (rule.allowed_paths.length === 0) {
      return { ok: true };
    }
    const { files, truncated } = await commitFiles();
    const disallowed = files.filter((f) => !isPathAllowed(f, rule.allowed_paths));
    if (truncated || disallowed.length > 0) {
      return { ok: false, pathResult: { allowed: false, disallowedFiles: disallowed, truncated } };
    }
    return { ok: true, pathResult: { allowed: true, disallowedFiles: [], truncated: false } };
  };

  const botAccounts: GitHubAccount[] = [];
  if (isRawBot(commit.committer, appBot) && commit.committer) {
    botAccounts.push(commit.committer);
  }
  if (
    isRawBot(commit.author, appBot) &&
    commit.author &&
    !botAccounts.some((b) => b.login.toLowerCase() === commit.author!.login.toLowerCase())
  ) {
    botAccounts.push(commit.author);
  }

  // 情况 1：author 与 committer 都不是机器人
  if (botAccounts.length === 0) {
    if (!requirePr) {
      return null;
    }
    const pulls = await gh.api<GitHubCommitPull[]>(
      'GET',
      `/repos/${repo}/commits/${encodeURIComponent(commit.sha)}/pulls`,
      undefined,
      'watchdog_commit_pulls',
    );
    const mergers: string[] = [];
    let botViolation: {
      login: string;
      reason: WatchdogReason;
      disallowedFiles: string[];
    } | null = null;
    for (const p of pulls) {
      if (!p.merged_at) {
        continue;
      }
      const pr = await gh.api<GitHubPullDetail>(
        'GET',
        `/repos/${repo}/pulls/${p.number}`,
        undefined,
        'watchdog_get_pr',
      );
      if (!pr.merged_by) {
        continue;
      }
      if (!isRawBot(pr.merged_by, appBot)) {
        return null;
      }
      const allowed = await checkAllowedBot(pr.merged_by);
      if (allowed.ok) {
        return null;
      }
      if (allowed.pathResult) {
        mergers.push(
          `#${p.number} merged by ${pr.merged_by.login} outside allowed_paths (${describeViolations(allowed.pathResult)})`,
        );
        botViolation = {
          login: pr.merged_by.login,
          reason: 'bot_disallowed_path',
          disallowedFiles: allowed.pathResult.disallowedFiles,
        };
      } else {
        mergers.push(`#${p.number} merged by ${pr.merged_by.login}`);
        botViolation = {
          login: pr.merged_by.login,
          reason: 'bot_merged_pr',
          disallowedFiles: [],
        };
      }
    }
    if (botViolation) {
      return {
        repo,
        branch,
        sha: commit.sha,
        actor: actorOf(botViolation.login, appBot, true),
        login: botViolation.login,
        reason: botViolation.reason,
        why: mergers.join('; '),
        disallowedFiles: botViolation.disallowedFiles,
        htmlUrl: commit.html_url ?? null,
      };
    }
    const humanLogin = commit.committer?.login ?? commit.author?.login ?? commit.commit?.author?.name ?? 'unknown';
    return {
      repo,
      branch,
      sha: commit.sha,
      actor: 'human',
      login: humanLogin,
      reason: 'human_direct_push',
      why: `direct push by ${humanLogin} without a merged pull request`,
      disallowedFiles: [],
      htmlUrl: commit.html_url ?? null,
    };
  }

  // 情况 2：至少有一个机器人账号参与提交
  let allAllowed = true;
  let primaryBot = botAccounts[0]!;
  let pathViolation: { bot: GitHubAccount; result: PathCheckResult } | null = null;
  for (const b of botAccounts) {
    const chk = await checkAllowedBot(b);
    if (!chk.ok) {
      allAllowed = false;
      primaryBot = b;
      if (chk.pathResult) {
        pathViolation = { bot: b, result: chk.pathResult };
      }
      // 若某个机器人完全不在白名单，优先按未放行机器人报告；若只是路径越界则继续看后续账号
      if (!chk.pathResult) {
        break;
      }
    }
  }
  if (allAllowed) {
    return null;
  }

  // 检查是否属于由人（或满足路径约束的放行机器人）合并的 PR
  const pulls = await gh.api<GitHubCommitPull[]>(
    'GET',
    `/repos/${repo}/commits/${encodeURIComponent(commit.sha)}/pulls`,
    undefined,
    'watchdog_commit_pulls',
  );
  const mergers: string[] = [];
  let mergerBot = primaryBot;
  let mergerPathViolation: PathCheckResult | null = null;
  for (const p of pulls) {
    if (!p.merged_at) {
      continue;
    }
    const pr = await gh.api<GitHubPullDetail>('GET', `/repos/${repo}/pulls/${p.number}`, undefined, 'watchdog_get_pr');
    if (!pr.merged_by) {
      continue;
    }
    if (!isRawBot(pr.merged_by, appBot)) {
      return null;
    }
    const chk = await checkAllowedBot(pr.merged_by);
    if (chk.ok) {
      return null;
    }
    mergerBot = pr.merged_by;
    if (chk.pathResult) {
      mergerPathViolation = chk.pathResult;
      mergers.push(
        `#${p.number} merged by ${pr.merged_by.login} outside allowed_paths (${describeViolations(chk.pathResult)})`,
      );
    } else {
      mergers.push(`#${p.number} merged by ${pr.merged_by.login}`);
    }
  }

  if (mergers.length > 0) {
    const isPathErr = mergerPathViolation !== null;
    return {
      repo,
      branch,
      sha: commit.sha,
      actor: actorOf(mergerBot.login, appBot, true),
      login: mergerBot.login,
      reason: isPathErr ? 'bot_disallowed_path' : 'bot_merged_pr',
      why: mergers.join('; '),
      disallowedFiles: mergerPathViolation?.disallowedFiles ?? [],
      htmlUrl: commit.html_url ?? null,
    };
  }

  if (pathViolation) {
    const desc = describeViolations(pathViolation.result);
    return {
      repo,
      branch,
      sha: commit.sha,
      actor: actorOf(pathViolation.bot.login, appBot, true),
      login: pathViolation.bot.login,
      reason: 'bot_disallowed_path',
      why: `written by ${pathViolation.bot.login} outside allowed_paths (${desc})`,
      disallowedFiles: pathViolation.result.disallowedFiles,
      htmlUrl: commit.html_url ?? null,
    };
  }

  return {
    repo,
    branch,
    sha: commit.sha,
    actor: actorOf(primaryBot.login, appBot, true),
    login: primaryBot.login,
    reason: 'bot_direct_push',
    why: `written by ${primaryBot.login} without a pull request merged by a person`,
    disallowedFiles: [],
    htmlUrl: commit.html_url ?? null,
  };
}

function describeViolations(r: PathCheckResult): string {
  const parts: string[] = [];
  if (r.disallowedFiles.length > 0) {
    const preview = r.disallowedFiles.slice(0, 5).join(', ');
    parts.push(r.disallowedFiles.length > 5 ? `${preview} 等 ${r.disallowedFiles.length} 个文件` : preview);
  }
  if (r.truncated) {
    parts.push(`改动文件达到 ${GITHUB_COMMIT_FILES_CAP} 个上限，无法确认全部路径`);
  }
  return parts.join('；') || 'unknown';
}

/** 格式化异常提交的即时告警文本（Telegram / webhook 共用） */
export function formatWatchdogNotice(c: UnexpectedCommit, lang: 'zh' | 'en', prefix = ''): string {
  const head = prefix ? `${prefix} ` : '';
  const shortSha = c.sha.slice(0, 12);
  if (lang === 'en') {
    const filesLine = c.disallowedFiles.length ? `\nDisallowed files: ${c.disallowedFiles.slice(0, 8).join(', ')}` : '';
    const linkLine = c.htmlUrl ? `\nCommit: ${c.htmlUrl}` : '';
    return (
      `🚨 ${head}[Main Watchdog] Unauthorized commit on ${c.repo}@${c.branch}\n` +
      `SHA: ${shortSha} | Actor: ${c.login} (${c.actor}) | Reason: ${c.reason}\n` +
      `Detail: ${c.why}${filesLine}${linkLine}`
    );
  }
  const filesLine = c.disallowedFiles.length ? `\n越界文件：${c.disallowedFiles.slice(0, 8).join('、')}` : '';
  const linkLine = c.htmlUrl ? `\n提交链接：${c.htmlUrl}` : '';
  return (
    `🚨 ${head}[Main Watchdog] 检测到 ${c.repo}@${c.branch} 异常提交\n` +
    `提交：${shortSha}｜操作者：${c.login}（${c.actor}）｜原因：${c.reason}\n` +
    `详情：${c.why}${filesLine}${linkLine}`
  );
}

interface RepoWatchState {
  checkedAt: number | null;
  seen: Map<string, number>;
  unexpected: Map<string, { commit: UnexpectedCommit; foundAt: number }>;
  lastError: string | null;
}

export interface MainWatchdogDeps {
  github: WatchdogGitHubClient;
  config: GitWatchdogConfig;
  metrics: ServerMetrics;
  /** 发现新异常提交时的即时通知回调（失败只记日志，不中断巡检） */
  onUnexpected?: (commit: UnexpectedCommit) => Promise<void> | void;
  now?: () => number;
}

/**
 * server 独立的 Git base 分支看门狗：按配置周期（默认 60s）巡检目标仓库的 base 分支，
 * 识别未放行机器人直推、机器人合并 PR、放行机器人越界改文件与绕过 PR 的直推，
 * 导出 Prometheus 指标并在发现新异常提交时立即触发通知。
 */
export class MainWatchdogService {
  readonly intervalMs: number;
  readonly lookbackMs: number;
  private readonly states = new Map<string, RepoWatchState>();
  private readonly now: () => number;

  constructor(private readonly deps: MainWatchdogDeps) {
    this.intervalMs = parseDuration('git_watchdog.interval', deps.config.interval);
    this.lookbackMs = parseDuration('git_watchdog.lookback', deps.config.lookback);
    this.now = deps.now ?? Date.now;
    for (const r of deps.config.repositories) {
      this.states.set(repoKey(r.repo, r.branch), {
        checkedAt: null,
        seen: new Map(),
        unexpected: new Map(),
        lastError: null,
      });
      // 启动时导出 0，确保首次异常或失败即可被 increase() 观测到
      deps.metrics.gitMainWatchdogUnexpected.set({ repo: r.repo, branch: r.branch }, 0);
      deps.metrics.gitMainWatchdogFailures.inc({ repo: r.repo, branch: r.branch }, 0);
    }
  }

  /** 对所有已配置仓库执行一轮检查；单个仓库失败只计失败指标并记日志，不影响其余仓库 */
  async runOnce(signal?: AbortSignal): Promise<UnexpectedCommit[]> {
    const found: UnexpectedCommit[] = [];
    for (const repoCfg of this.deps.config.repositories) {
      if (signal?.aborted) {
        break;
      }
      const newlyFound = await this.checkRepo(repoCfg, signal);
      found.push(...newlyFound);
    }
    return found;
  }

  /** 独立周期循环：每次巡检结束后等待 intervalMs，signal 中止时立即干净退出 */
  async runLoop(signal: AbortSignal, isLeader: () => boolean = () => true): Promise<void> {
    while (!signal.aborted) {
      if (isLeader()) {
        await this.runOnce(signal);
      }
      if (signal.aborted) {
        break;
      }
      await sleep(this.intervalMs, signal);
    }
  }

  /** 返回当前回看窗口内各仓库记录的异常提交（测试与观测用） */
  currentUnexpected(repo: string, branch = 'main'): UnexpectedCommit[] {
    const st = this.states.get(repoKey(repo, branch));
    return st ? [...st.unexpected.values()].map((x) => x.commit) : [];
  }

  private async checkRepo(repoCfg: WatchdogRepoConfig, signal?: AbortSignal): Promise<UnexpectedCommit[]> {
    const { repo, branch } = repoCfg;
    const key = repoKey(repo, branch);
    let st = this.states.get(key);
    if (!st) {
      st = { checkedAt: null, seen: new Map(), unexpected: new Map(), lastError: null };
      this.states.set(key, st);
    }
    const nowMs = this.now();
    let sinceMs = nowMs - this.lookbackMs;
    if (st.checkedAt !== null && st.checkedAt - OVERLAP_MS > sinceMs) {
      sinceMs = st.checkedAt - OVERLAP_MS;
    }
    const allowedBots = effectiveAllowedBots(
      this.deps.config.allowed_bots,
      repoCfg.allowed_bots,
      this.deps.config.app_bot,
    );
    const newlyFound: UnexpectedCommit[] = [];
    try {
      const commits = await this.listCommits(repo, branch, new Date(sinceMs).toISOString(), signal);
      for (const c of commits) {
        if (signal?.aborted) {
          return newlyFound;
        }
        if (st.seen.has(c.sha)) {
          continue;
        }
        const u = await classifyCommit(this.deps.github, repo, branch, c, {
          appBot: this.deps.config.app_bot,
          allowedBots,
          requirePr: repoCfg.require_pr,
        });
        st.seen.set(c.sha, nowMs);
        if (u) {
          st.unexpected.set(c.sha, { commit: u, foundAt: nowMs });
          newlyFound.push(u);
          this.deps.metrics.gitMainWatchdogUnexpectedTotal.inc({
            repo,
            branch,
            actor: u.actor,
            reason: u.reason,
          });
          logger.error('main watchdog 发现异常提交', {
            repo,
            branch,
            sha: u.sha,
            actor: u.actor,
            login: u.login,
            reason: u.reason,
            why: u.why,
            disallowed_files: u.disallowedFiles,
          });
          if (this.deps.onUnexpected) {
            try {
              await this.deps.onUnexpected(u);
            } catch (err) {
              logger.error('main watchdog 即时通知发送失败', {
                repo,
                branch,
                sha: u.sha,
                error: err instanceof Error ? err.message : String(err),
              });
            }
          }
        }
      }
      // 清理超出回看窗口的记录
      for (const [sha, t] of st.seen) {
        if (nowMs - t > this.lookbackMs) {
          st.seen.delete(sha);
        }
      }
      for (const [sha, entry] of st.unexpected) {
        if (nowMs - entry.foundAt > this.lookbackMs) {
          st.unexpected.delete(sha);
        }
      }
      st.checkedAt = nowMs;
      st.lastError = null;
      this.deps.metrics.gitMainWatchdogUnexpected.set({ repo, branch }, st.unexpected.size);
      this.deps.metrics.gitMainWatchdogLastCheck.set({ repo, branch }, nowMs / 1000);
      return newlyFound;
    } catch (e) {
      if (signal?.aborted) {
        return newlyFound;
      }
      const msg = e instanceof Error ? e.message : String(e);
      st.lastError = msg;
      this.deps.metrics.gitMainWatchdogFailures.inc({ repo, branch });
      logger.error('main watchdog 检查失败，下一轮重试', { repo, branch, error: msg });
      return newlyFound;
    }
  }

  private async listCommits(
    repo: string,
    branch: string,
    sinceIso: string,
    signal?: AbortSignal,
  ): Promise<GitHubCommitItem[]> {
    const out: GitHubCommitItem[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (signal?.aborted) {
        break;
      }
      const q = new URLSearchParams({
        sha: branch,
        since: sinceIso,
        per_page: String(PER_PAGE),
        page: String(page),
      });
      const items = await this.deps.github.api<GitHubCommitItem[]>(
        'GET',
        `/repos/${repo}/commits?${q.toString()}`,
        undefined,
        'watchdog_list_commits',
      );
      out.push(...items);
      if (items.length < PER_PAGE) {
        break;
      }
    }
    return out;
  }
}

function repoKey(repo: string, branch: string): string {
  return `${repo.toLowerCase()}@${branch}`;
}
