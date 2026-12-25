// server 独立 Git base 分支看门狗的配置段（不依赖 gateway，单集群研判模式即可运行）；config/server.ts 只组装
import { z } from 'zod';
import { duration } from '../kernel/config-schema.js';
import { ConfigError, parseDuration } from '../kernel/files.js';

const repoName = z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, '仓库名必须是 owner/name');
const githubLogin = z.string().regex(/^[A-Za-z0-9-]{1,39}(\[bot\])?$/, '必须是 GitHub 登录名');
const allowedPath = z
  .string()
  .min(1)
  .refine((p) => !p.startsWith('/') && !/(^|\/)\.\.(\/|$)/.test(p), '允许路径必须是仓库相对路径且不能包含 ..');

/**
 * 放行的机器人条目：
 * - 字符串写法（如 "cchp-release-writer[bot]"）：兼容 gateway 写法，不限改动路径；
 * - 对象写法（{ login, allowed_paths }）：只允许该机器人在指定路径范围内直接提交或合并，触及范围外文件立即告警。
 */
export const allowedBotEntry = z.union([
  githubLogin.transform((login) => ({ login, allowed_paths: [] as string[] })),
  z
    .object({
      login: githubLogin,
      allowed_paths: z.array(allowedPath).default([]),
    })
    .strict(),
]);

export type AllowedBotRule = z.infer<typeof allowedBotEntry>;

const watchdogRepository = z
  .object({
    repo: repoName,
    branch: z.string().min(1).default('main'),
    // true 时人工直接推送（未经过已合并的 PR）也视为异常提交
    require_pr: z.boolean().default(false),
    // 仓库级放行机器人列表（同名登录名覆盖顶层 allowed_bots）
    allowed_bots: z.array(allowedBotEntry).default([]),
  })
  .strict();

export type WatchdogRepoConfig = z.infer<typeof watchdogRepository>;

const watchdogNotify = z
  .object({
    // 发现异常提交时立即向已配置聊天渠道（如 Telegram）发响铃提醒
    channels: z.boolean().default(true),
    // 发现异常提交时立即向已配置的 P0 唤醒 webhook 发提醒
    webhooks: z.boolean().default(true),
  })
  .strict();

export const DEFAULT_GIT_WATCHDOG = {
  enabled: false,
  interval: '60s',
  lookback: '24h',
  allowed_bots: [] as AllowedBotRule[],
  notify: { channels: true, webhooks: true },
  repositories: [] as WatchdogRepoConfig[],
};

/** server 配置的 git_watchdog 段 */
export const gitWatchdogConfig = z
  .object({
    enabled: z.boolean().default(false),
    // 独立轮询间隔（默认 60s）
    interval: duration.default('60s'),
    // 回看窗口（默认 24h）
    lookback: duration.default('24h'),
    // 可选：SreNautix 自己的 GitHub App 机器人登录名（如 srenautix[bot]），不可被 allowed_bots 豁免
    app_bot: githubLogin.optional(),
    // 全局放行机器人列表（优先在 repositories[].allowed_bots 按最小权限单独配置）
    allowed_bots: z.array(allowedBotEntry).default([]),
    notify: watchdogNotify.default({ channels: true, webhooks: true }),
    repositories: z.array(watchdogRepository).default([]),
  })
  .strict()
  .default(DEFAULT_GIT_WATCHDOG);

export type GitWatchdogConfig = z.infer<typeof gitWatchdogConfig>;

/** 校验 git_watchdog 的跨字段约束（启用时由 parseServerConfig 调用） */
export function validateGitWatchdogConfig(c: GitWatchdogConfig, hasGitHubApp: boolean): void {
  const intervalMs = parseDuration('git_watchdog.interval', c.interval);
  if (intervalMs < 1_000 || intervalMs > 3_600_000) {
    throw new ConfigError('git_watchdog.interval 必须在 1s 与 1h 之间');
  }
  const lookbackMs = parseDuration('git_watchdog.lookback', c.lookback);
  if (lookbackMs < 60_000 || lookbackMs > 168 * 3_600_000) {
    throw new ConfigError('git_watchdog.lookback 必须在 1m 与 168h 之间');
  }
  const appBotLower = c.app_bot?.toLowerCase() ?? null;
  const checkBots = (where: string, bots: readonly AllowedBotRule[]) => {
    const seen = new Set<string>();
    for (const b of bots) {
      const k = b.login.toLowerCase();
      if (appBotLower && k === appBotLower) {
        throw new ConfigError(`${where} 不能豁免自身的 app_bot（${c.app_bot}）`);
      }
      if (seen.has(k)) {
        throw new ConfigError(`${where} 中存在重复的登录名 ${b.login}`);
      }
      seen.add(k);
    }
  };
  checkBots('git_watchdog.allowed_bots', c.allowed_bots);
  const seenTargets = new Set<string>();
  for (const r of c.repositories) {
    const key = `${r.repo.toLowerCase()}@${r.branch}`;
    if (seenTargets.has(key)) {
      throw new ConfigError(`git_watchdog.repositories 中存在重复目标 ${r.repo}@${r.branch}`);
    }
    seenTargets.add(key);
    checkBots(`git_watchdog.repositories(${r.repo}).allowed_bots`, r.allowed_bots);
  }
  if (!c.enabled) {
    return;
  }
  if (!hasGitHubApp) {
    throw new ConfigError('git_watchdog.enabled 需要 github_app（GitHub App 的安装令牌，不用个人令牌）');
  }
  if (c.repositories.length === 0) {
    throw new ConfigError('git_watchdog.enabled=true 时至少需要配置一个 git_watchdog.repositories');
  }
}
