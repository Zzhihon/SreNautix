import { z } from 'zod';
import { duration, path, url } from '../kernel/config-schema.js';

export const callersConfig = z
  .object({
    // 服务调用方：worker、各分支（reader/gateway）、外部提议方（MCP/API）
    tokens_file: path,
  })
  .strict();

export const identityConfig = z
  .object({
    local_admin: z
      .object({
        username: z.string().min(1),
        password_hash_file: path,
        totp_secret_file: path,
        // 登录是否要求 TOTP（ADR 0118）；false 时只用口令登录，TOTP 密钥保留，H 档审批的重新认证仍要求 TOTP
        totp_required: z.boolean().default(true),
      })
      .strict()
      .optional(),
    oidc: z
      .object({
        issuer: url,
        client_id: z.string().min(1),
        client_secret_file: path,
        scopes: z.array(z.string()).default(['openid', 'profile', 'email', 'groups']),
        groups_claim: z.string().default('groups'),
        name_claim: z.string().default('preferred_username'),
      })
      .strict()
      .optional(),
    bindings_dir: path,
    session_idle: duration.default('30m'),
    session_absolute: duration.default('12h'),
    lockout_failures: z.number().int().min(1).default(5),
    lockout_window: duration.default('15m'),
    lockout_duration: duration.default('15m'),
  })
  .strict();

export type CallersConfig = z.infer<typeof callersConfig>;
export type IdentityConfig = z.infer<typeof identityConfig>;
