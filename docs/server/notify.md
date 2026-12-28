# 通知与聊天渠道

server 角色把每个事件的阶段 A 报告与阶段 B 研判推送到聊天渠道（DESIGN §11），并把渠道里的审批、拒绝、撤销、反馈与账号绑定交回 server 处理。代码在 `apps/srenautix/src/notify/` 与 `apps/srenautix/src/channels/`。

## 消息模型

- 一个事件在每个群里只有一条消息，内容变化时就地编辑。
- 阶段 A 判为 ignore、原因是 `planned_retirement`（全部成员告警由计划内的退役解释，没有业务影响告警，ADR 0167）的事件不发新消息；控制台与事件 issue 照常记录，之前已经发出消息的事件照常编辑。
- 不推送的决定写进事件的终态记录（`server.incident_reasons`，ADR 0172），每个事件每种原因一条，控制台的事件时间线显示：`withheld_planned_retirement`、`withheld_external_digest`（外部上游进入汇总）、`withheld_severity`（触发中、严重度不在 `notify.severities` 内）、`withheld_suppressed`（触发中、被抑制）。已经有消息的事件照常编辑，不算不推送。
- 事件需要阶段 A 报告才有消息，只有一种例外（ADR 0173）：critical 事件仍在触发、首个成员告警进入 Alertmanager（成员告警都不来自 Alertmanager 时取事件创建时刻）60 秒后仍没有阶段 A 报告时，先发出不带证据卡的消息，横幅写"阶段 A 尚未生成：原因"，原因取当前版本最近一条阶段 A 记录：仍在执行、执行失败（带错误摘要）或补跑次数用完。阶段 A 生成后消息照常编辑。没有处置判断时不出处置行与处置反馈按钮。
- 消息由 server 生成渠道无关的 `NotifyMessage`（`contract/integrations/notify/v1/notify.schema.json`，`notify/compose.ts`），渠道适配器负责渲染（ADR 0125）：
  1. 头部：配置的前缀（`notify.prefix`，例如影子部署写 `[影子]`）、严重度与加粗的一句话现状（根因组件与症状；症状取告警目录的标题，没有时取告警注解的第一句，再没有时为告警名）、事件状态、稳定标签、首次触发时间；
  2. 状态行末尾写处置建议（`advice`，契约 2.71.0）：“建议处理”“建议升级”“建议暂不处理”，处置无法判定、还没有阶段 A 报告或事件已恢复时不写。之后是结论块（ADR 0204、0210、0211、0217），Telegram 首屏只有标题、状态行与结论块，其余内容折叠；没有有效内容的行不出现：
     - 根因：模型结论为证据一致或可能时写“【模型·档位】”加结论摘要的第一个分句（去掉 `card:N`、`hN` 等编号，最多 120 个字）；没有模型输出、有规则判定时写“【规则】”加机制。待确认、无法判定、研判中或失败时不写，研判状态与原因码登记表（`contract/reason-codes.json`）里的原因写在关键问题段的“研判：”一行；
     - 复发：阶段 A 判为疑似版本回归（ADR 0217）时写“同一症状在 K 个版本上发生 N 次，首次出现在 <版本>，疑似版本回归”，研判结论另有所指时也写；不成立时不出现；
     - 现象：最多 2 张异常检查的命中条件说明（根因候选上的卡在前，告警条件卡不列）；没有时为头条告警注解里标题没用到的那句；异常的只有告警条件卡时接着写“其余 N 项检查正常”；
     - 影响：最多 3 项，每项写“对象 卡片标题：命中条件的说明”，例如“gateway 内存占 limit 与 OOM：2 个容器被 OOM 终止”；没有当前影响时写“当前未影响业务”，再写研判子图里依附在根对象上（`runs_on`、`mounts` 等指向根对象的边）、归属核心或支撑业务服务的对象，例如“；若持续，波及 cchp-postgres-2（PostgreSQL）、dragonfly-1（Dragonfly 缓存）”；
     - 下一步：第一个提议、第一条修复建议或 runbook。
     横幅只写阶段 A 未生成、状态库降级、观测盲区与上游影响；
  3. 没有模型结论而阶段 A 有规则判定（ADR 0178）时，“关键问题”先写规则判定：`规则判定：可能（likely） · <根因>（<规则标题>）`，下一行写领域包给出的机制，全文再列依据与规则 id，之后照常写阶段 A 的根因候选；消息的标题与头条用规则判定的根因。研判给出结论后改为研判结论；
  4. 各段依次为现状（问题陈述与时间线）、业务关键信号（见下文）、关键问题（结论档位与四个条件的依据、处置判断；选中假设的机制之后，为它引用的错误样例卡写一行样例计数：卡的引用、总行数与行数最多的三个错误类别，日志原文不进入消息，ADR 0177）、拓扑联系（从根因到每个受影响组件的路径与边的类型）、解决方案（提议、建议与验证方法）、证据链（按假设分组的证据卡、已执行的检查、排除的信号、无法判定的卡）。
