import { createHash } from 'node:crypto';
import type { Proposal } from '@srenautix/contract';
import type { CurrentBinding } from '../incident/read.js';
import { HttpError } from '../kernel/errors.js';
import type { Queryable } from '../kernel/store/pool.js';
import {
  AssertionError,
  canonical,
  checkBinding,
  verifyEnvelope,
  type ApprovalAssertion,
  type ApprovalEnvelope,
  type Keyring,
} from './assertion.js';

/** 通行密钥挑战的有效期：浏览器提示超时 2 分钟，留出提交的时间。 */
export const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60_000;
const WEBAUTHN_TIMEOUT_MS = 120_000;

/** navigator.credentials.get 的 PublicKeyCredential JSON（WebAuthn L3 toJSON，二进制字段为 base64url）。 */
export interface AssertionCredentialJson {
  id: string;
  type: 'public-key';
  response: { clientDataJSON: string; authenticatorData: string; signature: string };
}

const B64U = /^[A-Za-z0-9_-]+$/;

export function parseCredential(v: unknown): AssertionCredentialJson {
  const c = v as Partial<AssertionCredentialJson> | null;
  const r = c?.response as Partial<AssertionCredentialJson['response']> | undefined;
  const ok =
    c !== null &&
    typeof c === 'object' &&
    typeof c.id === 'string' &&
    B64U.test(c.id) &&
    c.type === 'public-key' &&
    r !== undefined &&
    [r.clientDataJSON, r.authenticatorData, r.signature].every((x) => typeof x === 'string' && B64U.test(x));
  if (!ok) {
    throw new HttpError(
      400,
      'bad_request',
      'webauthn 必须是 PublicKeyCredential 的 JSON：id、type=public-key、response 的 clientDataJSON、authenticatorData、signature（base64url）',
    );
  }
  return c as AssertionCredentialJson;
}

/** clientDataJSON 中的 challenge；不是 JSON 时 403。 */
function clientChallenge(clientDataJson: string): string {
  try {
    const cd = JSON.parse(Buffer.from(clientDataJson, 'base64url').toString('utf8')) as { challenge?: unknown };
    return typeof cd.challenge === 'string' ? cd.challenge : '';
  } catch {
    throw new HttpError(403, 'webauthn_bad_client_data', 'clientDataJSON 不是 JSON');
  }
}

/** 断言校验的原因码 → HTTP：时效与绑定为 409，其余（签名、凭据、来源）为 403。 */
function assertionHttpError(e: AssertionError): HttpError {
  const conflict =
    e.code.startsWith('binding_') || ['expired', 'proposal_expired', 'expires_before_issue'].includes(e.code);
  return new HttpError(conflict ? 409 : 403, e.code, e.message);
}

/** 合规配置的 H 档：审批人公钥文件中的 WebAuthn 设置与该主体登记的凭据。 */
export function resolvePasskeys(
  approverKeys: (() => Keyring | null) | undefined,
  principal: string,
): { keys: Keyring; credentials: string[] } {
  const keys = approverKeys?.() ?? null;
  if (!keys?.rpId) {
    throw new HttpError(
      409,
      'webauthn_not_configured',
      '合规配置的 H 档审批需要通行密钥：approvals.approver_keys_file 没有配置，或其中没有 webauthn 设置',
    );
  }
  const credentials = [...keys.webauthn.entries()].filter(([, v]) => v.principal === principal).map(([id]) => id);
  if (!credentials.length) {
    throw new HttpError(
      409,
      'webauthn_no_credential',
      `${principal} 没有登记通行密钥（approver_keys_file 的 webauthn 条目）`,
    );
  }
  return { keys, credentials };
}

/**
 * 合规配置 H 档的通行密钥挑战（POST /v1/auth/webauthn/assertion-options）：
 * 挑战是 sha256(JCS(断言)) 的 base64url（ADR 0020 第 4 条），只能用一次，5 分钟内有效。
 */
