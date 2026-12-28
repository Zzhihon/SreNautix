# 0217 同一系列在不同版本上反复发生时判为疑似版本回归

状态：已采纳

本 ADR 修改 [0162](0162-disposition-act-on-declared-components.md) 的研判处置（疑似版本回归时 act 改为 escalate）与 [0211](0211-chat-brief-root-symptom-impact.md) 的结论块（增加复发行）。

## 背景

参考部署（CCHP）2026-12-25 的 gateway 内存泄漏：CCHP #2677 引入的泄漏从 12-24 19:50 的 `canary-4b57ddfd83a5` 起，到 12-25 11:15 第一次按内存拒载，期间按约 34 分钟一次连续发布了 21 个泄漏版本。每次发布换掉全部 gateway Pod，存活堆从零开始，单看任何一个版本都不像泄漏。

SreNautix 看见了这个信号。08:58 `CCHPGatewayHeapNearMemoryLimit` 第一次触发，事件 issue 是 CCH-HQ/cchp-k8s-ops#1010；之后一小时里同一告警恢复又复发，跨 `canary-88c54c94dc59`、`canary-b60486ff77b7`、`canary-5d363817db6a` 三个版本。按 ADR 0184 这些复发都回到同一个事件，但每一轮研判只看当前这一次：根因归到“等待上游期间缓存的在途请求体”，处置是“建议处理”。消息里没有任何地方说明这个症状已经跨版本出现过几次。同一份证据里请求体预算 held 最高 271MB，Go 堆 1762MB，增长在预算之外，事后看是版本问题，不是负载问题。

已有的机制都不覆盖这种情况：

- ADR 0184 把复发归到同一个事件、同一个 issue，并在 issue 评论里记发生次数，但不看这些发生落在哪些版本上。
- 发布变更（ADR 0104）只进入事件的 `changes`（事件前后大约 24 小时内的变更），没有“这一系列在哪些版本上发生过”的视角。
- ADR 0182 §5 的复发升级（24 小时内第 3 次）还在提议阶段，而且只看次数、不看版本。

参考部署的发布节奏使问题更难：版本平均 34 分钟换一次，任何复发都几乎必然跨版本。只看“发生在不同版本上”会把大多数复发都判为回归。

## 决定

### 1. 判定

`packages/core` 的 `releaseRegression(occurrences, history)` 是确定性判断，不经过模型：

- `occurrences` 是事件的各次发生（`incidentOccurrences`，ADR 0184），`history` 是事件根因组件的版本历史。
- 只看系列第一次发生之后 24 小时内的发生。ADR 0184 的重开窗口是 7 天，事件的第一次发生之前至少 7 天里没有同一系列，所以这一段是“新出现的症状”。早已存在、每天复发的系列（例如每天的流量高峰到顶）第一天只发生一次，不成立。
- 一次发生开始前 20 分钟内根因组件的版本没有变化，才计入（稳态）。发布滚动期间旧 Pod 仍在服务，滚动本身也会触发告警（副本未就绪、HPA 到顶）。参考部署的 gateway 分批发布从版本标签变化到替换完成约 18 分钟（ADR 0216）。
- 计入的发生至少 3 次，并且经过了至少 2 个版本时成立。次数与窗口取 ADR 0182 §5 的复发参数（24 小时内第 3 次）。
- 版本未知的发生不计入：根因组件没有版本标签，或者拓扑历史没有覆盖那个时刻。

结果是 `StageAReport.release_regression`（契约 2.72.0，`ReleaseRegression`）：`first_release` 是第一次计入的发生所在的版本，`releases` 是按时间排列的经过的版本，`occurrences` 是计入的次数，`first_at`、`last_at` 是第一次与最后一次计入的发生的开始时刻。不成立时没有这个字段。

`first_release` 是第一次观察到这个症状的版本，回归在这个版本或更早引入。12-25 的泄漏在 `canary-4b57ddfd83a5` 引入，堆接近上限的告警到 `canary-88c54c94dc59` 上线 62 分钟后（08:58）才第一次触发，相差约 13 小时。

按 12-25 的数据：

| 发生 | 版本 | 计入 |
|---|---|---|
| 08:58–09:00 | `canary-88c54c94dc59`（07:56 起） | 是 |
| 09:05–09:06 | `canary-88c54c94dc59` | 是 |
| 09:15–09:27 | `canary-b60486ff77b7`（09:15 起） | 否：开始前 20 分钟版本有变化 |
| 09:36–09:59 | `canary-b60486ff77b7` | 是 |

09:36 这次成立：3 次，经过 2 个版本，`first_release` 为 `canary-88c54c94dc59`。比 11:15 的第一次拒载早 1 小时 39 分钟。