- 变更在时间线与全文的变更清单里带关联分级与依据，例如"（强关联：作用在告警的组件上）"；"发布"与"回退到"读事件 `change_links` 的 `rollback`，契约 2.37.0 之前算出的事件按 core 的同一个回退判定对事件的变更计算（ADR 0169）。
- 数值与时刻只取自确定性数据：事件、阶段 A 报告、研判输出（账本、检查、结论阶梯）、变更与动作目录。模型写的文字只有假设机制、结论摘要、修复建议、无法判定的原因，以斜体显示并标注【模型】，worker 已经删除其中无法核实的数值。
- 块带 `scope`：`summary` 只在聊天里，`full` 只在事件 issue 里。聊天消息是摘要，issue 正文是全文，控制台有全部卡片与序列。
- 每张证据卡带控制台卡片详情的链接（`/incidents/<id>?tab=evidence#card-<n>`）与数据源查询的链接（`links.metrics_explore_url`、`links.logs_explore_url` 模板，带查询与时间窗）；告警带 generatorURL 或 Alertmanager 链接（`links.alertmanager_url`）；变更带变更来源、Argo CD 应用（`links.argocd_url`）或 Git 提交（`links.git_commit_url`）的链接。没有配置时只有控制台链接。模板占位符为 `{query}`、`{query_json}`、`{from}`、`{to}`、`{from_ms}`、`{to_ms}`、`{range}`、`{revision}`。
- 告警、日志、变更里的原文是不可信文本：只作为文字出现，Telegram 中按 HTML 转义，飞书与 issue 中按各自的 Markdown 规则转义；原文不会变成按钮、链接或格式。告警注解原文（summary，没有时为 description）放在注明来源的引用块中：头条症状告警的第一条摘要在聊天消息的现状段里也出现，issue 引用最多 3 条不同的摘要。
- Telegram 用 `parse_mode=HTML`：只使用 `b`、`i`、`code`、`a`、`blockquote`（证据链为可展开的引用块）。文本上限按解析后的 4096 个 UTF-16 code unit 计算，超限时从优先级最低的段（最近操作、证据链、拓扑联系、时间线）的末尾逐块删减，段末写"其余内容见控制台"，整段删完时只留一行省略说明；头部与现状不删减。实体数超过 100 时依次放弃等宽、强调与链接的格式。实体列表序列化后的总大小另有上限（Telegram 实测约 10000 字节，超过时整条消息 400 `ENTITIES_TOO_LONG`），按 9000 字节分配：链接的地址计入大小，按输出顺序分配，放不下的长链接（例如 Grafana Explore 形式的告警来源）只留文字（ADR 0145）。
- 飞书卡片用 markdown 元素写富文本，证据链放在折叠面板里；超过卡片大小上限时按优先级省略整段。

## 业务关键信号

