import { APIConnectionError, APIConnectionTimeoutError, APIError, APIUserAbortError } from 'openai';
import { EgressBlocked } from './egress.js';
import { StreamTimeout } from './stream.js';
import { LlmError, type LlmPhase, type LlmRequest, type Segment } from './types.js';

export class BudgetStop extends Error {
  override name = 'BudgetStop';
}

export class DeadlineStop extends Error {
  override name = 'DeadlineStop';
}

/** 阶段使用的模型档位：hypothesize 与 conclude 用大模型，其余用小模型；对应档位没有可用路由时用另一档 */
export function tierFor(phase: LlmPhase): 'small' | 'large' {
  return phase === 'hypothesize' || phase === 'conclude' ? 'large' : 'small';
}

/** 把 SDK 的错误归类；调用方中止原样返回中止原因 */
export function classifyError(e: unknown, routeId: string, signal: AbortSignal): unknown {
  if (e instanceof LlmError || e instanceof EgressBlocked) {
    return e;
  }
  if (e instanceof StreamTimeout) {
    return new LlmError('llm_timeout', null, `模型调用超时：${e.message}`, routeId);
  }
  if (e instanceof APIUserAbortError) {
    return signal.aborted ? signal.reason : e;
  }
  if (e instanceof APIConnectionTimeoutError) {
    return new LlmError('llm_timeout', null, '模型调用超时', routeId);
  }
  if (e instanceof APIConnectionError) {
    const cause = (e as { cause?: unknown }).cause;
    if (cause instanceof EgressBlocked) {
      return cause;
    }
    return new LlmError(
      'llm_network',
      null,
      `连接模型服务失败：${e.message}${cause instanceof Error ? `（${cause.message}）` : ''}`,
      routeId,
    );
  }
  if (e instanceof APIError) {
    return new LlmError(
      'llm_http',
      e.status ?? null,
      `模型服务返回 HTTP ${e.status ?? '?'}：${e.message}`.slice(0, 600),
      routeId,
    );
  }
  if (signal.aborted) {
    return signal.reason;
  }
  if (isNetworkError(e)) {
    const cause = (e as { cause?: unknown }).cause;
    return new LlmError(
      'llm_network',
      null,
      `模型服务的连接中断：${(e as Error).message}${cause instanceof Error ? `（${cause.message}）` : ''}`.slice(
        0,
        600,
      ),
      routeId,
    );
  }
  return e;
}

const NETWORK_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'UND_ERR_SOCKET',
  'UND_ERR_CLOSED',
  'UND_ERR_ABORTED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

/** fetch 与套接字层的网络错误（本身或 cause 链上带网络错误码，或 undici 的 terminated / fetch failed） */
export function isNetworkError(e: unknown): boolean {
  for (let x: unknown = e, i = 0; x instanceof Error && i < 5; x = (x as { cause?: unknown }).cause, i++) {
    const code = (x as { code?: unknown }).code;
    if (typeof code === 'string' && NETWORK_CODES.has(code)) {
      return true;
    }
    if (x instanceof TypeError && (x.message === 'terminated' || x.message === 'fetch failed')) {
      return true;
    }
  }
  return false;
}

/** 找到 rank 最小的可裁剪片段，换成更短的片段或去掉；没有可裁剪的片段时返回 null */
export function trimOnce(req: LlmRequest): { request: LlmRequest; label: string } | null {
  let best: { item: number; seg: number; rank: number } | null = null;
  req.items.forEach((it, ii) => {
    if (it.type !== 'system' && it.type !== 'user') {
      return;
    }
    it.segments.forEach((sg, si) => {
      if (sg.trim && (best === null || sg.trim.rank < best.rank)) {
        best = { item: ii, seg: si, rank: sg.trim.rank };
      }
    });
  });
  if (best === null) {
    return null;
  }
  const { item, seg } = best as { item: number; seg: number };
  const target = req.items[item] as Extract<LlmRequest['items'][number], { segments: Segment[] }>;
  const old = target.segments[seg] as Segment;
  const next = (old.trim as NonNullable<Segment['trim']>).next();
  const segments = [...target.segments];
  if (next) {
    segments[seg] = next;
  } else {
    segments.splice(seg, 1);
  }
  const items = [...req.items];
  items[item] = { ...target, segments };
  return { request: { ...req, items }, label: (old.trim as NonNullable<Segment['trim']>).label };
}

export function trimNote(routeId: string, trimmed: readonly string[]): string {
  return `为放进路由 ${routeId} 的上下文窗口与输入预算，提示词裁掉了：${trimmed.join('；')}`;
}
