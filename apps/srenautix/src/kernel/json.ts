import canonicalize from 'canonicalize';
import { visit } from 'jsonc-parser';

/** JSON 规范化错误（重复键或无法按 RFC 8785 JCS 序列化的值）。 */
export class JsonCanonError extends Error {
  override name = 'JsonCanonError';
}

/** RFC 8785 JCS 规范化字符串。 */
export function canonical(v: unknown): string {
  const s = canonicalize(v);
  if (s === undefined) {
    throw new JsonCanonError('无法规范化的值');
  }
  return s;
}

/** 从 JSON 文本按 RFC 8785 规范化；出现重复键时抛出 JsonCanonError。 */
export function canonicalText(text: string): string {
  const stack: Array<Set<string>> = [];
  let dup: string | null = null;
  visit(text, {
    onObjectBegin: () => {
      stack.push(new Set());
    },
    onObjectEnd: () => {
      stack.pop();
    },
    onObjectProperty: (name) => {
      const top = stack[stack.length - 1] as Set<string>;
      if (top.has(name)) {
        dup = name;
      }
      top.add(name);
    },
  });
  if (dup !== null) {
    throw new JsonCanonError(`JSON 中有重复的键 ${dup}`);
  }
  return canonical(JSON.parse(text));
}