每条事件消息在现状之后、关键问题之前有一段粗体标题的“业务关键信号”（ADR 0148，Telegram、飞书与 issue 同样的结构）。它从阶段 A 的卡与研判的检查卡里挑出和业务服务紧密相关的五类信号：

| 类别 | 内容 |
|---|---|
| 存储 | PVC 与卷容量、IO、对象存储 |
| 内存 | 使用占 limit、OOM |
| CPU | 使用、节流、HPA 饱和 |
| 流量负载 | 请求量、错误率、延迟 |
| 阻塞 | 队列积压、锁等待、Pending 与 Init 卡住、PDB 阻塞驱逐、rollout 停滞 |

- 卡的类别取卡片定义的 `category`（契约 2.27.0；内置的 workload、node、postgres、kubernetes-core 包的主要卡片都写了）；没有时按卡片 id、再按证据链 id 里的词推断（`docs/packs/README.zh-CN.md`），推断不出的卡不进入这一段。
- 只列异常的卡，以及正常但主值不低于阈值 80% 的卡（标“接近阈值”）。同一对象上的同一张卡只列一次，异常的优先。
- 一行一项：类别、对象、卡片标题、数值（等宽）与阈值（等宽）、命中的条件说明（已经写出数值时省略）、异常起点或窗口。类别按上表的顺序，同一类里异常的在前，再按数值相对阈值从高到低。
- 聊天消息每类最多 2 项，其余写一行“其余：内存 1 项、阻塞 8 项，见控制台”；issue 是全文。没有任何一项时整段不出现。段的删减优先级高于其他段（最后删减），实体与长度仍按上面的统一预算。

## 外部上游的周期汇总

根因是集群之外的上游（例如模型服务方 provider、model）时，集群内没有可处置的对象，逐条推送只会刷屏（ADR 0147）。

`mode: handoff`（ADR 0210）时外部上游交给其他系统（例如 GatePulse）通知：这类事件不推送（不论有没有业务影响）、不发周期汇总、不开 issue，不推送的决定记为 `withheld_external_handoff`；`period`、`grace` 与 `business_impact` 不再起作用。外部上游的判定不变（见本节末尾），根因不在外部上游的事件照常推送。下文是默认的 `mode: digest`。

这类事件：

- 不单独推送，也不开 issue（`docs/server/README.md` 的事件 issue 一节）；已经推送过的事件消息照常编辑。
- 每个周期（`period`，默认 1 小时，按 UTC 对齐即整点）结束后等待 `grace`（默认 30s，0s 到 120s），在每个群发一条汇总，静默发送，之后不再编辑。等待给周期末尾开始的事件留出入库（关联、阶段 A 报告）的时间，汇总在整点后 30 秒加上统计与发送的耗时送达：
  1. 标题：`外部上游汇总 10:00–11:00 UTC`；
  2. 本时段有问题的上游数与上一时段的对比（新增、持续、未恢复、已恢复）；
  3. 业务影响：本时段触发过、与其中某个上游事件相关的业务影响告警（`notify.business_impact_alerts`，见下一节）与其他事件异常的影响卡，每项写明相关的上游与依据（例如“在上游 柚子 的事件开始后 21 分钟开始”“拓扑路径 Deployment:shop/checkout → payments”）；没有时写明“无”与所用的告警条件；
  4. 每个上游一行：名称、根因上的关键数值（最多 2 张有值的卡，例如故障率、首字延迟；没有时写告警名）、本时段新触发的成员告警数与上一时段的次数、恢复情况；critical 带“[严重]”，因业务影响已即时推送的写明；
  5. 在上一时段开始、上一时段统计之后才入库的上游另起一段：`在上一时段 10:00–11:00 开始、那一时段统计之后才入库的上游：`，每个上游一行，写触发次数（按所属的上一时段计）、开始时间与恢复情况，最多 5 个，其余写一行“见控制台”。它们并入上一时段的对比基准；仍在触发的同时出现在第 4 项；
  6. 上一时段有问题、本时段没有告警的上游（上一项列出的不算）。
