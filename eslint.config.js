import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/.scratch/**',
      '**/src/generated/**',
      // integration-sdk 构建时从 Go 工具链复制的 wasm 运行胶水
      'packages/integration-sdk/wasm/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message: '使用字面量联合类型，便于与 JSON Schema 契约互通',
        },
      ],
    },
  },
  // 最底层（apps/srenautix/src/kernel 与 prompts）不能导入自身之外的任何模块，否则业务模块与底座会互相依赖
  {
    files: ['apps/srenautix/src/kernel/*.ts', 'apps/srenautix/src/prompts/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['../*'], message: '底座模块（kernel/prompts）不能导入外部模块' }] },
      ],
    },
  },
  {
    files: ['apps/srenautix/src/kernel/*/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['../../*'], message: '内核不能导入内核之外的模块（apps/srenautix/src/kernel）' }] },
      ],
    },
  },
  // 业务与配置模块不能反向导入角色组装（roles）、边界路由（api/console-bff/mcp）、离线评测/审计入口（eval/audit）或进程入口
  {
    files: ['apps/srenautix/src/**/*.ts'],
    ignores: ['apps/srenautix/src/roles/**', 'apps/srenautix/src/commands.ts', 'apps/srenautix/src/main.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '../roles/*',
                '../../roles/*',
                '../api/*',
                '../../api/*',
                '../console-bff/*',
                '../../console-bff/*',
                '../mcp/*',
                '../../mcp/*',
                '../eval/*',
                '../../eval/*',
                '../audit/*',
                '../../audit/*',
                '../commands.js',
                '../../commands.js',
                '../main.js',
                '../../main.js',
              ],
              message: '业务与配置模块不能反向导入角色组装、边界适配器或 CLI 入口',
            },
          ],
        },
      ],
    },
  },
  // 各业务模块各自维护 <module>/config.ts，禁止反向导入总配置组装层 apps/srenautix/src/config/*
  {
    files: ['apps/srenautix/src/**/*.ts'],
    ignores: [
      'apps/srenautix/src/config/**',
      'apps/srenautix/src/roles/**',
      'apps/srenautix/src/console-bff/**',
      'apps/srenautix/src/audit/**',
      'apps/srenautix/src/commands.ts',
      'apps/srenautix/src/main.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../config/*', '../../config/*'],
              message: '业务模块不得反向导入总配置组装层（config/*），请在本模块 config.ts 定义配置段',
            },
          ],
        },
      ],
    },
  },
);
