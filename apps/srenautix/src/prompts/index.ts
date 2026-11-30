import { createHash } from 'node:crypto';
import { en } from './en.js';
import type { Language, PromptSet } from './types.js';
import { zh } from './zh.js';

export type { Language, PromptSet } from './types.js';

export const PROMPTS: Readonly<Record<Language, PromptSet>> = { zh, en };

/** 提示词模板的哈希，按阶段写入研判清单的 prompt_hashes */
export function promptHash(language: Language, step: keyof PromptSet): string {
  const p = PROMPTS[language];
  return `sha256:${createHash('sha256').update(`${p.system}\0${p[step]}`).digest('hex')}`;
}