- 每个时段的统计在周期结束后算一次，存进 `server.notify_external_windows`，汇总消息与下一时段的对比用同一份；周期结束超过半个周期（例如进程停了）的时段不再补发。统计记下当时已入库、在本时段开始的事件 id，下一时段据此找出迟到的事件（第 5 项），迟到的事件不丢。
- 例外：外部上游的事件仍在触发、同时有与它相关的业务影响时照常即时推送，横幅写“上游故障已影响业务：<信号>（<依据>）”（ADR 0150）。业务影响按每个上游事件分别判定：
  - 本事件异常的影响卡（`impact: true`），依据写“本事件的影响卡”；
  - 同一集群里触发中的业务告警，或其他非外部上游的触发中事件里异常的影响卡，满足下面任一条才算：
    - 时间窗：告警（或影响卡所在的事件）在上游事件开始后 `within` 之内开始，依据写“在上游事件开始后 N 分钟开始”。开始早于上游事件的告警不算，例如从前一天起一直触发的 SLO 工单告警；
    - 拓扑：告警的组件（或影响卡所在事件的根因）沿依赖边在 `topology_hops` 跳以内到达上游根因，依据写组件级的路径。展开规则与根因排序的可达性相同：枢纽不展开，访问边（`egress_to`）之后不再展开，命名推断的边不算。上游根因不在拓扑里（只来自告警的 provider）时只按时间窗判定。

外部上游的判定：完成的研判给出的根因（没有时为发现根因）的组件类型声明了 `external: true`（拓扑里没有的实体，例如只来自告警的 provider，按 kind 与名字匹配领域包的组件类型），或者根因在 `components` 中，或者事件的全部成员告警都满足 `alert_labels`。

```yaml
notify:
  digest:
    external_roots:
      enabled: true            # 默认开启；false 时全部事件照常逐条推送
      mode: digest             # digest：周期汇总；handoff：交给其他系统通知，不推送、不汇总、不开 issue（ADR 0210）
      period: 1h               # 5m 到 24h
      grace: 30s               # 周期结束后等待多久再统计与发送，0s 到 120s
      components: [component:provider]   # 另外按外部上游处理的根因（例如按主题聚合的逻辑组件）
      alert_labels: { theme: [provider] } # 全部成员告警都满足时按外部上游处理
      business_impact:                    # 业务影响告警取 notify.business_impact_alerts（下一节）
        impact_cards: true                # 异常的影响卡算业务影响
        within: 30m                       # 在上游事件开始后这么久之内开始的才算相关
        topology_hops: 6                  # 组件沿依赖边这么多跳以内到达上游根因时也算相关；0 时不按拓扑判定
```

chart 的顶层 values `notifyDigest.externalRoots`（键名为驼峰）生成这一节，`roles.server.config.notify.digest` 中同名的键优先。

## 业务影响告警

`notify.business_impact_alerts` 定义哪些告警算业务影响告警（ADR 0166），下面几处都用它：

- 外部上游汇总的业务影响与“上游故障已影响业务”的即时推送（上一节）；
- 处置推导：事件里有触发中的业务影响告警、并且有异常的证据卡时，阶段 A 与阶段 B 都不给 ignore（ADR 0163）；
- 计划内退役判为 ignore 的前提：事件成员中没有业务影响告警，不论状态（ADR 0167）；
- 首条消息时延的 `business_impact` 标签（下文“指标”）。

每项是一个匹配器：`labels` 的每个标签都取列出的值之一，并且 `exclude_labels` 中任何一个标签都不取列出的值；告警满足任一项即为业务影响告警。只看告警的标签，严重度也按 `severity` 标签写在 `labels` 里。不配置时没有业务影响告警。

```yaml
notify:
  business_impact_alerts:
    - labels: { layer: [L0, L1, L2], severity: [critical] }
      exclude_labels: { component: [provider] }   # 外部上游自己的告警不算业务受影响
```

