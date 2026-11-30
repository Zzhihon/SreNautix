import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
const APP_SRC = join(REPO_ROOT, 'apps/srenautix/src');

/**
 * 中心应用（apps/srenautix/src）的显式单向分层表：
 * 高层只能导入更低层（MODULE_LAYERS[from] > MODULE_LAYERS[to]），同层互引与跨层回指一律禁止。
 * 新增模块必须在此显式落位，禁止引入 shared / common / utils 等无边界目录。
 */
export const MODULE_LAYERS: Readonly<Record<string, number>> = {
  // L0：零业务耦合的底座与提示词文本
  kernel: 0,
  prompts: 0,

  // L1：基础领域原语与独立适配器
  alerts: 1,
  events: 1,
  identity: 1,
  llm: 1,
  mcp: 1,
  optimize: 1,
  tools: 1,

  // L2：接入与拓扑底座
  ingest: 2,
  topology: 2,

  // L3：状态检测与事件引擎
  detectors: 3,
  incident: 3,

  // L4：提案、准入调度与导出
  export: 4,
  proposals: 4,
  scheduler: 4,

  // L5：GitHub 集成
  github: 5,

  // L6：外部变更源与技能执行
  changes: 6,
  skills: 6,

  // L7：阶段 A 确定性证据与规则推导
  'stage-a': 7,

  // L8：阶段 B 模型调查引擎
  research: 8,

  // L9：自愈补丁与经验沉淀
  knowledge: 9,
  remediation: 9,

  // L10：通知编排
  notify: 10,

  // L11：外部渠道渲染与总配置组装
  channels: 11,
  config: 11,

  // L12：HTTP 边界路由、控制台 BFF、离线评测与审计校验
  api: 12,
  audit: 12,
  'console-bff': 12,
  eval: 12,

  // L13：进程角色组装
  roles: 13,

  // L14–L15：CLI 子命令与总入口
  'commands.ts': 14,
  'main.ts': 15,
};

const FORBIDDEN_GRAB_BAGS = new Set(['shared', 'common', 'utils', 'util', 'helpers', 'misc']);

const PACKAGE_LAYERS: Readonly<Record<string, number>> = {
  '@srenautix/contract': 0,
  '@srenautix/integration-sdk': 1,
  '@srenautix/ui': 1,
  '@srenautix/packs-sdk': 2,
  '@srenautix/core': 3,
  '@srenautix/app': 4,
  '@srenautix/console': 4,
  '@srenautix/grafana-app': 4,
};

function walkTsFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'generated') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

function resolveRelativeTs(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null;
  const base = resolve(dirname(fromFile), specifier);
  if (base.endsWith('.js')) {
    const tsCand = `${base.slice(0, -3)}.ts`;
    if (existsSync(tsCand)) return tsCand;
    const tsxCand = `${base.slice(0, -3)}.tsx`;
    if (existsSync(tsxCand)) return tsxCand;
  }
  for (const suffix of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    const cand = `${base}${suffix}`;
    if (existsSync(cand) && statSync(cand).isFile()) return cand;
  }
  return null;
}

function localImportsOf(file: string, rootDir: string): string[] {
  const src = readFileSync(file, 'utf8');
  const info = ts.preProcessFile(src, true, true);
  const targets: string[] = [];
  for (const ref of info.importedFiles) {
    const resolved = resolveRelativeTs(file, ref.fileName);
    if (resolved && resolved.startsWith(rootDir)) {
      targets.push(resolved);
    }
  }
  return targets;
}

function findCycles(nodes: readonly string[], edges: ReadonlyMap<string, readonly string[]>): string[][] {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  function strongConnect(v: string): void {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of edges.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      while (true) {
        const w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
        if (w === v) break;
      }
      if (scc.length > 1 || (scc.length === 1 && (edges.get(v) ?? []).includes(v))) {
        cycles.push(scc.sort());
      }
    }
  }

  for (const n of nodes) {
    if (!indices.has(n)) strongConnect(n);
  }
  return cycles;
}