### 2. 版本历史

server 读 `server.topology_events` 里根因组件节点的 `node_upsert`（`changes/kubernetes.ts` 的 `releaseHistory`），时间范围是第一次发生前 20 分钟到第一次发生后 24 小时。版本是节点标签里 `changes.kubernetes.revision_labels`（ADR 0104）的取值，按配置的顺序用空格连接。参考部署配置的是 `cchp.io/release-id`。只在 `changes.kubernetes.enabled` 时判断。拓扑历史保留 14 天，覆盖这个范围。

阶段 A 每个事件版本都会重算，复发重开事件时照常重算（ADR 0132、0184）。读版本历史出错时记日志，按不成立处理，阶段 A 的其余部分不受影响。

### 3. 处置

- **阶段 A**：ignore 的判断（抑制、领域包排除、计划内退役、只有 forecast 和长期告警）之后，疑似版本回归为 escalate，原因 `release_regression`，先于动作明确的规则提议。规则提议修的是症状，回退到上一个版本也仍在回归之后。处置为 escalate 的事件照常开 issue（ADR 0095）。
- **研判**：按 ADR 0138、0162 推导出处置之后，阶段 A 判为疑似版本回归时，以下几种结果改为 escalate，`validation_notes` 写明发生次数、版本数与首次出现的版本：
  - act，提议保留，由人决定。
  - undetermined。
  - 依据为证据正常（`evidence_normal`、`impact_normal`）的 ignore。ignore 时不生效的提议仍不生效；处置不再是 ignore，自愈 PR 也就不会按 ADR 0170 提出告警调优，不会压掉一个正在回归的告警。

  依据为集群外部组件（`external`）或阶段 A（`stage_a`、`planned_retirement`）的 ignore 不变。按 ADR 0162 的标注定义，escalate 表示需要应用代码或人决定；回退到哪个版本之前、要不要改代码，都要人看过版本之间的差异再定。
- 研判提示词的事件段在成立时带 `release_regression`，其余部分不变。

### 4. 消息

结论块（ADR 0211）在根因行之后增加一行复发，只在阶段 A 判定成立时出现：

```
复发：同一症状在 2 个版本上发生 3 次，首次出现在 canary-88c54c94dc59，疑似版本回归
```

研判结论另有所指时这一行也照常写：12-25 的研判把根因归到在途请求体，值班人需要同时看到这个症状已经跨版本出现。处置原因的文案为“同一症状在不同版本上反复发生，疑似版本回归”。`NotifyMessage.brief` 最多 5 行（契约 2.72.0）。

## 后果

- 新出现、并且在稳态下跨版本反复发生的症状会开 issue，消息里写明它第一次出现的版本。值班人可以从这个版本往前查引入的变更，不再按单次发生去归因。
- 稳态的 20 分钟会漏掉只在滚动后 20 分钟内出现的回归。参考部署每个版本平均在线 34 分钟，泄漏一类的症状通常在版本后段出现，受影响小；滚动后马上出现的回归（例如启动即崩溃）由发布链自己的门禁与 `rollout_stalled`（ADR 0105、0216）发现。
- 系列第一次发生后 24 小时以后才开始跨版本复发的，不判为回归。
- 判定只依赖事件的发生与拓扑历史，同一份数据重放的结果相同。旧的阶段 A 报告没有 `release_regression`，评测重放的处置不变。
- 阈值是常量（`RELEASE_REGRESSION_*`）。上线后用参考部署最近 14 天的事件核对成立的数量与误判，再决定是否改成配置项。

## 实现

- `packages/core/src/release-regression.ts`（`releaseRegression`、`releaseAt`、`RELEASE_REGRESSION_*`）。
- `apps/srenautix/src/changes/kubernetes.ts`（`releaseHistory`）、`roles/server.ts`（接线）、`stage-a/service.ts`、`stage-a/report.ts`（处置与报告字段）、`research/disposition.ts`、`research/prompt.ts`、`notify/compose.ts`。
- 契约 2.72.0：`stage-a-report.schema.json` 的 `release_regression` 与 `ReleaseRegression`，`disposition_reason` 增加 `release_regression`；`notify.schema.json` 的 `brief` 最多 5 行。
- 控制台：`verdict.stage_a.release_regression` 的中英文文案。
- 测试：core 单元测试覆盖 12-25 的时间线、次数不足、单一版本、只在滚动期间出现、稳态边界、每天复发的旧系列、版本未知、顺序无关与仍在触发的发生；server 单元测试覆盖阶段 A 的优先顺序、研判处置的改写（act、undetermined、证据正常的 ignore 改为 escalate，外部组件与阶段 A 的 ignore 不变）与中英文复发行。
