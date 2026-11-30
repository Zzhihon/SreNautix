import { z } from 'zod';
import { duration } from '../kernel/config-schema.js';

// 事件的身份（ADR 0184）：同一系列（告警名集合 + 归一后的根因组件）在 reopen.window 内复发时重开原事件，
// incident_id 不变、版本加一；事件 issue 复用同一系列已开的 issue
export const incidentsConfig = z
  .object({
    reopen: z
      .object({
        enabled: z.boolean().default(true),
        window: duration.default('7d'),
      })
      .strict()
      .default({ enabled: true, window: '7d' }),
  })
  .strict()
  .default({ reopen: { enabled: true, window: '7d' } });

export type IncidentsConfig = z.infer<typeof incidentsConfig>;
