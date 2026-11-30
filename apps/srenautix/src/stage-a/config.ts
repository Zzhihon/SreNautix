import { z } from 'zod';
import { compoundDuration, duration, path } from '../kernel/config-schema.js';
import { durationMs } from '../kernel/files.js';
import { DEFAULT_NOVELTY, type NoveltyOptions } from './novelty.js';

// 证据基线的配置（ADR 0153）：server 的 stage_a.novelty 与评测配置的 reconstruct.novelty 相同，默认值即 ADR 中的取值

export const NOVELTY_CONFIG_DEFAULT = {
  enabled: DEFAULT_NOVELTY.enabled,
  comparisons: [...DEFAULT_NOVELTY.comparisons],
  span: DEFAULT_NOVELTY.span,
  samples: DEFAULT_NOVELTY.samples,
  min_samples: DEFAULT_NOVELTY.minSamples,
  abnormal_share: DEFAULT_NOVELTY.abnormalShare,
  quantile: DEFAULT_NOVELTY.quantile,
  ratio: DEFAULT_NOVELTY.ratio,
  timeout: `${DEFAULT_NOVELTY.timeoutMs / 1000}s`,
};

export const noveltyConfig = z
  .object({
    enabled: z.boolean().default(NOVELTY_CONFIG_DEFAULT.enabled),
    comparisons: z.array(compoundDuration).min(1).default(NOVELTY_CONFIG_DEFAULT.comparisons),
    span: compoundDuration.default(NOVELTY_CONFIG_DEFAULT.span),
    samples: z.number().int().min(0).max(168).default(NOVELTY_CONFIG_DEFAULT.samples),
    min_samples: z.number().int().min(1).default(NOVELTY_CONFIG_DEFAULT.min_samples),
    abnormal_share: z.number().gt(0).max(1).default(NOVELTY_CONFIG_DEFAULT.abnormal_share),
    quantile: z.number().gt(0.5).max(1).default(NOVELTY_CONFIG_DEFAULT.quantile),
    ratio: z.number().gt(1).default(NOVELTY_CONFIG_DEFAULT.ratio),
    timeout: compoundDuration.default(NOVELTY_CONFIG_DEFAULT.timeout),
  })
  .strict();

export type NoveltyConfig = z.infer<typeof noveltyConfig>;

export function noveltyOptions(c: NoveltyConfig): NoveltyOptions {
  if (c.min_samples > c.samples + c.comparisons.length) {
    throw new Error(`novelty.min_samples（${c.min_samples}）大于样本总数（${c.samples} + ${c.comparisons.length}）`);
  }
  return {
    enabled: c.enabled,
    comparisons: c.comparisons,
    span: c.span,
    samples: c.samples,
    minSamples: c.min_samples,
    abnormalShare: c.abnormal_share,
    quantile: c.quantile,
    ratio: c.ratio,
    timeoutMs: durationMs(c.timeout),
  };
}

// OCI 来源的领域包：固定到 digest，先用 cosign 校验签名（公钥，或 keyless 的证书身份与签发方）再用 oras 拉取
export const ociPackSource = z
  .object({
    repository: z.string().min(1),
    digest: z.string().regex(/^sha256:[0-9a-f]{64}$/, 'OCI 来源必须固定到 sha256 digest'),
    key_file: path.optional(),
    certificate_identity: z.string().min(1).optional(),
    certificate_oidc_issuer: z.string().min(1).optional(),
    ignore_tlog: z.boolean().default(false),
    plain_http: z.boolean().default(false),
  })
  .strict()
  .refine((s) => Boolean(s.key_file) !== Boolean(s.certificate_identity || s.certificate_oidc_issuer), {
    message: '需要且只能给出 key_file 或 certificate_identity + certificate_oidc_issuer 之一',
  })
  .refine(
    (s) =>
      !(s.certificate_identity || s.certificate_oidc_issuer) || (s.certificate_identity && s.certificate_oidc_issuer),
    {
      message: 'keyless 校验需要同时给出 certificate_identity 与 certificate_oidc_issuer',
    },
  )
  .refine((s) => !s.ignore_tlog || s.key_file, { message: 'ignore_tlog 只能与 key_file 一起使用' });

export const packsConfig = z
  .object({
    dirs: z.array(path).default([]),
    only: z.array(z.string().min(1)).optional(),
    disabled: z.array(z.string().min(1)).default([]),
    lock_file: path.optional(),
    oci: z
      .object({
        sources: z.array(ociPackSource).min(1),
        cosign: path.default('cosign'),
        oras: path.default('oras'),
        cache_dir: path.default('/var/cache/srenautix/packs'),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((p) => p.dirs.length > 0 || p.oci, { message: '至少需要 packs.dirs 或 packs.oci 之一' });

export const stageAConfig = z
  .object({
    language: z.enum(['zh', 'en']).default('zh'),
    top_k: z.number().int().min(1).max(10).default(3),
    recompute_per_minute: z.number().int().min(0).max(100).default(10),
    card_window_max: duration.default('24h'),
    metrics_retention: duration.optional(),
    novelty: noveltyConfig.default(NOVELTY_CONFIG_DEFAULT),
    generic_alert_condition: z.boolean().default(true),
  })
  .strict()
  .default({
    language: 'zh',
    top_k: 3,
    recompute_per_minute: 10,
    card_window_max: '24h',
    novelty: NOVELTY_CONFIG_DEFAULT,
    generic_alert_condition: true,
  });

export type PacksConfig = z.infer<typeof packsConfig>;
export type StageAConfig = z.infer<typeof stageAConfig>;