弃用的写法在解析前转换，并在日志里记一条警告，下一个版本不再接受：

| 弃用的写法 | 转换为 |
|---|---|
| `notify.digest.external_roots.business_impact.alert_labels: X`（没有给出 `notify.business_impact_alerts` 时） | `notify.business_impact_alerts: [{labels: X}]`；不再隐含 `severity: critical`，需要时写进 `labels` |
| `notify.digest.external_roots.business_impact.alert_labels` 与 `notify.business_impact_alerts` 都给出 | 旧键不生效 |
| `notify.business_impact_alerts` 中标签条件本身的项，例如 `{severity: [critical]}` | `{labels: {severity: [critical]}}` |

## 发送队列与限流

- 期望状态写在 `server.notify_messages`（每个群 × 每个事件一行）：期望内容与哈希、已呈现的哈希、渠道消息 id、优先级通道、下次尝试时间。这张表就是持久化的发送队列；进程重启后从这里继续。
- 同步循环每 5 秒（事件、提议、反馈变化时立即）重新渲染全部需要消息的事件，只更新内容有变化的行；投递循环每秒把期望与已呈现不同的行发出或编辑。两个循环只在主实例上运行。
- 每个渠道一个令牌桶：

  | 渠道 | 默认速率 | 配置键 |
  |---|---|---|
  | Telegram | 每个群每分钟 20 条 | `notify.telegram.messages_per_minute` |
  | 飞书 | 每个应用每分钟 100 条、每秒 5 条 | `notify.feishu.messages_per_minute`、`messages_per_second` |

- 优先级通道：审批与新的 critical 事件（urgent）→ 风暴摘要（digest）→ 编辑（edit）→ 恢复（recovery）。令牌不足时低优先级的消息推迟。
- 同一条消息两次编辑之间至少间隔 `edit_gap`（Telegram 默认 3 秒，飞书默认 1 秒，飞书单条消息更新上限 5 QPS），间隔内的多次变化只发送最新内容。
- 渠道返回 429（Telegram）或 230020（飞书）时按 `retry_after` 暂停整个渠道；渠道不可达时内容留在库中，恢复后补发；要编辑的消息已被删除（Telegram）或撤回、超过 14 天（飞书 230011、230031）时改为发送新消息；Telegram 的 message is not modified 按已呈现处理；token 或应用凭证无效时进程退出。
- 渠道拒绝内容本身的永久错误（Telegram 的 400，上面几种与群不存在、没有发言权限除外，例如 `ENTITIES_TOO_LONG`、can't parse entities；飞书 230001、230025、230099）：去掉格式与链接，按纯文本重试一次（Telegram 保留键盘；飞书卡片只保留标题与正文文字）；仍被拒绝时放弃这一版内容（`abandoned_at`、`abandoned_reason`），不再重试，不计入投递失败与 `ChannelDeliveryFailed`；期望内容变化后重新尝试。其他 4xx 记录在 `last_error`，5 分钟后重试。
- 事件恢复或合并后，它的消息最多再成功编辑 5 次（被拒绝、不可达与限流的尝试不计数）。之后期望内容再变化时，同步把这一版渲染成最后一次编辑的内容（ADR 0173）：保留标题、头条、现状与关键问题，现状末尾加一行"消息停止更新（原因：编辑次数达到上限），完整内容见控制台"与事件的控制台链接，只留打开控制台的按钮。最后一次编辑成功后记 `final_edited_at`，之后不再投递；被渠道拒绝（永久错误降级为纯文本后仍被拒绝，或其他 4xx）时放弃，原因 `ended_edit_cap`，事件仍是已结束时内容再变化也不重试。事件重新触发后编辑计数、最后一次编辑与 `ended_edit_cap` 的放弃都清除。
- 放弃投递计入 `srenautix_notify_abandoned_total{channel,reason}`（自身告警 `SreNautixNotifyAbandoned`）与状态条件 `NotifyAbandoned`（最近 1 小时内某个渠道有放弃的内容时成立，subject 为渠道）；事件消息的放弃另写一条终态记录，进入事件时间线。
- 每个群第一次送达事件消息、最后一次编辑送达时各写一条终态记录（`delivered`、`final_edit`）。
- 每行记下产出期望内容的渲染器版本（`render_version`）。进程启动后第一次同步之前，旧版本渲染、还没有呈现、没有放弃的期望内容按当前代码重新渲染，恢复后超过保留期的事件也一样（用已结束状态的模板）——同步只渲染还需要消息的事件，不会再换掉它们的旧内容（ADR 0145）。
- 消息第一次成功送达时，server 记下其中提议的 `first_delivered_at`，提议的 TTL 从这一刻开始计算。

