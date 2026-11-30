import { z } from 'zod';
import { duration, path } from '../kernel/config-schema.js';

export const approvalsConfig = z
  .object({
    signing_key_file: path,
    key_id: z.string().min(1),
    assertion_ttl: duration.default('15m'),
    proposal_ttl: duration.default('2h'),
    proposal_ttl_cap: duration.default('24h'),
    h_reauth_max_age: duration.default('5m'),
    // 审批人公钥文件（contract/gateway/v1/approver-keys.schema.json，与 gateway 挂载的是同一份）：
    // 合规配置 H 档的通行密钥凭据与 WebAuthn 依赖方设置，每 60 秒重新加载
    approver_keys_file: path.optional(),
  })
  .strict();

export type ApprovalsConfig = z.infer<typeof approvalsConfig>;
