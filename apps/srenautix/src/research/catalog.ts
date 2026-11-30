// 区分性检查的目录（事件研判与主动优化共用，ADR 0146 §2.7）

export type { CheckTemplate } from '../stage-a/card-checks.js';

/** 区分性检查可用的只读工具 */
export interface CheckTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}
