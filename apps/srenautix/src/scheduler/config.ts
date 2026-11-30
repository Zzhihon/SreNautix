import { z } from 'zod';
import { duration } from '../kernel/config-schema.js';

export const schedulerConfig = z
  .object({
    slots: z.number().int().min(1).max(64).default(4),
    critical_reserved: z.number().int().min(0).max(8).default(1),
    max_runs_per_incident: z.number().int().min(1).max(20).default(3),
    run_window: duration.default('6h'),
    stage_timeout: duration.default('8m'),
    storm_active_alerts: z.number().int().min(1).default(200),
    storm_new_incidents: z.number().int().min(1).default(20),
    storm_window: duration.default('5m'),
    storm_top_roots: z.number().int().min(1).default(3),
    // 历史人工确认良性模式自动降级（仅 warning 且无活跃业务影响告警时跳过阶段 B；手动触发与反馈触发不受影响）
    auto_benign_skip: z
      .object({
        enabled: z.boolean().default(true),
        min_confirmations: z.number().int().min(1).max(100).default(3),
        window: duration.default('30d'),
      })
      .strict()
      .default({ enabled: true, min_confirmations: 3, window: '30d' }),
    // 因模型不可用或日额度耗尽未分析的未恢复事件，按冷却间隔定期重试（ADR 0209）
    recovery_retry_interval: duration.default('2h'),
    recovery_max_attempts: z.number().int().min(1).max(100).default(12),
  })
  .strict()
  .default({
    slots: 4,
    critical_reserved: 1,
    max_runs_per_incident: 3,
    run_window: '6h',
    stage_timeout: '8m',
    storm_active_alerts: 200,
    storm_new_incidents: 20,
    storm_window: '5m',
    storm_top_roots: 3,
    auto_benign_skip: { enabled: true, min_confirmations: 3, window: '30d' },
    recovery_retry_interval: '2h',
    recovery_max_attempts: 12,
  });

export type SchedulerConfig = z.infer<typeof schedulerConfig>;
