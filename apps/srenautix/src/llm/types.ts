import type { ModelRoute } from '@srenautix/contract';

// 模型层的内部类型：三种协议（OpenAI Responses、OpenAI 兼容的 Chat Completions、Anthropic Messages）共用的消息模型、请求与回合

/**
 * 出境数据类别（研判清单 EgressEntry.categories）。sql（规范化语句文本）与 code（业务代码片段）只来自主动优化
 * （ADR 0146 §3.6），只在 llm.egress.categories 列出时出境
 */
export type EgressCategory =
  'metrics' | 'logs' | 'traces' | 'events' | 'topology' | 'changes' | 'alerts' | 'knowledge' | 'sql' | 'code';

export const EGRESS_CATEGORIES: readonly EgressCategory[] = [
  'metrics',
  'logs',
  'traces',
  'events',
  'topology',
  'changes',
  'alerts',
  'knowledge',
  'sql',
  'code',
];

/** 没有配置 llm.egress.categories 时允许出境的类别：事件研判一直使用的类别，不含 sql 与 code */
export const DEFAULT_EGRESS_CATEGORIES: readonly EgressCategory[] = [
  'metrics',
  'logs',
  'traces',
  'events',
  'topology',
  'changes',
  'alerts',
  'knowledge',
];

/**
 * 一段提示词文本及其携带的数据类别；固定指令没有类别。
 * egress 来自卡片级出境控制：allow 原样出站，redact 出站前脱敏；never 的内容不会成为片段。
 */
export interface Segment {
  text: string;
  categories: readonly EgressCategory[];
  egress: 'allow' | 'redact';
  /** 超出路由窗口或预算时如何裁剪这一段（ADR 0099）；没有时不裁剪 */
  trim?: SegmentTrim;
}

/** 片段的裁剪方式：按 rank 从小到大逐步裁剪，每一步换成 next() 给出的更短片段，null 表示整段去掉 */
export interface SegmentTrim {
  rank: number;
  /** 写进运行详情的说明，例如"参考案例 3 条" */
  label: string;
  next(): Segment | null;
}

export type Item =
  | { type: 'system'; segments: Segment[] }
  | { type: 'user'; segments: Segment[] }
  | { type: 'assistant'; text: string }
  | { type: 'tool_call'; callId: string; name: string; arguments: string }
  | { type: 'tool_result'; callId: string; output: Segment };

export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface OutputFormat {
  name: string;
  /** 发给模型的可移植 schema（已替换动态枚举、去掉子集之外的关键字） */
  schema: Record<string, unknown>;
}

/** 路由的协议，取值以契约 ModelRoute.api 为准 */
export type LlmApi = ModelRoute['api'];

export interface LlmRequest {
  items: Item[];
  tools?: ToolSpec[];
  toolChoice?: 'auto' | 'none' | 'required';
  /** 结构化输出；路由的方言档案决定用严格 json_schema 还是 json_object 加提示词中的 schema */
  output?: OutputFormat;
  maxOutputTokens: number;
  /** 采样参数，写入研判清单 */
  temperature?: number;
  seed?: number;
}

export interface ToolCallRequest {
  callId: string;
  name: string;
  arguments: string;
}

export interface TurnUsage {
  input: number;
  cachedInput: number;
  output: number;
  reasoning: number;
}

/** 一次模型调用的结果 */
export interface LlmTurn {
  /** 最终输出文本；推理内容不在这里 */
  text: string | null;
  /** 推理通道中的内容（只保存长度，不约束内容） */
  reasoningChars: number;
  refusal: string | null;
  toolCalls: ToolCallRequest[];
  /** 输出因长度上限、内容过滤等原因不完整 */
  incomplete: string | null;
  usage: TurnUsage;
  /** 服务方返回的模型 ID 与系统指纹，用于漂移检测 */
  responseModel: string | null;
  systemFingerprint: string | null;
}

export type LlmErrorKind =
  | 'llm_http'
  | 'llm_timeout'
  | 'llm_network'
  | 'llm_output_invalid'
  | 'llm_breaker_open'
  | 'llm_budget'
  | 'llm_egress_blocked';

export class LlmError extends Error {
  override name = 'LlmError';
  constructor(
    readonly kind: LlmErrorKind,
    readonly httpStatus: number | null,
    message: string,
    readonly routeId: string | null,
  ) {
    super(message);
  }

  /**
   * 服务方拒绝的是这条路由，换一个请求也不会成功：
   * - balance：402，或正文写明余额、额度不足的 403；
   * - model：403 正文写明密钥不能用这个模型，或模型当前没有供给。
   * 其他 403（例如内容审核）只针对这一次请求，返回 null。
   */
  get routeRejection(): 'balance' | 'model' | null {
    if (this.kind !== 'llm_http') {
      return null;
    }
    if (this.httpStatus === 402) {
      return 'balance';
    }
    if (this.httpStatus !== 403) {
      return null;
    }
    if (/余额不足|额度不足|insufficient[ _-]+(?:balance|quota|credit)/i.test(this.message)) {
      return 'balance';
    }
    return /没有可用的供给|不能使用所请求的模型|no supply is available|can['’]t use the requested model|not have access to (?:this |the )?model/i.test(
      this.message,
    )
      ? 'model'
      : null;
  }

  /** 网络错误、超时、408 / 429 / 5xx 计入滑动失败窗口。 */
  get countsAsFailure(): boolean {
    if (this.kind === 'llm_timeout' || this.kind === 'llm_network') {
      return true;
    }
    if (this.kind !== 'llm_http') {
      return false;
    }
    const s = this.httpStatus;
    return s === null || s === 408 || s === 429 || s >= 500;
  }
}

/** 研判阶段（研判清单 RouteUse.phase） */
export type LlmPhase = 'hypothesize' | 'conclude' | 'compress' | 'still_consistent' | 'repair';
