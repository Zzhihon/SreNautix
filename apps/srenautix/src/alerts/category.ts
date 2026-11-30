import type { AlertCategory } from '@srenautix/contract';
import { ALERT_CATEGORIES, type AlertCatalogOptions, type CategoryRule } from '@srenautix/core';
import { z } from 'zod';
import { logger } from '../kernel/log.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import { alertMatcher } from './business-impact.js';

export type DetectorHealthState =
  'pod_pending' | 'pod_init' | 'crash_loop' | 'rollout_stalled' | 'pdb_blocking' | 'job_failed';

/** 合成告警的告警名 */
export const DETECTOR_ALERTS: Readonly<Record<DetectorHealthState, string>> = {
  pod_pending: 'SreNautixPodPending',
  pod_init: 'SreNautixPodInitStuck',
  crash_loop: 'SreNautixCrashLoop',
  rollout_stalled: 'SreNautixRolloutStalled',
  pdb_blocking: 'SreNautixPdbBlockingEviction',
  job_failed: 'SreNautixJobFailed',
};

/**
 * 合成告警的类别（ADR 0183 §2.1）：与各状态的等价告警在 alerts-kps 包里的类别相同，
 * pdb_blocking 除外：disruptionsAllowed = 0 在 Pod 全部健康时同样成立，告警描述的是节点排空与驱逐被阻塞
 */
export const DETECTOR_CATEGORIES: Readonly<Record<DetectorHealthState, AlertCategory>> = {
  pod_pending: 'availability',
  pod_init: 'availability',
  crash_loop: 'availability',
  rollout_stalled: 'availability',
  pdb_blocking: 'platform',
  job_failed: 'availability',
};

/** 告警目录的内置类别表（AlertCatalogOptions.builtinCategories）：合成告警的告警名 → 类别 */
export function detectorBuiltinCategories(): Record<string, AlertCategory> {
  return Object.fromEntries(
    (Object.keys(DETECTOR_ALERTS) as DetectorHealthState[]).map((st) => [DETECTOR_ALERTS[st], DETECTOR_CATEGORIES[st]]),
  );
}

// 告警类别（ADR 0183）：srenautix_category 标签 → 告警目录条目的 category → 检测器合成告警的内置类别表 →
// ingest.category_rules 第一条命中 → unclassified。规则的匹配器与业务影响告警（ADR 0166）写法相同，多一个 category。

/** ingest.category_rules 的一项 */
export const categoryRule = z
  .object({
    ...alertMatcher.shape,
    category: z.enum(ALERT_CATEGORIES),
  })
  .strict();

/**
 * 告警目录的类别选项：检测器合成告警的内置类别表、规则表与非法标签的处理。非法标签每次分类计一次指标
 * srenautix_alert_category_label_invalid_total；警告日志每个（告警名，取值）在进程内只写一次
 */
export function categoryOptions(rules: readonly CategoryRule[], metrics: ServerMetrics): AlertCatalogOptions {
  const warned = new Set<string>();
  return {
    builtinCategories: detectorBuiltinCategories(),
    categoryRules: rules,
    onInvalidCategoryLabel: (alertname, value) => {
      metrics.alertCategoryLabelInvalid.inc({ alertname });
      const key = `${alertname}\0${value}`;
      if (!warned.has(key)) {
        warned.add(key);
        logger.warn('告警的 srenautix_category 标签取值不在类别枚举里，已忽略', {
          alertname,
          value,
          allowed: ALERT_CATEGORIES,
        });
      }
    },
  };
}
