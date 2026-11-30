import { z } from 'zod';
import { duration, path, repoName } from '../kernel/config-schema.js';

export const topologyConfig = z
  .object({
    source: z.enum(['informer', 'reader', 'off']).default('informer'),
    kubeconfig: path.optional(),
    // reader 超过这个时长没有心跳（默认 15 秒一次）视为离线：它上报的条件清除，状态条只显示"reader 离线"
    reader_offline_after: duration.default('60s'),
    // 拓扑历史的保留期（ADR 0144）：每小时删除在这之前已经关闭的行；保留期内任一时刻的拓扑不受影响
    history_retention: duration.default('14d'),
    // 拓扑覆盖文件所在的 Git 挂载目录（每 60 秒重新加载）；不填时没有覆盖规则
    overrides_dir: path.optional(),
    // 控制台为未映射告警开覆盖规则 PR 的仓库（用 github_app 的身份）；不填时该接口返回 503 并说明原因
    override_pr: z
      .object({
        repo: repoName,
        base_branch: z.string().min(1).default('main'),
        // 仓库中覆盖文件的目录（与 overrides_dir 挂载的是同一个目录）
        dir: z.string().min(1).default('srenautix/topology-overrides'),
      })
      .strict()
      .optional(),
  })
  .strict()
  .default({ source: 'informer', reader_offline_after: '60s', history_retention: '14d' });

export type TopologyConfig = z.infer<typeof topologyConfig>;
