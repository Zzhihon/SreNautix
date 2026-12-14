import { describe, expect, it } from 'vitest';
import { parseServerConfig } from '../../src/config/server.js';

describe('server 配置项 scheduler.recovery_retry_interval 与 recovery_max_attempts（ADR 0209）', () => {
  const minimal = (scheduler?: Record<string, unknown>) => ({
    cluster_id: 'c',
    profile: 'observe',
    public_url: 'https://sre.example.test',
    packs: { dirs: ['/packs'] },
    datasources: { prometheus: { url: 'http://prom:9090' } },
    callers: { tokens_file: '/tokens.yaml' },
    identity: { bindings_dir: '/bindings' },
    audit: { checkpoint_key_file: '/key' },
    notify: {},
    ...(scheduler ? { scheduler } : {}),
  });

  it('默认每 2 小时重试一次、单版本最多 12 次，支持覆盖与边界校验', () => {
    const def = parseServerConfig(minimal()).scheduler;
    expect(def.recovery_retry_interval).toBe('2h');
    expect(def.recovery_max_attempts).toBe(12);

    const custom = parseServerConfig(minimal({ recovery_retry_interval: '30m', recovery_max_attempts: 6 })).scheduler;
    expect(custom.recovery_retry_interval).toBe('30m');
    expect(custom.recovery_max_attempts).toBe(6);

    expect(() => parseServerConfig(minimal({ recovery_max_attempts: 0 }))).toThrow();
    expect(() => parseServerConfig(minimal({ recovery_max_attempts: 101 }))).toThrow();
    expect(() => parseServerConfig(minimal({ recovery_retry_interval: 'invalid' }))).toThrow();
  });
});
