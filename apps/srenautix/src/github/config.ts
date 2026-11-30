import { z } from 'zod';
import { duration, path, repoName, url } from '../kernel/config-schema.js';

/**
 * 托管在 GitHub 上的仓库作为变更源（integrations/github）：经 GitHub App 的安装令牌用 REST API 读取分支上的提交与改动的文件，
 * 按路径前缀映射到拓扑节点。hub 镜像不带 git，通用 git 远端暂不支持（ADR 0096）。
 */
export const githubAppConfig = z
  .object({
    api_base: url.default('https://api.github.com'),
    app_id: z.string().regex(/^\d+$/),
    installation_id: z.string().regex(/^\d+$/),
    private_key_file: path,
  })
  .strict();

// 需要人跟进的事件在 GitHub 开 issue（ADR 0095）；默认关闭
export const issuesConfig = z
  .object({
    enabled: z.boolean().default(false),
    repo: repoName,
    labels: z.array(z.string().min(1)).default(['srenautix']),
    // 标题前缀；不填时取 notify.prefix（影子期间为 "[影子]"）
    title_prefix: z.string().optional(),
    // 每个仓库每小时最多新开的 issue 数；超出时只记录、不开
    max_per_hour: z.number().int().min(1).max(100).default(6),
    // 开启时只为最近这段时间内更新过的事件开 issue，不回补历史事件
    lookback: duration.default('6h'),
    // 后台循环的间隔：登记、开出、追加评论与重试
    interval: duration.default('30s'),
  })
  .strict();

export type GitHubAppConfig = z.infer<typeof githubAppConfig>;
export type IssuesConfig = z.infer<typeof issuesConfig>;