## 事件风暴

5 分钟内某个群有 3 个以上新事件要推送时开启一次风暴：另发一条汇总消息，逐行列出事件与待审批的提议；风暴期间新事件的消息静默发送并列入汇总。5 分钟内没有新事件并入则风暴结束；汇总消息在 `notify.resolved_retention`（默认 6 小时）内继续随状态编辑。

## 状态库不可用时

阶段 A 降级通道调用 `NotifyService.sendDirect()`：不经过 PG，直接渲染并发送，消息带"状态库降级"横幅，不带回调按钮；同一事件后续的报告编辑同一条消息（渠道消息 id 保存在内存）。PG 恢复后 `backfill()` 把这些消息写回 `notify_messages`，之后的同步按期望状态继续编辑同一条消息。

## 按钮与账号绑定

| 按钮 | 出现条件 | 处理 |
|---|---|---|
| 批准 | L 档的待审批提议 | 只限已绑定的账号；H 档提议只显示"在控制台审批" |
| 拒绝 | 待审批提议 | 必须填写理由：Telegram 以提及点击者开头、带 ForceReply 的提示，只有点击者 5 分钟内的回复（≤500 字）作为理由；飞书在卡片表单里填写 |
| 撤销 | 已执行、校验中或校验通过、可撤销的提议 | 提交撤销提议并由点击者批准（L 档） |
| 结论对 / 结论错 | 研判已有根因结论 | 结论错时给出真实根因（从本次研判的拓扑组件中选择，Telegram 回复组件名，`-` 表示不知道），null 根因按"只否定结论"记录；同时选择原因码（ADR 0174）：飞书表单里的必选下拉，Telegram 在回复提示上点原因按钮（只有发起者可以点，以最后一次为准，回复或 5 分钟过期时随反馈提交） |
| 处置对 / 处置错 | 有处置判断 | 处置错时选择正确的处置判断；飞书表单里同样必选原因码 |
| 恢复确认 | 事件已恢复 | 记为隐式反馈 `resolved_confirm` |
| 我来处理 | 事件未恢复且没有处理人 | 点击者的绑定主体认领事件（ADR 0195），需要 `claim` 权限；有处理人后消息的现状段写"处理人 · 主体"，按钮不再出现，接手与放下在控制台操作 |
| 在控制台打开 | `public_url` 为 https 时 | URL 按钮 |

- 账号绑定：在控制台取一次性绑定码（`POST /v1/auth/link-code`），在群里或私聊发送 `/link <绑定码>`（飞书在群里 @机器人 发送）。飞书可以开启 `auto_link_union_id`：聊天账号的 union_id 与控制台用户的 union_id 一致时自动绑定。
- 只有绑定过的账号能审批与反馈；群成员身份本身没有任何权限。审批人的作用域按目标所在的命名空间计算（`docs/server/identity.md`）。
- 回调的 `callback_query.id`（Telegram）与 `event_id`（飞书）只处理一次，重复投递只补应答；每个按钮由第一个回调独占，双击不会产生第二次操作。按钮的含义存在 `server.notify_buttons`，Telegram 的 `callback_data` 只有 `b:` 加 16 个字符的短 id；飞书按钮的值带 server 的 HMAC 签名，密钥由应用密钥派生，轮换应用密钥后旧卡片的按钮失效。