export async function issueWebauthnChallenge(
  c: Queryable,
  proposalId: string,
  principalId: string,
  assertion: ApprovalAssertion,
  keys: Keyring,
  credentials: string[],
  now: Date,
): Promise<Record<string, unknown>> {
  const challenge = createHash('sha256').update(canonical(assertion)).digest('base64url');
  await c.query(
    'DELETE FROM server.webauthn_challenges WHERE proposal_id = $1 AND principal_id = $2 AND used_at IS NULL',
    [proposalId, principalId],
  );
  await c.query(
    `INSERT INTO server.webauthn_challenges (challenge, proposal_id, principal_id, assertion, created_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      challenge,
      proposalId,
      principalId,
      JSON.stringify(assertion),
      now,
      new Date(now.getTime() + WEBAUTHN_CHALLENGE_TTL_MS),
    ],
  );
  return {
    challenge,
    rpId: keys.rpId,
    timeout: WEBAUTHN_TIMEOUT_MS,
    userVerification: 'required',
    allowCredentials: credentials.map((cid) => ({ type: 'public-key', id: cid })),
  };
}

/**
 * 用通行密钥断言组成信封并按 gateway 同一套规则校验签名与绑定；成功后挑战作废。
 */
export async function verifyPasskeyEnvelope(
  c: Queryable,
  p: Proposal,
  principalId: string,
  keys: Keyring,
  cred: AssertionCredentialJson,
  now: Date,
): Promise<ApprovalEnvelope> {
  const challenge = clientChallenge(cred.response.clientDataJSON);
  const r = await c.query<{ assertion: ApprovalAssertion; expires_at: Date; used_at: Date | null }>(
    `SELECT assertion, expires_at, used_at FROM server.webauthn_challenges
      WHERE challenge = $1 AND proposal_id = $2 AND principal_id = $3 FOR UPDATE`,
    [challenge, p.proposal_id, principalId],
  );
  const ch = r.rows[0];
  if (!ch) {
    throw new HttpError(403, 'webauthn_challenge_unknown', '挑战不是为该审批人与提议签发的，或已被更新的挑战取代');
  }
  if (ch.used_at) {
    throw new HttpError(403, 'webauthn_challenge_used', '挑战已经用过');
  }
  if (now >= ch.expires_at) {
    throw new HttpError(403, 'webauthn_challenge_expired', '挑战已过期，重新请求 assertion-options');
  }
  const envelope: ApprovalEnvelope = {
    assertion: ch.assertion,
    proof: {
      type: 'webauthn',
      credential_id: cred.id,
      authenticator_data: cred.response.authenticatorData,
      client_data_json: cred.response.clientDataJSON,
      signature: cred.response.signature,
    },
  };
  try {
    verifyEnvelope(envelope, keys, { requireWebAuthnForH: true });
    checkBinding(
      ch.assertion,
      {
        proposal_id: p.proposal_id,
        action: p.action,
        params: p.params,
        target_uid: p.target.uid ?? '',
        cluster: p.cluster_id,
        incident_version: p.binding.incident_version,
        root_component: p.binding.root_component,
        evidence_fingerprint: p.binding.evidence_fingerprint,
        proposal_expires_at: null,
      },
      now,
      null,
    );
  } catch (e) {
    if (e instanceof AssertionError) {
      throw assertionHttpError(e);
    }
    throw e;
  }
  await c.query('UPDATE server.webauthn_challenges SET used_at = $2 WHERE challenge = $1', [challenge, now]);
  return envelope;
}

/** gitops_pr 的参数描述里追加 Refs（不超过目录的 8192 字符上限，已有时不重复） */
export function withRefs(params: Record<string, unknown>, ref: string): Record<string, unknown> {
  const line = `Refs ${ref}`;
  const body = typeof params.body === 'string' ? params.body : '';
  if (body.includes(line)) {
    return params;
  }
  const next = body ? `${body}\n\n${line}` : line;
  return next.length > 8192 ? params : { ...params, body: next };
}

export function bindingMatches(b: CurrentBinding, x: Proposal['binding']): boolean {
  return (
    b.state !== 'merged' &&
    x.incident_version === b.version &&
    x.root_component === b.rootComponent &&
    b.fingerprints.has(x.evidence_fingerprint)
  );
}