describe('architecture boundaries', () => {
  it('assigns every apps/srenautix/src top-level entry an explicit layer and forbids grab-bag directories', () => {
    const entries = readdirSync(APP_SRC).filter((name) => !name.startsWith('.'));
    for (const name of entries) {
      expect(FORBIDDEN_GRAB_BAGS.has(name), `禁止创建无边界杂物目录: ${name}`).toBe(false);
      expect(name in MODULE_LAYERS, `apps/srenautix/src/${name} 必须在 MODULE_LAYERS 中显式声明分层`).toBe(true);
    }
    for (const declared of Object.keys(MODULE_LAYERS)) {
      expect(entries.includes(declared), `MODULE_LAYERS 中存在已删除条目: ${declared}`).toBe(true);
    }
  });

  it('enforces strict downward module DAG across apps/srenautix/src (zero module cycles or upward/peer imports)', () => {
    const files = walkTsFiles(APP_SRC);
    const violations: string[] = [];

    for (const file of files) {
      const relFrom = relative(APP_SRC, file);
      const modFrom = relFrom.split(sep)[0]!;
      const layerFrom = MODULE_LAYERS[modFrom];

      for (const target of localImportsOf(file, APP_SRC)) {
        const relTo = relative(APP_SRC, target);
        const modTo = relTo.split(sep)[0]!;
        if (modFrom === modTo) continue;
        const layerTo = MODULE_LAYERS[modTo];
        if (layerFrom === undefined || layerTo === undefined || layerFrom <= layerTo) {
          violations.push(`[L${layerFrom} -> L${layerTo}] ${modFrom} -> ${modTo} (${relFrom} -> ${relTo})`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('maintains zero file-level import cycles across all TypeScript source packages', () => {
    const roots = [
      'apps/srenautix/src',
      'packages/core/src',
      'packages/packs-sdk/src',
      'packages/integration-sdk/src',
      'packages/ui/src',
      'web/console/src',
      'plugins/grafana-app/src',
    ];

    const allCycles: Array<{ root: string; cycle: string[] }> = [];
    for (const relRoot of roots) {
      const absRoot = join(REPO_ROOT, relRoot);
      const files = walkTsFiles(absRoot);
      const nodes = files.map((f) => relative(absRoot, f));
      const edges = new Map<string, string[]>();
      for (const f of files) {
        const from = relative(absRoot, f);
        edges.set(
          from,
          localImportsOf(f, absRoot).map((t) => relative(absRoot, t)),
        );
      }
      for (const cycle of findCycles(nodes, edges)) {
        allCycles.push({ root: relRoot, cycle });
      }
    }

    expect(allCycles).toEqual([]);
  });

  it('enforces strict downward workspace package dependencies', () => {
    const packageJsonPaths = [
      'packages/contract/package.json',
      'packages/integration-sdk/package.json',
      'packages/ui/package.json',
      'packages/packs-sdk/package.json',
      'packages/core/package.json',
      'apps/srenautix/package.json',
      'web/console/package.json',
      'plugins/grafana-app/package.json',
    ];
    const violations: string[] = [];

    for (const relPkg of packageJsonPaths) {
      const pkg = JSON.parse(readFileSync(join(REPO_ROOT, relPkg), 'utf8')) as {
        name: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const fromLayer = PACKAGE_LAYERS[pkg.name];
      expect(fromLayer, `未知包 ${pkg.name}`).toBeDefined();
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      for (const dep of Object.keys(deps)) {
        if (!dep.startsWith('@srenautix/')) continue;
        const toLayer = PACKAGE_LAYERS[dep];
        if (toLayer === undefined || fromLayer! <= toLayer) {
          violations.push(`[P${fromLayer} -> P${toLayer}] ${pkg.name} -> ${dep}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
