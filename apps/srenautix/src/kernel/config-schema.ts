// 配置 schema 的基础写法：各模块的配置段（notify、changes、detectors 等）与 server 的总配置共用
import { z } from 'zod';

export const duration = z.string().regex(/^\d+(ms|s|m|h|d)$/, '时长形如 30s、5m、12h');
export const compoundDuration = z.string().regex(/^([0-9]+(ms|s|m|h|d|w))+$/, '时长形如 30s、5m、24h、7d');
export const url = z.string().url();
export const path = z.string().min(1);
export const clusterId = z.string().regex(/^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/);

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
