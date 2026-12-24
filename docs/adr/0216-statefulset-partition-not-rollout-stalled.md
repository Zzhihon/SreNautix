# 0216 StatefulSet 分批发布的 partition 不算发布停滞

状态：已采纳

本 ADR 修改 [0105](0105-cluster-state-detectors.md) 决定第 2 条中 StatefulSet 的 `rollout_stalled` 判定。

## 背景

ADR 0105 把 StatefulSet「updateRevision 未滚完」判为 `rollout_stalled`，条件是 `currentRevision != updateRevision`。分批发布用 `spec.updateStrategy.rollingUpdate.partition` 只更新序号不小于 partition 的副本，其余副本按设计留在旧版本，两个 revision 在整个观察期内都不相等。

2026-12-24 CCHP 发布 `canary-e35012f13709`：05:59Z 把 gateway 的 partition 设为 5，新版本先上 2 个副本，观察 600 秒；06:10Z 去掉 partition，06:15Z 替换完成，06:17Z 发布成功。观察期也被算进了停滞时间，06:14Z 超过 15 分钟阈值，合成了 `SreNautixRolloutStalled`。这次发布没有停滞。

## 决定

1. partition 大于 0 时，只有已更新副本（`status.updatedReplicas`）少于 `replicas - partition`（不小于 0）才算 revision 未滚完。partition 为 0 或未设置时，判定与 ADR 0105 相同。
2. ready 少于期望副本数仍然判为 `rollout_stalled`，与 partition 无关。
3. reader（`internal/spoke/reader/health`）与 server 的 informer（`apps/srenautix/src/detectors/health.ts`）使用同一判定。

## 后果

- 分批发布的观察期不再计入停滞时间。去掉 partition 后，从旧副本开始被替换算起，超过阈值才会告警。
- partition 一直不去掉的 StatefulSet 不会因 revision 不同而告警。新版本副本没就绪时，仍由 ready 判定发现。
