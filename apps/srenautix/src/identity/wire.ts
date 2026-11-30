import type pg from 'pg';
import { parseDuration, readSecretFile } from '../kernel/files.js';
import { logger } from '../kernel/log.js';
import { Auth } from './auth.js';
import { Bindings } from './bindings.js';
import { CallerRegistry, type ServiceCaller } from './callers.js';
import { ChatLinks, usersByEmail } from './chat-links.js';
import type { CallersConfig, IdentityConfig } from './config.js';
import { LocalAdmin, recordLocalAdminTotpSetting } from './local-admin.js';
import { Oidc } from './oidc.js';
import { Sessions } from './sessions.js';

export interface IdentityWireDeps {
  pool: pg.Pool;
  identity: IdentityConfig;
  callers: CallersConfig;
  publicUrl: string;
  apiTokenLookup: (token: string) => Promise<ServiceCaller | null>;
}

export interface IdentityRuntime {
  auth: Auth;
  callers: CallerRegistry;
  sessions: Sessions;
  localAdmin: LocalAdmin | null;
  oidc: Oidc | null;
  chatLinks: ChatLinks;
  bindings(): Bindings;
  reloadBindings(): void;
}

/** 组装身份认证、会话、本地管理员、OIDC、群聊身份关联与调用方令牌注册表。 */
export async function buildIdentity(d: IdentityWireDeps): Promise<IdentityRuntime> {
  const { pool, identity } = d;
  const publicOrigin = new URL(d.publicUrl).origin;
  let bindings = Bindings.load(identity.bindings_dir);
  const callers = CallerRegistry.load(d.callers.tokens_file);
  const sessions = new Sessions(pool, {
    idleMs: parseDuration('identity.session_idle', identity.session_idle),
    absoluteMs: parseDuration('identity.session_absolute', identity.session_absolute),
  });
  const auth = new Auth(sessions, callers, bindings, publicOrigin, d.apiTokenLookup, (email) =>
    usersByEmail(pool, email),
  );
  const lockout = {
    maxFailures: identity.lockout_failures,
    windowMs: parseDuration('identity.lockout_window', identity.lockout_window),
    durationMs: parseDuration('identity.lockout_duration', identity.lockout_duration),
  };
  const localAdmin = identity.local_admin
    ? new LocalAdmin(
        pool,
        {
          username: identity.local_admin.username,
          passwordHash: readSecretFile(
            'identity.local_admin.password_hash_file',
            identity.local_admin.password_hash_file,
          ),
          totpSecret: readSecretFile('identity.local_admin.totp_secret_file', identity.local_admin.totp_secret_file),
          totpRequired: identity.local_admin.totp_required,
        },
        lockout,
      )
    : null;
  if (localAdmin) {
    // 开关的变化写入治理审计链；关闭时每次启动都打警告（ADR 0118）
    await recordLocalAdminTotpSetting(pool, localAdmin.totpRequired);
    if (!localAdmin.totpRequired) {
      logger.warn(
        '本地管理员登录不要求 TOTP（identity.local_admin.totp_required=false），只凭口令即可登录；H 档审批的重新认证仍要求 TOTP',
        { username: localAdmin.username },
      );
    }
  }
  const oidc = identity.oidc
    ? new Oidc(pool, {
        issuer: identity.oidc.issuer,
        clientId: identity.oidc.client_id,
        clientSecret: readSecretFile('identity.oidc.client_secret_file', identity.oidc.client_secret_file),
        scopes: identity.oidc.scopes,
        groupsClaim: identity.oidc.groups_claim,
        nameClaim: identity.oidc.name_claim,
        redirectUri: `${d.publicUrl.replace(/\/+$/, '')}/v1/auth/oidc/callback`,
        allowHttp: identity.oidc.issuer.startsWith('http://'),
      })
    : null;
  const chatLinks = new ChatLinks(pool);

  return {
    auth,
    callers,
    sessions,
    localAdmin,
    oidc,
    chatLinks,
    bindings: () => bindings,
    reloadBindings: () => {
      bindings = Bindings.load(identity.bindings_dir);
      auth.setBindings(bindings);
    },
  };
}
