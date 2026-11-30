# 0213 中心应用的严格单向分层 DAG 与模块自治边界

状态：已采纳

## 背景

随着中心应用（`apps/srenautix/src`）演进出 29 个模块与三个运行角色（`server`、`worker`、`mcp`），代码库逐步积累了四类结构性熵增：

1. **跨模块循环依赖**：25 个业务与边界模块缠结在同一个强连通分量中，存在 15 对双向互引模块与 6 条文件级循环依赖（例如 `incident ↔ console-bff`、`incident ↔ proposals`、`notify ↔ channels`、`llm ↔ research`、`roles ↔ console-bff`）。单个模块难以在隔离上下文中独立理解或修改。
2. **无边界杂物目录与底座漂移**：`shared` 目录混放了通用时长解析、提案目标绑定与 GitHub 仓库代码缓存；脱敏、Markdown 转义、统一 diff 校验、OpenAPI 请求体校验、指标与状态条件分散在不同业务模块，导致低层模块反向引用高层模块。
3. **配置与组装集中膨胀**：`apps/srenautix/src/config/server.ts` 集中定义了大部分模块的 schema，`apps/srenautix/src/roles/server.ts` 堆积了 1,470 余行跨领域构造、SQL 查询与后台循环细节；`console-bff` 内嵌了事件摘要、子图裁剪与时间线拼装等核心领域读模型。
4. **巨型单文件冲突热点**：`notify/compose.ts`（2,240 余行）、`proposals/service.ts`、`stage-a/pack-evidence.ts`、`llm/session.ts` 与 `packages/ui/src/domain/Subgraph.tsx` 将多组正交职责塞入单文件，多 Agent 并行改动极易产生合并冲突。

## 决定

在不修改外部 OpenAPI / JSON Schema 契约（`contract/`）、安全不变量、PostgreSQL 迁移历史（ADR 0176）与 Helm 配置语义的前提下，确立全仓严格单向分层架构并用自动化测试固化：

### 1. 中心应用 16 层严格单向 DAG（`apps/srenautix/test/unit/architecture-boundaries.test.ts`）

消除全部模块级与文件级循环依赖，删除无边界的 `shared` 目录，将 `apps/srenautix/src` 下的所有目录与入口显式划分为 L0–L15 单向层级（高层只允许导入更低层 `MODULE_LAYERS[from] > MODULE_LAYERS[to]`，禁止同层互引与反向依赖）：

- **L0 底座与提示词**：`kernel`（日志、指标、HTTP、选主、PostgreSQL 连接池与迁移、outbox、脱敏、补丁解析、OpenAPI 校验、状态条件发布）、`prompts`。
- **L1 基础原语与独立适配器**：`alerts`、`events`、`identity`、`llm`、`mcp`、`optimize`（退役兼容迁移与配置）、`tools`。
- **L2–L4 接入、拓扑、事件引擎与准入提案**：`ingest`、`topology` → `detectors`、`incident` → `export`、`proposals`、`scheduler`。
- **L5–L6 外部集成与技能**：`github` → `changes`、`skills`。
- **L7–L10 研判、自愈与通知编排**：`stage-a` → `research` → `knowledge`、`remediation` → `notify`。
- **L11–L12 渠道渲染、总配置与边界适配器**：`channels`、`config` → `api`、`audit`、`console-bff`、`eval`。
- **L13–L15 角色组装与 CLI 入口**：`roles` → `commands.ts` → `main.ts`。

### 2. 模块配置自治、领域读模型归位与 `wire.ts` 组装下沉

- **配置自治**：每个业务模块在各自的 `config.ts` 中定义 zod 配置段（`identity`、`ingest`、`topology`、`incident`、`stage-a`、`scheduler`、`proposals`、`github`、`remediation`、`changes`、`detectors`、`skills`、`optimize`、`notify`）；`apps/srenautix/src/config/server.ts` 只负责顶层组装、历史配置兼容升级（`upgradeRaw`）与跨模块约束校验。
- **读模型归位**：事件筛选与游标（`incident/filters.ts`）、根因子图构建（`incident/subgraph.ts`）、收件箱摘要与头条（`incident/summaries.ts`）、事件全链路时间线（`incident/timeline.ts`）全部归位到 `incident` 模块；`console-bff` 按职责拆分为 `routes-incidents.ts`、`routes-system.ts`、`routes-governance.ts`、`routes-topology.ts`、`routes-ontology.ts`、`routes-alerts.ts`、`routes-eval.ts` 薄路由层。
- **角色组装下沉**：各领域的实例构造与后台循环下沉至本模块的 `wire.ts`（`identity/wire.ts`、`ingest/wire.ts`、`changes/wire.ts`、`github/wire.ts`、`remediation/wire.ts`、`channels/wire.ts`、`detectors/wire.ts`）与 `roles/server-conditions.ts`，`roles/server.ts` 保持为清晰的线性装配清单。

### 3. 高频大文件正交拆分与门禁固化

- 将 `notify/compose.ts` 按职责拆分为双语词典（`compose-i18n.ts`）、富文本与指标测量格式（`compose-format.ts`）、拓扑与变更叙述（`compose-topology.ts`）、证据链与结论阶梯渲染（`compose-evidence.ts`）及主编排入口（`compose.ts`）。
- 将领域包规则求值拆至 `stage-a/pack-rules.ts`，WebAuthn 通行密钥审批拆至 `proposals/webauthn.ts`，模型错误归类与提示词裁剪拆至 `llm/errors.ts`，子图节点与侧栏拆至 `packages/ui/src/domain/SubgraphNodes.tsx` 与 `SubgraphPanels.tsx`。
- 在 `eslint.config.js` 中禁止业务模块反向导入 `roles`、`api`、`console-bff`、`mcp`、`eval`、`audit` 与 `config`，并在 `apps/srenautix/test/unit/architecture-boundaries.test.ts` 中用 TypeScript 词法分析器与 Tarjan 算法对全仓模块分层、禁止 `shared`/`utils` 杂物目录、全仓 TS 包文件级零环以及 Workspace 包级单向依赖做常驻单测校验。

## 结果

- 全仓模块级强连通分量（SCC）从 2 个（含 25 节点巨型环）降为 0，双向耦合模块对从 15 对降为 0，全仓 TypeScript 文件级循环依赖从 6 条降为 0。
- 新增功能、配置项、路由或修复逻辑具备唯一明确的模块归属，不同 Agent 可在互不干扰的模块与文件粒度上安全并行开发，任何破坏分层方向或引入环路的改动都会在 `pnpm lint` 与单测阶段被立即拦截。