## Telegram

配置键在 `notify.telegram`：`bot_token_file`、`chats`（超级群 id 与语言）、`updates`、`webhook_secret_file`。

| `updates` | 行为 |
|---|---|
| `none` | 只发送与编辑，不接收更新（按钮回调与 `/link` 由别的程序处理）。同一个 bot 已经有其他服务在用 `getUpdates` 或 webhook 时必须用这个模式：Bot API 对同一个 bot 只允许一个更新接收方，第二个接收方会让双方都收到 409 |
| `webhook` | 启动时由主实例调用 `setWebhook`，地址为 `<public_url>/v1/channels/telegram/webhook`，`secret_token` 取自 `webhook_secret_file`；每个请求用常量时间比较 `X-Telegram-Bot-Api-Secret-Token`，不一致时拒绝 |
| `polling` | 主实例长轮询 `getUpdates`，处理完一个更新就把 offset 写入 `server.telegram_poll_state`，重启不会重放 |

只处理 `chats` 中的群；订阅的更新类型只有 `message` 与 `callback_query`。群需要是私有超级群，bot 为管理员；审批人不要开启匿名管理员。

## 飞书

1. 在飞书开放平台创建企业自建应用，开启机器人能力，申请"获取与发送单聊、群组消息"（`im:message`）与"以应用的身份发消息"（`im:message:send_as_bot`）权限；需要自动绑定时再申请获取用户 union_id 的权限。
2. "事件与回调"里把卡片回调（`card.action.trigger`）的请求地址设为 `<public_url>/v1/channels/feishu/callback`，配置 Encrypt Key 与 Verification Token；需要 `/link` 时同时订阅"接收消息"事件（`im.message.receive_v1`），请求地址相同。
3. 把机器人加入目标群，群的 `chat_id` 写入 `notify.feishu.chats`。
4. 挂载 `app_secret_file`、`verification_token_file`、`encrypt_key_file`。

回调校验：配置了 Encrypt Key 时，`X-Lark-Signature` 必须等于 `sha256(timestamp + nonce + encrypt_key + 原始请求体)`，载荷用 `sha256(encrypt_key)` 作 AES-256-CBC 密钥解密；未加密的载荷被拒绝。`url_verification` 回应 `challenge`。`header.token` 必须等于 Verification Token；请求时间戳超出 5 分钟的回调被拒绝；同一 `event_id` 只处理一次。卡片回调在 3 秒内以 toast 应答，卡片内容由投递循环随后更新（卡片带 `config.update_multi=true`）。

## 指标

| 指标 | 标签 |
|---|---|
| `srenautix_notify_messages_total` | `channel`、`op`（send、edit） |
| `srenautix_notify_delivery_failures_total` | `channel` |
| `srenautix_notify_abandoned_total` | `channel`、`reason`（原因码登记表的 notify_abandon 分组：entities_too_long、message_too_long、parse_error、bad_request、invalid_param、content_too_long、invalid_card、ended_edit_cap）；启动时每个渠道、每个原因导出 0 |
| `srenautix_terminal_states_total` | `stage`、`code`、`level`：通知的 delivered、final_edit、放弃与不推送的原因码（ADR 0172） |
| `srenautix_notify_pending` | `channel` |
| `srenautix_notify_callbacks_total` | `channel`、`action`、`outcome` |
| `srenautix_first_message_latency_seconds` | `business_impact`（true、false）、`origin`（new、split）、`clock`（onset、alertmanager） |
| `srenautix_notify_external_digest_delay_seconds` | `channel`：外部上游汇总第一次送达渠道目标的时刻相对周期结束的秒数，包含 `grace` 的等待与统计、发送的耗时 |

首条消息时延（ADR 0159、0165）：每个事件在所有渠道目标上的第一条事件消息送达时记一次，两个口径：

