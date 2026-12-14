# 0209 模型与额度耗尽事件按冷却间隔定期补研判

状态：已采纳

## 背景

`Scheduler.recoverModelFailures` 原本用于在模型恢复后为未恢复事件补跑阶段 B（触发原因 `model_recovered`），但在线上连续出现账户余额不足（HTTP 402）或当日预算耗尽时，暴露了四处结构性缺口：

1. **5 分钟烧光唯一一次重试后永久锁死**：`server.ts` 每 5 分钟巡检一次，而 `server.research_queue` 对 `(incident_id, incident_version, reason)` 施加表级唯一约束。账户欠费期间，事件首次失败 5 分钟后立刻触发唯一一次 `model_recovered` 并再次 402 失败，此后即使几小时后充值或切换路由，该版本也永不再补研判。
2. **遗漏 worker 侧的日/兜底预算耗尽与熔断**：筛选条件排除了所有 `budget_exhausted`（原意是跳过「单次研判输入超 `per_research_input_tokens`」的确定性失败），把 worker 侧 `dailyGate` 日上限与 `last_resort` 日上限耗尽以及 `breaker_open` 一并漏掉。
3. **跨 UTC 零点预算上报死锁**：`WorkerService` 仅在单次研判任务结束后调用 `reportBudget()`。当日预算用满导致新任务全部在 server 侧被跳过后，跨过 UTC 00:00 若没有新的 critical 任务，server 的 `budgetRatio` 会停留在 `>= 1.0`，次日无法自动解锁补研判。
4. **0-token 失败运行挤占每事件上限**：`max_runs_per_incident` 统计窗口内 `state IN ('leased', 'done')` 的队列记录，将因 `model_unavailable`、`breaker_open` 或日预算耗尽未产出结论的运行一并计入，失败两次即触发 `capped`，阻塞 6 小时内的恢复重试。

## 决定

1. **按单事件冷却间隔定期重试**：
   - `scheduler` 新增配置 `recovery_retry_interval`（默认 `2h`）与 `recovery_max_attempts`（默认 `12`，即同一事件版本最多补研判 12 次 / 约 24 小时），支持经 Helm `roles.server.config.scheduler` 覆盖。
   - 后台巡检循环按 `min(5m, recovery_retry_interval)` 运行，单事件按其最近一次研判或队列记录的时间距今是否满 `recovery_retry_interval` 判定是否到期；只覆盖仍在触发中（`state = 'firing'`）的 `critical` 与 `warning` 事件。
2. **放宽 `model_recovered` 的唯一约束（遵循 ADR 0176）**：
   - 扩展迁移 `incident/14` 移除表级 `UNIQUE (incident_id, incident_version, reason)`，改为两个部分唯一索引：常规原因保持 `(incident_id, incident_version, reason)` 唯一；`model_recovered` 仅在活跃态（`state IN ('queued', 'leased')`）互斥。`admitIn` 同步放宽 `model_recovered` 的判重查询，N-1 版本通过 `SELECT` 判重，滚动升级完全兼容。
3. **精准识别日/兜底预算耗尽并豁免每事件配额计数**：
   - 补研判范围补齐 `breaker_open` 与 worker 侧日/兜底预算耗尽（错误消息前缀「当日模型 token」或「兜底路由当日」），继续排除单次研判输入超限（「本次研判已用输入」）。
   - `max_runs_per_incident` 计数排除已镜像为 `model_unavailable`、`breaker_open` 或日/兜底预算耗尽的无结论运行；`completed`、`invalid_output` 等实际消耗模型的运行照常计入。
4. **worker 定期上报当日预算比例**：
   - `WorkerService.run()` 与 `reportRoutes()` 同样每 60 秒调用一次 `reportBudgetPeriodic()`（出错记警告不中断循环），确保 server 重启或跨 UTC 零点后 1 分钟内刷新 `budgetRatio`。

## 考虑过的方案

- **把巡检循环本身改为每 2 小时跑一次**：实现略少几行，但服务重启会重置计时，不同时间失败的事件会集中涌入，且单轮 `limit = 5` 时积压事件要等数个 2 小时才能排空。按单事件时间戳做 2 小时冷却、后台每 5 分钟巡检一次更平滑且抗重启。
- **把已恢复（`resolved`）事件也纳入自动补研判**：有助于事后复盘，但在额度恢复瞬间会集中消耗预算补跑已自愈事件；本期保持仅对活跃 `firing` 事件自动重试，历史已恢复事件继续由人工按需触发。

## 结果

- 不修改 OpenAPI 与 JSON Schema 契约（继续复用 `reason: model_recovered`）。
- 单元测试覆盖 `scheduler.recovery_retry_interval` / `recovery_max_attempts` 配置解析、Helm 透传及 worker 周期预算上报；集成测试在真实 PostgreSQL 上验证 2 小时冷却、同版本多次重试、配额计数豁免、重试次数上限以及日预算耗尽与单次超限的区分。
