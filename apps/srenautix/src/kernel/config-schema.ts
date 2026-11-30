// 配置 schema 的基础写法：各模块的配置段（notify、changes、detectors 等）与 server 的总配置共用
import { z } from 'zod';

export const duration = z.string().regex(/^\d+(ms|s|m|h|d)$/, '时长形如 30s、5m、12h');
export const compoundDuration = z.string().regex(/^([0-9]+(ms|s|m|h|d|w))+$/, '时长形如 30s、5m、24h、7d');
export const url = z.string().url();
export const path = z.string().min(1);
export const clusterId = z.string().regex(/^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/);
export const repoName = z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/);

/**
 * 阶段 B 与技能的 Kubernetes 只读检查配置（ADR 0106）：Pod 状态、事件、Pod 列表与容器日志尾部，只对本集群提供。
 */
export const kubeReadsConfig = z
  .object({
    enabled: z.boolean().default(false),
    kubeconfig: path.optional(),
    tail_lines: z.number().int().min(10).max(500).default(100),
    max_bytes: z.number().int().min(1024).max(65536).default(16384),
  })
  .strict()
  .default({ enabled: false, tail_lines: 100, max_bytes: 16384 });

/**
 * 业务库的只读连接：专用只读角色（默认 srenautix_stats），口令文件挂载自 Secret。
 * SQL 审计表变更源（changes.sql_audit，ADR 0151）与历史 dbstats 配置共用。
 */
export const pgReadConnection = z
  .object({
    host: z.string().min(1),
    port: z.number().int().min(1).max(65535).default(5432),
    database: z.string().min(1),
    user: z.string().min(1).default('srenautix_stats'),
    password_file: path,
    ssl: z
      .union([z.boolean(), z.object({ ca_file: path.optional(), servername: z.string().optional() }).strict()])
      .default(false),
  })
  .strict();

/**
 * 治理审计日志导出与检查点配置（kernel/store/audit.ts 与 audit-export.ts）。
 */
export const auditConfig = z
  .object({
    s3: z
      .object({
        endpoint: url,
        region: z.string().default('us-east-1'),
        bucket: z.string().min(1),
        prefix: z.string().default('governance/'),
        access_key_file: path,
        secret_key_file: path,
        force_path_style: z.boolean().default(true),
      })
      .strict()
      .optional(),
    checkpoint_key_file: path,
    checkpoint_interval: duration.default('10m'),
    export_lag_threshold: duration.default('5m'),
  })
  .strict();

export type AuditConfig = z.infer<typeof auditConfig>;