- `clock="onset"`：从事件的计时起点算起（新事件为首个告警触发，即告警源给出的开始时刻，含规则引擎的回溯；拆分出的事件为拆分时刻）。
- `clock="alertmanager"`：从成员告警第一次出现在 Alertmanager 的最早时刻算起（`alert_state.alertmanager_seen_at`，见 [server 说明](README.md)"一次告警的处理"）；拆分出的事件同样从拆分时刻算。送达时成员告警都没有在 Alertmanager 中出现过（集群状态检测器、夜莺、通用 webhook 的告警）的事件不记这个口径。"首条消息不超过 60 秒"按这个口径判定，规则引擎的回溯由 `srenautix_ingest_delay_seconds` 单独度量。

送达时事件已有的成员告警中有一条是业务影响告警（`notify.business_impact_alerts`，上文“业务影响告警”）时 `business_impact="true"`；不配置时都是 `false`。进入外部上游周期汇总的事件没有事件消息，不计入。只看一个口径时查询加上 `clock`，例如 `histogram_quantile(0.95, sum by (le) (rate(srenautix_first_message_latency_seconds_bucket{clock="alertmanager", business_impact="true", origin="new"}[1d])))`。

## 测试

- Bot API 与飞书开放平台的交互用录制夹具（`apps/srenautix/test/fixtures/{telegram,feishu}/`，按官方文档的请求与响应整理）和真实的本地 HTTP 回放服务测试，不访问外网。
- 飞书签名与加密用官方文档的解密向量，以及用 `openssl enc`、`shasum -a 256`、`openssl dgst -hmac` 独立生成的向量（`signature-vectors.json`）。
- 渲染规则来自原 Go 实现的黄金用例，改写成语言无关的 JSON 夹具（`apps/srenautix/test/fixtures/render/`）。
- 报告的黄金用例是一次真实发布事故（发布后回退失败）在本机重建的事件、阶段 A 报告与研判账本，已脱敏（`apps/srenautix/test/fixtures/report/`）；Telegram HTML 与黄金文件逐字比较。每条 Telegram 消息都按 Bot API 的 HTML 规则解析（标签、属性、嵌套、转义），不合法的 HTML 让测试失败，对应 Bot API 的 400 "can't parse entities"。
- 业务关键信号的黄金用例是按 cchp-k8s-ops#249 那一类 gateway OOM 事件重建的卡片组合（70 个成员告警、53 张卡，`test/support/gateway-oom-fixture.ts`），内存一类的第一项是 gateway 94% 与 OOM。外部上游的汇总在真实 PostgreSQL 上测试：一小时内多个 provider 的事件只在整点后 30 秒发 1 条汇总，发送延迟记为 30 秒；在时段末尾开始、统计之后才入库的事件进入下一条汇总并写明所属时段；业务告警触发后仍在触发的上游事件即时推送；汇总正文按 Bot API 的 HTML 规则严格解析。
- 投递引擎与回调流程在真实 PostgreSQL 上测试：风暴、令牌桶、编辑合并、429 暂停、消息被删除后重发、回调去重与按钮独占、拒绝理由窗口、`/link`、未绑定账号与 H 档提议的拒绝。
- 已结束事件的编辑上限（`notify-stale-desired.test.ts`）：成功编辑满 5 次后内容再变化时发出最后一次编辑（精简内容、说明行与控制台链接），之后不再请求渠道；最后一次编辑被拒绝时放弃（`ended_edit_cap`）且不重试；被拒绝的编辑不计数。还没有阶段 A 报告的 critical 事件（`stage-a-missing.test.ts`）在 Alertmanager 中 60 秒后先发不带证据卡的消息，阶段 A 生成后编辑为完整报告。说明行与最后一次编辑的内容在大事件上仍在 Telegram 的文字长度、实体数与实体总大小之内（`notify-reason-lines.test.ts`）。
