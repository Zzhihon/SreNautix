import { z } from 'zod';
import { duration, repoName } from '../kernel/config-schema.js';

// 自愈 PR：结论可以落到仓库改动时，按领域包的补丁模板生成补丁，经 gateway 的 gitops_pr 开 PR；默认关闭。
// 分支前缀、每小时上限、reviewers 与 main 的守护在 gateway 策略里
export const remediationConfig = z
  .object({
    enabled: z.boolean().default(false),
    // 补丁模板里的仓库角色 → 仓库、base 分支与文件布局（契约 pack.schema.json 的 RepositoryLayout）
    repositories: z
      .record(
        z.string().regex(/^[a-z0-9][a-z0-9_-]*$/),
        z
          .object({
            repo: repoName,
            base_branch: z.string().min(1).default('main'),
            files: z
              .record(
                z.string().regex(/^[a-z0-9][a-z0-9_-]*$/),
                z
                  .object({
                    path: z.string().min(1),
                    format: z.enum(['json', 'yaml']),
                    fields: z.record(z.string(), z.string().min(1)).optional(),
                  })
                  .strict(),
              )
              .default({}),
          })
          .strict(),
      )
      .default({}),
    // 拓扑与领域包覆盖的缺口改为 issue（ADR 0171）：topology_coverage 在解析之前去掉并记录弃用警告（upgradeRaw）
    categories: z
      .array(z.enum(['release_rollback', 'config_resource', 'alert_rule']))
      .default(['release_rollback', 'config_resource', 'alert_rule']),
    conclusions: z
      .array(z.enum(['likely', 'evidence_consistent', 'inconclusive']))
      .default(['likely', 'evidence_consistent']),
    // 标题前缀；不填时取 notify.prefix（影子期间为 "[影子]"）
    title_prefix: z.string().optional(),
    // 同一模板对同一组文件的修改被人关闭未合并（或提议被人拒绝）之后，这段时间内不再提出（ADR 0155）；
    // 被拒绝的那一个修改始终不再自动提出。0s 时只记住被拒绝的修改
    rejected_cooldown: duration.default('7d'),
  })
  .strict()
  .default({
    enabled: false,
    repositories: {},
    categories: ['release_rollback', 'config_resource', 'alert_rule'],
    conclusions: ['likely', 'evidence_consistent'],
    rejected_cooldown: '7d',
  });

export type RemediationConfig = z.infer<typeof remediationConfig>;
