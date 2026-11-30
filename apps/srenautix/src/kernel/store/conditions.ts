import type { Condition } from '@srenautix/contract';
import type pg from 'pg';
import { logger } from '../log.js';
import type { BaseMetrics } from '../metrics.js';
import { appendEvents } from './outbox.js';
import { tx } from './pool.js';

export const SCHEMA_VERSION = '2.4.0';

export interface Observed {
  type: Condition['type'];
  subject: string | null;
  active: boolean;
  reason: string;
  message: string;
}

const key = (o: { type: string; subject: string | null }) => `${o.type}\0${o.subject ?? ''}`;

/**
 * 带类型的状态条件（DESIGN §12.4）：每个角色发布自己观察到的条件。状态变化时写入 server.conditions、
 * 发布 condition.changed，并在 condition_spans 中开一段或关闭（收件箱的盲区色带）。
 */
export class ConditionPublisher {
  private last = new Map<string, Observed>();
  private seeded = false;

  constructor(
    private readonly pool: pg.Pool,
    private readonly role: Condition['role'],
    private readonly clusterId: string,
    private readonly metrics: BaseMetrics,
  ) {}

  /**
   * 一轮观察的全部条件；本轮没有列出、上一轮成立的条件视为已恢复。第一轮的“上一轮”取库里这个角色仍成立的条件：
   * 重启或换主实例之后，上一个进程留下、本轮不再观察到的条件（例如已经能加载的包的 PackLoadFailed）也会恢复，
   * 不会一直留在状态条上。
   */
  async publish(observed: Observed[]): Promise<void> {
    if (!this.seeded) {
      const r = await this.pool.query<{ type: Condition['type']; subject: string; reason: string; message: string }>(
        `SELECT type, subject, reason, message FROM server.conditions
          WHERE role = $1 AND cluster_id = $2 AND status = 'true'`,
        [this.role, this.clusterId],
      );
      for (const x of r.rows) {
        const o: Observed = {
          type: x.type,
          subject: x.subject || null,
          active: true,
          reason: x.reason,
          message: x.message,
        };
        this.last.set(key(o), o);
      }
      this.seeded = true;
    }
    const now = new Map(observed.map((o) => [key(o), o]));
    for (const [k, prev] of this.last) {
      if (!now.has(k) && prev.active) {
        now.set(k, { ...prev, active: false, reason: 'Resolved', message: '' });
      }
    }
    const changed = [...now.values()].filter((o) => {
      const p = this.last.get(key(o));
      return !p || p.active !== o.active || p.reason !== o.reason;
    });
    for (const o of now.values()) {
      this.metrics.condition.set(
        { role: this.role, type: o.type },
        [...now.values()].some((x) => x.type === o.type && x.active) ? 1 : 0,
      );
    }
    if (!changed.length) {
      this.last = now;
      return;
    }
    await tx(this.pool, async (c) => {
      for (const o of changed) {
        const r = await c.query<{ since: Date }>(
          `INSERT INTO server.conditions (role, cluster_id, type, subject, status, reason, message, since, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, now(), now())
           ON CONFLICT (role, cluster_id, type, subject) DO UPDATE SET status = excluded.status, reason = excluded.reason,
             message = excluded.message, updated_at = now(),
             since = CASE WHEN server.conditions.status = excluded.status THEN server.conditions.since ELSE now() END
           RETURNING since`,
          [this.role, this.clusterId, o.type, o.subject ?? '', o.active ? 'true' : 'false', o.reason, o.message],
        );
        const since = (r.rows[0] as { since: Date }).since;
        if (o.active) {
          await c.query(
            `INSERT INTO server.condition_spans (role, cluster_id, type, subject, reason, started_at)
             SELECT $1, $2, $3, $4, $5, $6 WHERE NOT EXISTS (
               SELECT 1 FROM server.condition_spans WHERE role = $1 AND cluster_id = $2 AND type = $3 AND subject = $4 AND ended_at IS NULL)`,
            [this.role, this.clusterId, o.type, o.subject ?? '', o.reason, since],
          );
        } else {
          await c.query(
            'UPDATE server.condition_spans SET ended_at = now() WHERE role = $1 AND cluster_id = $2 AND type = $3 AND subject = $4 AND ended_at IS NULL',
            [this.role, this.clusterId, o.type, o.subject ?? ''],
          );
        }
        const payload: Condition = {
          type: o.type,
          status: o.active ? 'true' : 'false',
          role: this.role,
          cluster_id: this.clusterId,
          subject: o.subject,
          reason: o.reason,
          message: o.message,
          since: since.toISOString(),
        };
        await appendEvents(c, 'server', 'server', SCHEMA_VERSION, [
          { type: 'condition.changed', clusterId: this.clusterId, payload },
        ]);
      }
    });
    for (const o of changed) {
      logger.info(o.active ? '状态条件成立' : '状态条件恢复', { type: o.type, subject: o.subject, reason: o.reason });
    }
    this.last = now;
  }
}
