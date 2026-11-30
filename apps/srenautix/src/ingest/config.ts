import { DEFAULT_EXTERNAL_LABELS } from '@srenautix/core';
import { z } from 'zod';
import { categoryRule } from '../alerts/category.js';
import { clusterId, duration, path, url } from '../kernel/config-schema.js';

export const ingestSource = z.discriminatedUnion('kind', [
  z
    .object({
      id: z.string().min(1),
      kind: z.literal('alertmanager'),
      token_file: path,
      cluster_id: clusterId.optional(),
    })
    .strict(),
  z
    .object({ id: z.string().min(1), kind: z.literal('grafana'), token_file: path, cluster_id: clusterId.optional() })
    .strict(),
  z
    .object({
      id: z.string().min(1),
      kind: z.literal('nightingale'),
      token_file: path,
      cluster_id: clusterId.optional(),
    })
    .strict(),
  z
    .object({
      id: z.string().min(1),
      kind: z.literal('generic'),
      token_file: path,
      cluster_id: clusterId.optional(),
      // JSONPath 映射：alerts 选出告警数组，其余字段相对每个告警求值
      mapping: z
        .object({
          alerts: z.string().min(1),
          alertname: z.string().min(1),
          status: z.string().min(1),
          firing_value: z.string().default('firing'),
          starts_at: z.string().min(1),
          ends_at: z.string().optional(),
          labels: z.string().optional(),
          annotations: z.string().optional(),
          severity: z.string().optional(),
          generator_url: z.string().optional(),
        })
        .strict(),
    })
    .strict(),
]);

export type IngestSourceConfig = z.infer<typeof ingestSource>;

export const ingestConfig = z
  .object({
    sources: z.array(ingestSource).default([]),
    // 带这个标签的告警是 SreNautix 自身的元告警，接入时丢弃（DESIGN §11）
    self_label: z.string().default('srenautix_self'),
    silence_threshold: duration.default('10m'),
    watchdog_alertname: z.string().default('Watchdog'),
    // Prometheus 的 external labels：Alertmanager 收到的告警带着它们，规则引擎的 ALERTS 不带。计算告警身份与指纹时
    // 去掉，webhook 与对账两条入口才能认出同一条告警（ADR 0117）
    external_labels: z.array(z.string().min(1)).default([...DEFAULT_EXTERNAL_LABELS]),
    // 告警类别的规则表（ADR 0183）：告警没有合法的 srenautix_category 标签、命中的告警目录条目也没有声明 category 时，
    // 取第一条命中的规则（匹配器写法同 ADR 0166）的类别；都不命中为 unclassified
    category_rules: z.array(categoryRule).default([]),
    reconcile: z
      .object({
        enabled: z.boolean().default(true),
        interval: duration.default('60s'),
        // 两轮完整对账之间读 Alertmanager 补写新增告警的间隔（ADR 0160）：只读 Alertmanager，不读状态库与规则引擎；
        // 0s 关闭；需要 alertmanager_url
        additions_interval: duration.default('5s'),
        alertmanager_url: url.optional(),
        prometheus_url: url.optional(),
        bearer_token_file: path.optional(),
      })
      .strict()
      .default({ enabled: true, interval: '60s', additions_interval: '5s' }),
  })
  .strict()
  .default({
    sources: [],
    self_label: 'srenautix_self',
    silence_threshold: '10m',
    watchdog_alertname: 'Watchdog',
    external_labels: [...DEFAULT_EXTERNAL_LABELS],
    category_rules: [],
    reconcile: { enabled: true, interval: '60s', additions_interval: '5s' },
  });

export type IngestConfig = z.infer<typeof ingestConfig>;
