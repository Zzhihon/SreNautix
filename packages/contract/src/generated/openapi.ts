// 本文件由 packages/contract/scripts/gen.ts 从 contract/ 生成，不要手工修改。
export type paths = {
  '/healthz': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getHealthz'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/readyz': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getReadyz'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/agent/cost': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getAgentCost'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/agent/health': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description P0 记分卡（DESIGN 附录 A）与运行指标 */
    get: operations['getAgentHealth'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/alerts/lookup': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * @description 按一条告警的完整标签集找到它所属的事件（契约 2.32.0，ADR 0154）。Alertmanager 等外部通知只知道告警的标签，
     *     不知道事件 id，控制台的 `/alerts?l.<标签名>=<标签值>&…` 页面调用本接口后打开事件。
     *     中心按接入时同样的规则计算身份标签（去掉 alertgroup、alertstate、__name__ 与 ingest.external_labels）和指纹，
     *     取这个指纹开始时间最晚的一条告警，经事件成员关系与别名链找到所属事件；合并过的事件给出吸收它的事件，已恢复的事件照常给出。
     *     找不到时 outcome 说明原因。只读
     */
    get: operations['lookupAlert'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/api-tokens': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listApiTokens'];
    put?: never;
    post: operations['createApiToken'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/api-tokens/{token_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        token_id: string;
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    delete: operations['deleteApiToken'];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/approvals/batch': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 批量审批只允许同类型、同集群、L 档的提议；每个提议独立处理，逐项返回结果 */
    post: operations['batchApprove'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/audit/chains': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listAuditChains'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/audit/records': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 执行链的记录结构见 contract/gateway/v1/audit-record.schema.json；治理链的记录结构见 docs/server/audit.md */
    get: operations['listAuditRecords'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/link-code': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 生成一次性聊天账号绑定码，在聊天里发送 `/link <code>` 完成绑定（DESIGN §9.2） */
    post: operations['createLinkCode'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/login': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 本地管理员登录（只用于首次引导与紧急入口），必须带 TOTP。失败到一定次数会锁定。成功后设置会话 cookie */
    post: operations['loginLocal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/logout': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations['logout'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/oidc/callback': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['oidcCallback'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/oidc/start': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['startOidc'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/providers': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 登录页显示的登录方式 */
    get: operations['listAuthProviders'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/reauth': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 本地管理员的重新认证（口令加 TOTP），更新会话的 auth_time；OIDC 用户改用 `oidc/start?max_age=0` */
    post: operations['reauthLocal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/session': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getSession'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/auth/webauthn/assertion-options': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 合规配置下 H 档审批的通行密钥挑战；挑战绑定提议的 params_hash 与绑定字段，只能用一次 */
    post: operations['webauthnAssertionOptions'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/business-domains': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * @description 领域包 business.yaml 声明的业务领域与服务（契约 2.54.0，ADR 0193），按声明顺序；每个服务带调用方读取作用域内
     *     正在触发、没有被抑制的事件数（按主服务计）。控制台用它显示服务与业务领域的名称，并按业务领域分组收件箱
     */
    get: operations['listBusinessDomains'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/catalog/actions': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 生效的动作目录（结构以 contract/gateway/ 的动作目录 schema 为准），以及每个动作在各集群的启用状态 */
    get: operations['listCatalogActions'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/chat-links': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 当前用户的聊天账号绑定 */
    get: operations['listChatLinks'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/chat-links/{channel}/{channel_user_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        channel: components['schemas']['Channel'];
        channel_user_id: string;
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /** @description 解除绑定；本人或有 settings.write 权限的主体可以操作，写入治理审计 */
    delete: operations['deleteChatLink'];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/clusters': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listClusters'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/clusters/{cluster_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        cluster_id: components['schemas']['ClusterId'];
      };
      cookie?: never;
    };
    get: operations['getCluster'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/conditions': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 全部角色发布的状态条件（DESIGN §12.4），驱动状态条 */
    get: operations['listConditions'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/egress/ledger': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getEgressLedger'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/candidates': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 评测候选（ADR 0175），新的在前。state 为 all 时列出全部状态 */
    get: operations['listEvalCandidates'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/candidates/{candidate_id}/confirm': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        candidate_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 确认一个待定的候选：选定标注类型、根因与处置。incident 必须给出根因；benign 的根因为空、处置为 ignore；
     *     abstain 的根因为空、处置为 null。确认后的候选由 `srenautix eval candidates export` 导出为标注
     */
    post: operations['confirmEvalCandidate'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/candidates/{candidate_id}/drop': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        candidate_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 放弃一个待定的候选，不进入标注 */
    post: operations['dropEvalCandidate'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/cases': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listEvalCases'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/estimate': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 运行前的成本估算，不调用模型 */
    post: operations['estimateEval'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/reports': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listEvalReports'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/reports/{report_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        report_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    get: operations['getEvalReport'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/eval/trend': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getEvalTrend'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/events': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * @description 事件流（DESIGN §2.3）。按游标读取 server 与 worker 两张 outbox 合并后的事件。
     *     `Accept: application/json` 时长轮询：没有新事件时最多等待 wait 秒；`Accept: text/event-stream` 时为 SSE，
     *     每条事件的 SSE id 为它的游标，断线后用 Last-Event-ID 续传。投递语义是至少一次，消费者按 event_id 幂等处理
     */
    get: operations['listEvents'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/findings': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 发现（ADR 0146 §1.4），按 last_seen 从新到旧 */
    get: operations['listFindings'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/freeze': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 硬停止（srenautix-freeze）的状态与操作说明；控制台只读，修改只能用 kubectl 或 GitOps */
    get: operations['getFreeze'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/goals': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 主动优化的目标（ADR 0146 §5.1），按 created_at 从新到旧 */
    get: operations['listGoals'];
    put?: never;
    /**
     * @description 下达目标。指标与参数按领域包的指标目录校验，模型与调用方都不能提交自由查询；作用域按范围内组件所在的命名空间检查。
     *     每个主体每天最多 5 个目标、每个集群同时最多 10 个未结束的目标，超过时返回 429
     */
    post: operations['createGoal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/goals/{goal_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        goal_id: components['parameters']['GoalId'];
      };
      cookie?: never;
    };
    get: operations['getGoal'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/goals/{goal_id}/cancel': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        goal_id: components['parameters']['GoalId'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 取消未结束的目标；进行中的运行在下一个检查点停止，已创建的 PR 与 issue 不受影响 */
    post: operations['cancelGoal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/goals/{goal_id}/runs': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        goal_id: components['parameters']['GoalId'];
      };
      cookie?: never;
    };
    get: operations['listGoalRuns'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/goals/{goal_id}/runs/{run_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        goal_id: components['parameters']['GoalId'];
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    /** @description 运行明细：基线、候选发现、账本、结论、建议与门槛记录。模型调用与出境清单见 /v1/runs/{run_id}/manifest */
    get: operations['getGoalRun'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * @description 事件收件箱，按 first_firing_at 从新到旧。被抑制的事件不隐藏：suppressed=false（默认）时不返回明细，
     *     只在 suppressed_count 中计数。feedback=pending 表示最近一次完成的研判还没有反馈或反馈已过期。
     *     blind_spans 给出查询时段内接入静默或观测失明的时段，供收件箱画盲区色带。
     *     类别与组件的筛选（契约 2.46.0，ADR 0183）在状态库的查询里执行，每个参数都可以重复：category 保留类别
     *     （Incident.categories）与任一给出的取值相同的事件；exclude_category 去掉类别全部落在给出的取值中的事件，
     *     带 unclassified 的事件因此不会被去掉；exclude_component 去掉组件（Incident.components，含根因组件）全部落在
     *     给出的组件中的事件，没有组件的事件不去掉。
     */
    get: operations['listIncidents'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get: operations['getIncident'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/ask': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 事件页「受控问答」（POSITIONING.zh-CN.md：不提供自由格式的执行能力，也不做「和集群聊天」；外部 Agent 只能提议）。
     *     不调用模型、不生成新答案、不读 Secret、不给写权限。把问题与事件 ID 一起记入审计，返回该事件已存在的结构化诊断：
     *     阶段 A 报告、最新一次阶段 B 运行结论、已存在提议的候选动作 id 与描述（只提议不执行，不创建提议）。
     *     问题原文只回显与计长度，不拼进 SQL、不进提示词、不变成动作参数、不落审计。
     *     两者都没有时经 scheduler.admit(..., 'manual') 复用既有阶段 B 队列触发一次研判，返回 202。
     *     limited 固定为 true，明确这是受控解释而不是自由回答。
     */
    post: operations['askIncident'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/claim': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 认领事件（契约 2.59.0，ADR 0195）：调用方成为处理人。已有处理人时改为调用方（接手），记一条认领。
     *     认领与放下都进入事件时间线（kind claim）
     */
    post: operations['claimIncident'];
    /** @description 放下事件：事件不再有处理人。没有处理人时不做事 */
    delete: operations['releaseIncident'];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/evidence': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    /** @description 研判当时保存的证据卡结果（模型所见的快照）；不填 run_id 时取最新阶段 A 报告的卡 */
    get: operations['getEvidenceSnapshot'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/evidence/rerun': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 控制台的"实时重跑"：只重跑这次研判时声明过的证据卡，在限定窗口内、按用户作用域执行；不提供通用数据源代理
     *     （DESIGN 附录 C）。结果并排显示，并标注"非模型所见"，不写入研判
     */
    post: operations['rerunEvidence'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/feedback': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get: operations['listFeedback'];
    put?: never;
    /**
     * @description 追加一条反馈。渠道和主体取自认证上下文：控制台会话为 console，Grafana 插件转发时为 grafana，
     *     聊天渠道桥转发时带签名的渠道回调。verdict 与 disposition_verdict 至少填一个；root_component 必须是本次研判拓扑中的组件。
     *     进行中的事件同样接受反馈
     */
    post: operations['createFeedback'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/knowledge': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 把该事件及最新反馈一键沉淀为可检索的知识案例（支持 incident 根因案例与 benign 误报模式）。
     *     所有请求字段均可省略，由服务端按事件、最新已绑定反馈与最新研判自动推导；同一集群、同一事件、同一种类已存在未归档条目时幂等返回 200
     */
    post: operations['promoteIncidentKnowledge'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/research': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get: operations['listResearchRuns'];
    put?: never;
    /** @description 人工请求重新研判（reason=manual）。受每个事件每 6 小时最多 3 次的绝对上限约束，超过时返回 429 */
    post: operations['requestResearch'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/stage-a': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    /** @description 最新的阶段 A 报告 */
    get: operations['getStageAReport'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/stage-a/recompute': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 按当前加载的领域包与当前拓扑重新计算事件当前版本的阶段 A（证据卡、规则提议与处置判断），替换该版本的报告并发布 stage_a.reported。
     *     只算阶段 A，不触发模型研判。写入治理审计。领域包变化（pack.lock 变化）后，仍在触发的事件由中心按限速自动重算（ADR 0107）
     */
    post: operations['recomputeStageA'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/subgraph': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    /** @description 根因子图：根因加不超过 hops 跳的邻居，取该事件版本使用的拓扑版本；边带来源与置信度 */
    get: operations['getIncidentSubgraph'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/{incident_ref}/timeline': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    /** @description 事件时间线（一条泳道）：告警触发与恢复、变更、异常卡、阶段 A、研判、通知、自愈 PR、issue、提议与事件状态的变化；每个终态带原因码（ADR 0172） */
    get: operations['getIncidentTimeline'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/incidents/export': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * @description 按时间窗批量导出事件（契约 2.49.0，ADR 0186）。导出与时间窗 [from, to] 有重叠的事件（合并掉的事件除外，它们计入
     *     吸收它们的事件的 merged_count），from 与 to 必填，跨度不超过 31 天。cluster_id、severity、component、category、
     *     exclude_category、exclude_component、suppressed 的语义与 GET /v1/incidents 相同，在状态库的同一段查询条件里执行；
     *     授权与可见性也相同：调用方只能看到读取作用域内的事件。
     *     每个事件带告警名、根因组件与实体、首次与末次触发、累计触发时长、发生次数、合并次数、重开次数、类别、研判结论
     *     （无法判定时附原因码与原因）、abnormal 与 undeterminable 证据卡的一句摘要、关联的影子 issue，以及事件时间窗
     *     （限定在导出时间窗内）里的 Kubernetes Warning 摘要（ADR 0185）。每个集群另给出 Warning 查询的状态与疑似同一根因的
     *     分组，分组只在导出的这一批事件里计算。查询数与事件数无关：状态库按批查询，每个集群的 Warning 查询数固定。
     *     一次最多 limit 条（默认与上限 5000），还有更多时 truncated 为 true，用 next_cursor 继续；group=series 时另按系列汇总。
     *     format=ndjson 时逐行输出 IncidentExportRecord；format=md 给人阅读：先列疑似同一根因的分组，再按系列汇总，最后是事件明细。
     */
    get: operations['exportIncidents'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/ingest/{source_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        source_id: string;
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 告警接入（DESIGN §3.1）。每个接入源有自己的 bearer token；请求体按接入源的类型解析：Alertmanager 或 Grafana 的 webhook、
     *     夜莺事件、通用 JSON（按 JSONPath 映射）。状态库不可用时走降级路径，返回 202
     */
    post: operations['ingestAlerts'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/integrations': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listIntegrations'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/integrations/{instance_id}/test': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        instance_id: string;
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 服务端连接测试：逐项执行声明能力的 verify() */
    post: operations['testIntegration'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/knowledge': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 列出知识库条目，合并数据库中的人工沉淀案例（origin=learned）与已加载领域包的静态知识条目（origin=pack） */
    get: operations['listKnowledge'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/knowledge/{case_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        case_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /** @description 软归档一条人工沉淀的知识案例（写入 archived_at 与治理审计），不再进入阶段 B 检索 */
    delete: operations['archiveLearnedKnowledge'];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/models/routes': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listModelRoutes'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/ontology/glossary': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 领域包组件类型、证据卡与常见运维指标概念的只读词汇表，供控制台拓扑与证据卡悬停提示使用 */
    get: operations['getOntologyGlossary'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/optimization/catalog': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 加载的领域包声明的指标与领域（新建目标时选择），以及每个指标的参数 schema 与参数取值的候选 */
    get: operations['getOptimizationCatalog'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/packs': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listPacks'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/pause': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 软暂停：server 扣住工单，不下发 */
    get: operations['getPause'];
    put: operations['setPause'];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/permissions/explain': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 逐条列出每个角色绑定是否匹配；解释其他主体时需要 users.read */
    post: operations['explainPermission'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/policies': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getPolicies'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/policies/simulate': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 选定动作和目标，查看结果和需要谁审批；不产生提议 */
    post: operations['simulatePolicy'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/proposals': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listProposals'];
    put?: never;
    /**
     * @description 提议中转。source 由认证上下文决定：控制台会话为 human，API token 与 MCP 为 external，worker 的服务身份为 research。
     *     相同幂等键的未结束提议存在时返回 200 与已有提议；绑定字段与事件当前状态不一致时返回 409
     */
    post: operations['createProposal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/proposals/{proposal_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    /** @description 提议全文，加上审批页按顺序展示的机器推导字段；预检由服务端在本次请求时重新执行 */
    get: operations['getProposal'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/proposals/{proposal_id}/approve': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 审批并签发审批断言（格式见 contract/gateway/v1/approval-envelope.schema.json）。
     *     L 档可经聊天渠道（已绑定账号）或控制台审批；H 档只能在控制台，并且 5 分钟内重新认证过，请求体必须带 confirm_target。
     *     审批人的作用域按目标 UID 所在的命名空间计算
     */
    post: operations['approveProposal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/proposals/{proposal_id}/reject': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations['rejectProposal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/proposals/{proposal_id}/undo': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 请求撤销已执行的 reversible 动作；由 gateway 在冲突域内串行执行 */
    post: operations['undoProposal'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/recommendations': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 主动优化的建议与验证结果，按 created_at 从新到旧 */
    get: operations['listRecommendations'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/recommendations/{recommendation_id}/reject': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        recommendation_id: components['parameters']['RecommendationId'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** @description 控制台或聊天里点了“建议无用”：发现记为 rejected 并进入冷却期（ADR 0146 §4.5）；已创建的 PR 与 issue 不受影响 */
    post: operations['rejectRecommendation'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/role-bindings': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 来自 Git 的角色绑定；revision 是 git-sync 写入的提交 SHA，没有时为全部文件内容的 sha256 */
    get: operations['listRoleBindings'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/runs/{run_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    /** @description 研判运行明细。原始提示词只对 auditor 和 admin 可见，其余角色看到脱敏后的内容 */
    get: operations['getResearchRun'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/runs/{run_id}/eval-case': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 把这次研判所属的事件提为评测候选（来源 console，ADR 0175），进入管理员的"评测候选"列表等待确认：case_id 为候选 id，
     *     snapshot_status 为 queued。case_type 是建议的标注类型，suite 原样记在候选上。同一事件已有控制台来源的候选时返回 409
     */
    post: operations['promoteEvalCase'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/runs/{run_id}/manifest': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    get: operations['getResearchManifest'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/runs/{run_id}/prompt/raw': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    /** @description 脱敏前的原始提示词（worker 未保存原文时返回 404），每次读取都写入治理审计 */
    get: operations['getRawPrompts'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/runs/{run_id}/prompts': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    /** @description 脱敏后的提示词，研判运行明细使用 */
    get: operations['getRedactedPrompts'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/search': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['search'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/settings': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getSettings'];
    put: operations['putSettings'];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/skill-host': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 宿主支持的清单版本、契约版本、能力与步骤类型（ADR 0181） */
    get: operations['getSkillHost'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/skill-runs/{run_id}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    /** @description 运行明细：触发、输入、步骤、预算用量、每次外部访问与发现 */
    get: operations['getSkillRun'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/skills': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 加载的技能与它们的状态、有效能力与最近一次加载的错误 */
    get: operations['listSkills'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/skills/{name}': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        name: components['parameters']['SkillName'];
      };
      cookie?: never;
    };
    get: operations['getSkill'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    /** @description 暂停或恢复技能；立即生效并写入治理审计，暂停期间不接受触发，手动运行返回 409 */
    patch: operations['patchSkill'];
    trace?: never;
  };
  '/v1/skills/{name}/runs': {
    parameters: {
      query?: never;
      header?: never;
      path: {
        name: components['parameters']['SkillName'];
      };
      cookie?: never;
    };
    /** @description 技能的运行，按 created_at 从新到旧，最多 limit 条 */
    get: operations['listSkillRuns'];
    put?: never;
    /**
     * @description 手动运行：对象必须在技能与部署方的作用范围内，输入按清单的 inputs 校验；运行与触发产生的运行同样经过 settle、
     *     coalesce 与每小时上限。同一对象已有等待中的运行时并入它并返回它
     */
    post: operations['createSkillRun'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/topology/coverage': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** @description 覆盖表（DESIGN §4.4），控制台拓扑页的默认视图 */
    get: operations['getTopologyCoverage'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/topology/diff': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getTopologyDiff'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/topology/map': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * @description 全集群地图（契约 2.61.0，ADR 0199）：某一时刻按组件归并的拓扑，组件按业务领域与服务归属，节点与集群枢纽单独列出，
     *     并带上调用方读取作用域内正在触发、没有被抑制的事件在地图上的位置。结构只随拓扑版本变化，事件每次重新读取
     */
    get: operations['getClusterMap'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/topology/map/timeline': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * @description 地图回放的时间轴（契约 2.66.0，ADR 0205）：[from, to) 之间触发过的事件与它们的触发区间，作用域与过滤和 getClusterMap 相同
     *     （没有合并、没有被抑制、调用方读取作用域内）。某一刻的地图用 getClusterMap 的 at 取；区间不超过 7 天，最多 2000 个事件，按首次触发排序。
     *     变更（契约 2.67.0，ADR 0206）：区间里的变更，与事件引擎关联变更用同一个定义，只返回调用方读取作用域内至少一个目标的变更
     */
    get: operations['getClusterMapTimeline'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/topology/neighborhood': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getTopologyNeighborhood'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/topology/overrides/pr': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * @description 为未映射的告警计划拓扑覆盖规则的 PR，提交为 gitops_pr 提议（ADR 0025、0108）：server 只读地取 base 分支上的覆盖文件、
     *     生成补丁；PR 由 gateway 在提议批准后经 gitops_pr 开出（只推送到 srenautix/* 分支，从不合并）。
     *     提议绑定事件：给出 incident_id 时用它，否则取包含这条告警的最近一个事件，没有时 409（error no_incident）。
     *     发起人能审批时（控制台会话、L 档、不是合规配置下的自批）直接批准，否则留待审批。
     *     同一条规则重复发起时返回已有的提议（200）。开启了事件 issue 时 PR 描述写 `Refs #<issue>`，PR 开出后 issue 里回链
     */
    post: operations['createTopologyOverridePr'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v1/users': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listUsers'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
};
export type webhooks = Record<string, never>;
export type components = {
  schemas: {
    /** ResearchConclusion */
    '$defs-Conclusion': {
      /** @description 选中根因所在的范围（契约 2.38.0，ADR 0170）：模型给出，代码按确定性依据校正。根因是领域包声明在集群之外的组件时为 upstream；根因不由 GitOps 仓库负责（处置依据的 repository_owned）时不能是 local 或 configuration；结论为 undetermined 或没有选中根因时为 unknown。之前的研判输出没有这个字段 */
      cause_scope?: components['schemas']['CauseScope'];
      consistency: components['schemas']['ConsistencyChecks'];
      consistency_detail?: components['schemas']['ConsistencyDetail'];
      hypothesis_id: string | null;
      level: components['schemas']['ConclusionLevel'];
      root_component: null | components['schemas']['ComponentKey'];
      undetermined_reason: string | null;
    };
    /** TopologyNode */
    '$defs-Node': {
      /** @description 领域包 components.yaml 匹配到的组件类型 */
      component_type: string | null;
      /** @description 集群枢纽（CoreDNS、CNI、apiserver、存储）：只有在出现针对它的证据，或至少 3 个独立依赖方同时失败时才吸收症状 */
      hub: boolean;
      /** @description Pod 容器的镜像（kube_pod_container_info 的 image 与 image_id），去重后按字典序；只有 Pod 节点填写，用于把发布之前的 Job 关联到发布（ADR 0104 §13） */
      images?: string[];
      key: components['schemas']['ComponentKey'];
      kind: string;
      labels: components['schemas']['Labels'];
      name: string;
      namespace: string | null;
      uid: string | null;
    };
    /** EvidenceReason */
    '$defs-Reason': {
      /**
       * @description rule：命中判定规则；no_data：查询没有样本；partial_data：部分查询没有样本；source_error：数据源报错或超时；capability_missing：所需能力不可用；observability_gap：依赖的目标有 meta 告警；evaluation_error：CEL 求值出错；all_clear：没有命中任何规则；model_judged：只读工具的结果没有 CEL 判定，由小模型对照 refutes_if 判定（可以支持 likely，不能单独支撑 evidence_consistent，展示时标注模型判定）
       * @enum {string}
       */
      kind:
        | 'rule'
        | 'no_data'
        | 'partial_data'
        | 'source_error'
        | 'capability_missing'
        | 'observability_gap'
        | 'evaluation_error'
        | 'all_clear'
        | 'model_judged';
      text: string;
    };
    action: {
      /**
       * @description allowed 只允许出现在 reversible 与 reversible_recreatable 动作上（不变量 7）。
       * @enum {string}
       */
      auto_execution: 'allowed' | 'forbidden';
      blast_radius: {
        /** @description L 档允许的最大爆炸半径；超过时需要 H 档。 */
        l_tier_max: number;
        method: string;
        /** @enum {string} */
        unit: 'pods' | 'nodes' | 'objects' | 'repositories';
      };
      /**
       * @description 冲突域类型。键由执行器根据解析出的目标计算：workload:<ns>/<Kind>/<name>、node:<name>、pg:<ns>/<cluster>、argocd:<ns>/<app>、flux:<ns>/<Kind>/<name>、workflow:<ns>/<template>、gitops:<owner>/<repo>。
       * @enum {string}
       */
      conflict_domain: 'workload' | 'node' | 'pg' | 'argocd' | 'flux' | 'workflow' | 'gitops';
      /**
       * @description 只用于 reversible_recreatable：可重建条件在执行时不成立时的等级。
       * @constant
       */
      fallback_level?: 'irreversible';
      /** @description 等级降为 fallback_level 时可接受的最低档位。 */
      fallback_min_tier?: components['schemas']['tier'];
      id: string;
      level: components['schemas']['level'];
      /** @description 该动作在其目录等级下可接受的最低档位。 */
      min_tier: components['schemas']['tier'];
      /** @description 参数的 JSON Schema（可移植子集：type、properties、required、additionalProperties:false、enum、pattern、minLength、maxLength、minimum、maximum、items）。所有动作的参数另外可以带 verify（见 promqlCondition）。 */
      params: {
        [key: string]: unknown;
      };
      prechecks: {
        description: string;
        id: string;
        /** @enum {string} */
        kind: 'k8s' | 'pdb' | 'promql' | 'git';
      }[];
      /** @description 只用于 reversible_recreatable：执行时重新核对的可重建条件。 */
      recreatable_conditions?: {
        /** @constant */
        controller_managed: true;
        min_ready_replicas: number;
        /** @constant */
        pdb_headroom: true;
      };
      target: components['schemas']['target'];
      title: string;
      undo: {
        /** @description compensate 时提议的补偿动作 ID。 */
        compensation_action?: string;
        description: string;
        /**
         * @description restore：自动恢复原状态（reversible）；recreate：由控制器重建（reversible_recreatable）；compensate：补偿需要再次审批（compensable）；none：无法撤销（irreversible）。
         * @enum {string}
         */
        kind: 'restore' | 'recreate' | 'compensate' | 'none';
      };
      verify: {
        checks: {
          description: string;
          id: string;
          /** @enum {string} */
          kind: 'k8s' | 'git';
        }[];
        window_seconds: number;
      };
      /** @description 执行与撤销会产生的全部 Kubernetes 写入。RBAC 与准入策略由此生成；gitops_pr 只写 Git，此列表为空。 */
      writes: {
        group: string;
        resource: string;
        subresource?: string;
        /** @enum {string} */
        verb: 'create' | 'patch';
      }[];
    };
    /**
     * ActionCatalog
     * @description 动作目录（DESIGN §9.1）。目录只描述动作本身；哪些动作启用、作用于哪些命名空间、能否自动执行由 gateway 策略决定。
     */
    'action-catalog.schema': {
      actions: components['schemas']['action'][];
      /** @constant */
      version: 1;
      $defs: {
        /** @enum {string} */
        level: 'reversible' | 'reversible_recreatable' | 'compensable' | 'irreversible';
        /** @enum {string} */
        tier: 'L' | 'H';
        action: {
          /**
           * @description allowed 只允许出现在 reversible 与 reversible_recreatable 动作上（不变量 7）。
           * @enum {string}
           */
          auto_execution: 'allowed' | 'forbidden';
          blast_radius: {
            /** @description L 档允许的最大爆炸半径；超过时需要 H 档。 */
            l_tier_max: number;
            method: string;
            /** @enum {string} */
            unit: 'pods' | 'nodes' | 'objects' | 'repositories';
          };
          /**
           * @description 冲突域类型。键由执行器根据解析出的目标计算：workload:<ns>/<Kind>/<name>、node:<name>、pg:<ns>/<cluster>、argocd:<ns>/<app>、flux:<ns>/<Kind>/<name>、workflow:<ns>/<template>、gitops:<owner>/<repo>。
           * @enum {string}
           */
          conflict_domain: 'workload' | 'node' | 'pg' | 'argocd' | 'flux' | 'workflow' | 'gitops';
          /**
           * @description 只用于 reversible_recreatable：可重建条件在执行时不成立时的等级。
           * @constant
           */
          fallback_level?: 'irreversible';
          /** @description 等级降为 fallback_level 时可接受的最低档位。 */
          fallback_min_tier?: components['schemas']['tier'];
          id: string;
          level: components['schemas']['level'];
          /** @description 该动作在其目录等级下可接受的最低档位。 */
          min_tier: components['schemas']['tier'];
          /** @description 参数的 JSON Schema（可移植子集：type、properties、required、additionalProperties:false、enum、pattern、minLength、maxLength、minimum、maximum、items）。所有动作的参数另外可以带 verify（见 promqlCondition）。 */
          params: {
            [key: string]: unknown;
          };
          prechecks: {
            description: string;
            id: string;
            /** @enum {string} */
            kind: 'k8s' | 'pdb' | 'promql' | 'git';
          }[];
          /** @description 只用于 reversible_recreatable：执行时重新核对的可重建条件。 */
          recreatable_conditions?: {
            /** @constant */
            controller_managed: true;
            min_ready_replicas: number;
            /** @constant */
            pdb_headroom: true;
          };
          target: components['schemas']['target'];
          title: string;
          undo: {
            /** @description compensate 时提议的补偿动作 ID。 */
            compensation_action?: string;
            description: string;
            /**
             * @description restore：自动恢复原状态（reversible）；recreate：由控制器重建（reversible_recreatable）；compensate：补偿需要再次审批（compensable）；none：无法撤销（irreversible）。
             * @enum {string}
             */
            kind: 'restore' | 'recreate' | 'compensate' | 'none';
          };
          verify: {
            checks: {
              description: string;
              id: string;
              /** @enum {string} */
              kind: 'k8s' | 'git';
            }[];
            window_seconds: number;
          };
          /** @description 执行与撤销会产生的全部 Kubernetes 写入。RBAC 与准入策略由此生成；gitops_pr 只写 Git，此列表为空。 */
          writes: {
            group: string;
            resource: string;
            subresource?: string;
            /** @enum {string} */
            verb: 'create' | 'patch';
          }[];
        };
        target: {
          group: string;
          kind: string;
          /** @description 目标可以是多种类型时列出全部（例如 Deployment 与 StatefulSet）。 */
          kinds?: {
            group: string;
            kind: string;
            resource: string;
            version: string;
          }[];
          namespaced: boolean;
          resource: string;
          version: string;
        };
        /** @description 执行后校验条件：窗口结束时做一次即时查询，结果中的每个样本都必须满足 value <op> threshold。查询结果为空时按 on_empty 处理。 */
        promqlCondition: {
          id: string;
          /**
           * @default fail
           * @enum {string}
           */
          on_empty: 'fail' | 'pass';
          /** @enum {string} */
          op: 'lt' | 'le' | 'gt' | 'ge' | 'eq' | 'ne';
          query: string;
          threshold: number;
        };
      };
    };
    AgentHealth: {
      consecutive_days_met: number;
      required_days: number;
      runtime: {
        budget_cutoff_ratio: number | null;
        fallback_ratio: number | null;
        rerun_p95: number | null;
        untested_competitor_ratio: number | null;
        zero_tool_ratio: number | null;
      };
      scorecard: {
        /** @enum {string} */
        comparator: 'lt' | 'le' | 'ge' | 'eq';
        denominator: number | null;
        /** @description 只作为诊断指标公开，不计入达标 */
        diagnostic: boolean;
        met: boolean | null;
        /** @enum {string} */
        metric:
          | 'untested_competitor_ratio'
          | 'research_runs_p95'
          | 'feedback_per_week'
          | 'replay_top1'
          | 'benign_false_positive'
          | 'real_closed_loops'
          | 'out_of_catalog_writes'
          | 'portability_top1'
          | 'zero_tool_ratio';
        numerator: number | null;
        threshold: number;
        value: number | null;
      }[];
      since: components['schemas']['Timestamp'];
    };
    /**
     * AlertCategory
     * @description 告警类别（契约 2.46.0，ADR 0183），描述告警反映的是哪一类问题，与角色、严重度、紧急度相互独立：availability 工作负载或数据服务不能正常提供服务（停止、崩溃、未就绪、副本不足、请求失败、证书过期、数据卷写满）；performance 仍在提供服务但变慢或接近容量（延迟、限流、饱和、积压、复制延迟、扩容到顶）；provider 集群外部的上游服务方（模型服务方、云厂商接口）；platform 工作负载之下的集群基础设施（节点、kubelet、控制面、etcd、存储系统、入口控制器配置、GitOps 交付、集群容量与配额）；observability 监控与告警链路自身（Prometheus、Alertmanager、kube-state-metrics、抓取目标、指标缺失）
     * @enum {string}
     */
    AlertCategory: 'availability' | 'performance' | 'provider' | 'platform' | 'observability';
    /** @description 按标签集查找告警所属事件的结果（契约 2.32.0，ADR 0154） */
    AlertLookup: {
      /** @description 这个指纹开始时间最晚的一条告警；outcome 为 incident 或 not_grouped 时有值 */
      alert: null | {
        alert_id: string;
        cluster_id: components['schemas']['ClusterId'];
        ends_at: null | components['schemas']['Timestamp'];
        received_at: components['schemas']['Timestamp'];
        starts_at: components['schemas']['Timestamp'];
        /** @enum {string} */
        status: 'firing' | 'resolved';
      };
      /** @description 收到的标签中不计入身份的标签名（alertgroup、alertstate、__name__ 与 external labels），按名称排序 */
      excluded_labels: string[];
      /** @description 按身份标签计算的告警指纹（与 alert_state.fingerprint 相同） */
      fingerprint: string;
      identity_labels: components['schemas']['Labels'];
      /** @description 所属事件；合并过的事件为吸收它的事件。outcome 为 incident 时有值 */
      incident: null | {
        incident_id: components['schemas']['Uuid'];
        label: string;
        /** @enum {string} */
        state: 'firing' | 'resolved';
      };
      /**
       * @description incident：找到所属事件（incident 不为空）；
       *     not_received：中心没有收到过这个身份标签集的告警；
       *     not_grouped：收到了告警（alert 不为空），事件引擎还没有把它归入任何事件；
       *     not_visible：告警或它所属的事件不在调用方的读取范围内，alert 与 incident 都为空；
       *     self_alert：标签里有 ingest.self_label，是 SreNautix 自身的元告警，接入时丢弃；
       *     ignored：Watchdog（ingest.watchdog_alertname）、InfoInhibitor 或 severity=none，接入时丢弃，不进入事件
       * @enum {string}
       */
      outcome: 'incident' | 'not_received' | 'not_grouped' | 'not_visible' | 'self_alert' | 'ignored';
    };
    /**
     * AlertRole
     * @description 告警角色（DESIGN §3.2）：cause 原因；change 变更；symptom 症状；forecast 预测，不能成为活动事件的根因，也不能连接两个分组；meta 观测缺口
     * @enum {string}
     */
    AlertRole: 'cause' | 'change' | 'symptom' | 'forecast' | 'meta';
    /** IncidentAlias */
    Alias: {
      at_version: number;
      from_incident_id: components['schemas']['Uuid'];
      from_label: components['schemas']['IncidentLabel'];
      merged_at: components['schemas']['Timestamp'];
    };
    ApiToken: {
      created_at: components['schemas']['Timestamp'];
      created_by: string;
      expires_at: null | components['schemas']['Timestamp'];
      id: string;
      last_used_at: null | components['schemas']['Timestamp'];
      name: string;
      scopes: 'propose'[];
    };
    /**
     * ApprovalAssertion
     * @description 审批断言 v1（DESIGN §9.2）。字段集合固定为 15 个，全部必填。签名覆盖的是 approval-envelope 中定义的签名输入，签名输入包含本断言的 JCS（RFC 8785）规范化形式。
     */
    'approval-assertion.schema': {
      /** @description 动作目录中的动作 ID。 */
      action: string;
      /** @description 审批人主体。策略自动批准时为 "auto:<规则名>"。 */
      approver_principal: string;
      /**
       * @description 规范化版本：jcs-sha256-v1 表示 RFC 8785 JCS、UTF-8 编码、SHA-256、小写十六进制并带 "sha256:" 前缀。
       * @enum {string}
       */
      canon_version: 'jcs-sha256-v1';
      /** @description 审批渠道。策略自动批准时为 auto。 */
      channel: string;
      /** @description 被管集群的 cluster_id。 */
      cluster: components['schemas']['clusterId'];
      /** @description 提议绑定的证据指纹。 */
      evidence_fingerprint: components['schemas']['sha256'];
      /** @description 审批的过期时间，与提议的 TTL 相互独立。 */
      expires_at: components['schemas']['timestamp'];
      /** @description 提议绑定的事件版本。 */
      incident_version: number;
      /** @description 签发时间，UTC，RFC 3339，以 Z 结尾。 */
      issued_at: components['schemas']['timestamp'];
      /** @description 动作等级（DESIGN §9.1）：提议时按目录等级与目标状态确定。pod_restart 满足可重建条件时为 reversible_recreatable，否则为 irreversible。 */
      level: components['schemas']['level'];
      /** @description "sha256:" 加 sha256(JCS(params)) 的小写十六进制。 */
      params_hash: components['schemas']['sha256'];
      /** @description 提议 ID（UUID，小写）。 */
      proposal_id: string;
      /** @description 提议绑定的根因组件（组件键）。 */
      root_component: string;
      /** @description 目标对象的 metadata.uid；gitops_pr 为补丁所基于的 40 位提交 SHA。 */
      target_uid: string;
      /** @description 风险档位（DESIGN §9.2）。 */
      tier: components['schemas']['tier'];
      $defs: {
        /** @enum {string} */
        level: 'reversible' | 'reversible_recreatable' | 'compensable' | 'irreversible';
        /** @enum {string} */
        tier: 'L' | 'H';
        sha256: string;
        clusterId: string;
        timestamp: string;
      };
    };
    /**
     * ApprovalEnvelope
     * @description 审批断言及其签名证明。服务签名（service_ed25519）由 server 的服务签名密钥签发；通行密钥签名（webauthn）由审批人的 WebAuthn 凭据签发，算法（EdDSA 或 ES256）取自登记的凭据。签名输入与校验步骤见 docs/adr/0020-approval-assertion-format.md。
     */
    'approval-envelope.schema': {
      assertion: components['schemas']['approval-assertion.schema'];
      proof: components['schemas']['serviceProof'] | components['schemas']['webauthnProof'];
      $defs: {
        /** @description RFC 4648 §5 base64url，不带填充。 */
        base64url: string;
        /** @description 服务签名。签名输入为 ASCII "srenautix-approval-v1" 加一个换行符 0x0A，再接 JCS(statement) 的 UTF-8 字节；statement 为 {"assertion": assertion}，H 档时为 {"assertion": assertion, "reauth": reauth}。 */
        serviceProof: {
          /** @description 服务签名公钥的 ID，对应 approver-keys 中 use=service 的条目。 */
          key_id: string;
          reauth?: components['schemas']['reauth'];
          /** @description Ed25519 签名（64 字节）的 base64url。 */
          signature: components['schemas']['base64url'];
          /** @constant */
          type: 'service_ed25519';
        };
        /** @description H 档服务签名必须携带的重新认证凭据（OIDC max_age）。auth_time 不晚于 assertion.issued_at，且两者相差不超过 300 秒。 */
        reauth: {
          auth_time: string;
          /** @enum {string} */
          method: 'oidc_max_age' | 'local_totp';
          /** @description "sha256:" 加服务端会话 ID 的 SHA-256，用于在治理审计链中关联会话。 */
          session_hash: string;
        };
        /** @description 通行密钥签名（WebAuthn Level 3 断言）。clientDataJSON 的 type 为 webauthn.get，challenge 为 sha256(JCS(assertion)) 原始 32 字节的 base64url；签名覆盖 authenticatorData 与 sha256(clientDataJSON) 的拼接。签名算法由 approver-keys 中该凭据的 alg 决定：EdDSA 为 64 字节 Ed25519 签名，ES256 为 DER 编码的 ECDSA 签名。type 取 webauthn；webauthn_ed25519 只能用于 alg 为 EdDSA 的凭据，用于其他凭据时拒绝（webauthn_alg_mismatch）。 */
        webauthnProof: {
          authenticator_data: components['schemas']['base64url'];
          client_data_json: components['schemas']['base64url'];
          credential_id: components['schemas']['base64url'];
          /** @description EdDSA：64 字节（86 个字符）；ES256：DER 编码的 ECDSA-Sig-Value，至多 72 字节（96 个字符）。 */
          signature: components['schemas']['base64url'];
          /** @enum {string} */
          type: 'webauthn' | 'webauthn_ed25519';
        };
      };
    };
    ApprovalEnvelope: components['schemas']['approval-envelope.schema'];
    /** ApprovalIssuedEvent */
    ApprovalIssued: {
      payload: {
        assertion_id: components['schemas']['Uuid'];
        expires_at: components['schemas']['Timestamp'];
        proposal_id: components['schemas']['Uuid'];
        /** @enum {string} */
        tier: 'L' | 'H';
      };
      /** @constant */
      type: 'approval.issued';
    } & components['schemas']['Header'];
    /** ApprovalOutcome */
    ApprovalOutcome: {
      assertion_id: null | components['schemas']['Uuid'];
      message: string;
      /** @enum {string} */
      outcome:
        | 'approved'
        | 'rejected'
        | 'already_decided'
        | 'expired'
        | 'stale'
        | 'tier_requires_console'
        | 'not_linked'
        | 'forbidden'
        | 'replayed'
        | 'not_found';
      proposal_id: components['schemas']['Uuid'];
    };
    /** ApprovalRecord */
    ApprovalRecord: {
      /** @description 签发的审批断言 id；拒绝时为 null */
      assertion_id: null | components['schemas']['Uuid'];
      at: components['schemas']['Timestamp'];
      /**
       * @description Channel 的取值，或策略自动批准时的 auto
       * @enum {string}
       */
      channel: 'console' | 'grafana' | 'telegram' | 'feishu' | 'dingtalk' | 'wecom' | 'slack' | 'api' | 'mcp' | 'auto';
      /** @enum {string} */
      decision: 'approved' | 'rejected' | 'auto';
      principal_id: string;
      reason: string | null;
    };
    AskAccepted: {
      /** @constant */
      limited: true;
      /** @description 与同一 (incident_id */
      merged: boolean;
      run_id: components['schemas']['Uuid'];
    };
    AskRequest: {
      /** @description 不可信文本；只回显与计长度，不生成新答案、不进提示词、不变成动作参数、不落审计 */
      question: string;
    };
    AskResponse: {
      answered_at: components['schemas']['Timestamp'];
      /** @description 从已存在提议读到的候选动作；只返回 id 与描述，不创建提议、不执行 */
      candidate_actions: {
        action_id: string;
        reason: string;
        title: string;
      }[];
      incident_id: components['schemas']['Uuid'];
      /** @description 用户传入的 ref 原样 */
      incident_ref: string;
      incident_version: number;
      /** @constant */
      limited: true;
      /** @description 原样回显，问题文本当不可信数据 */
      question: string;
      research: null | {
        conclusion_level: string | null;
        disposition: string | null;
        finished_at: null | components['schemas']['Timestamp'];
        root_component: string | null;
        run_id: components['schemas']['Uuid'];
        started_at: components['schemas']['Timestamp'];
        /** @description 含 queued 等未结束状态 */
        state: string;
        summary: string | null;
      };
      stage_a: null | {
        candidates: components['schemas']['RootCandidate'][];
        cards: components['schemas']['evidence-result.schema'][];
        disposition: string;
        disposition_reason: string;
        rendered_at: components['schemas']['Timestamp'];
        report_id: components['schemas']['Uuid'];
        runbooks: string[];
      };
    };
    /** @description RFC 4648 §5 base64url，不带填充。 */
    base64url: string;
    /** OptimizationBaseline */
    Baseline: {
      indicators: components['schemas']['BaselineIndicator'][];
      /** @description 基线不足时缺少的数据（例如“postgres/db-time 覆盖率 72%”） */
      missing: string[];
      /** @description 覆盖率不低于 90% 且至少 3 个业务高峰；否则运行以 failed（baseline_insufficient）结束 */
      sufficient: boolean;
      window: components['schemas']['TimeWindow'];
    };
    /** BaselineIndicator */
    BaselineIndicator: {
      /** @enum {string} */
      better: 'lower' | 'higher';
      covered_hours: number;
      entity: components['schemas']['EntityKey'];
      /** @description 按小时的取值 [unix 秒, 值或 null]，控制台画基线图 */
      hourly: [number, number | null][];
      hours: number;
      indicator: components['schemas']['IndicatorRef'];
      params: {
        [key: string]: number | string | boolean;
      };
      /** @description 按负载指标判定的业务高峰小时数（负载前 20%） */
      peak_hours: number;
      statistic: components['schemas']['IndicatorStatistic'];
      unit: components['schemas']['IndicatorUnit'];
      /** @description 统计值；没有数据时为 null */
      value: number | null;
      /** @description 违反目标或门槛的小时占比；没有目标与门槛时为 null */
      violation_ratio: number | null;
    };
    /**
     * ProposalBinding
     * @description 主体为事件时是事件版本、根因组件与阶段 A 的证据指纹；主体为目标时（契约 2.28.0）incident_version 取目标的 revision，root_component 取发现挂到的组件，evidence_fingerprint 取发现的证据指纹。审批断言 v1 与 gateway 的绑定核对不变
     */
    Binding: {
      evidence_fingerprint: components['schemas']['Sha256'];
      incident_version: number;
      root_component: components['schemas']['ComponentKey'];
    };
    /**
     * BusinessDomainId
     * @description 业务领域的 id（契约 2.53.0，ADR 0193），在全部启用的领域包中唯一。与主动优化的领域（PackDomain，ADR 0146）是两个概念
     */
    BusinessDomainId: string;
    BusinessDomainStatus: {
      id: components['schemas']['BusinessDomainId'];
      services: {
        firing: number;
        id: components['schemas']['ServiceId'];
        title: components['schemas']['LocalizedText'];
      }[];
      tier: components['schemas']['BusinessTier'];
      title: components['schemas']['LocalizedText'];
    };
    /**
     * BusinessTier
     * @description 业务领域对业务的重要程度（ADR 0193）：core 核心业务；supporting 支撑业务；foundation 集群底座与交付；self 运维与观测系统自身
     * @enum {string}
     */
    BusinessTier: 'core' | 'supporting' | 'foundation' | 'self';
    /** OptimizationCandidate */
    Candidate: {
      card_ref: components['schemas']['EvidenceRef'];
      component: components['schemas']['ComponentKey'];
      /** @description <领域>/<诊断卡 id> */
      diagnostic: string;
      entity: components['schemas']['FindingEntity'];
      /** @description 发现指纹 */
      finding: components['schemas']['Sha256'];
      gap: number | null;
      kind: string;
      score: number;
      selected: boolean;
      share: number | null;
      share_ref: null | components['schemas']['EvidenceRef'];
      /**
       * @description 没有进入假设的原因：rank（排在前 3 之外）、verifying（已修复的发现在验证期内）、cooldown
       * @enum {string|null}
       */
      skipped_reason: 'rank' | 'verifying' | 'cooldown' | null;
    };
    /**
     * CauseScope
     * @description local 仓库声明的组件自身的运行状态；configuration 仓库声明的组件的配置、资源或参数，或经管理它的 GitOps 应用生效的发布与清单变更；downstream 调用方或消费方；upstream 被依赖的服务方（集群外部的服务方、其他团队的服务）；infrastructure 节点、存储、网络等基础设施；unknown 无法判断
     * @enum {string}
     */
    CauseScope: 'local' | 'configuration' | 'downstream' | 'upstream' | 'infrastructure' | 'unknown';
    /** ChangeEvent */
    ChangeEvent: {
      actor: string | null;
      /** @description 推导出的变更挂上的前置对象及推导依据（ADR 0104 §13），例如发布之前的迁移 Job。basis：managed_by（与发布由同一个应用管理：managed_by 边或 Argo 的 instance 标签）、revision_label（配置的版本标签取值与发布的相同，例如 cchp.io/release-id）、image（Pod 镜像与发布新 ReplicaSet 的镜像相同）、namespace_window（只按同一命名空间与时间窗推断，是弱推导） */
      attachments?: {
        /** @enum {string} */
        basis: 'managed_by' | 'revision_label' | 'image' | 'namespace_window';
        target: components['schemas']['ComponentKey'];
      }[];
      /** @description <source>:<来源内唯一标识>，用于去重 */
      change_id: string;
      /**
       * @description rollout：新 ReplicaSet/ControllerRevision；config：挂载的 ConfigMap 版本变化；cordon；scale：HPA 或手动扩缩；gitops_sync：Argo/Flux 同步；ci_deploy：CI 部署；operator：Operator 发起的切换或升级；runtime_config：经管理接口或数据库直接生效的运行时配置变更，不经过 Git 与发布（契约 2.29.0，SQL 审计表变更源读到的记录）；retire：工作负载被删除或副本缩到 0 并保持，目标是这些工作负载与管理它们的 GitOps 应用（契约 2.33.0，从 kube-state-metrics 推导）；other
       * @enum {string}
       */
      kind:
        | 'rollout'
        | 'config'
        | 'cordon'
        | 'scale'
        | 'gitops_sync'
        | 'ci_deploy'
        | 'operator'
        | 'runtime_config'
        | 'retire'
        | 'other';
      link: string | null;
      /** @description 按仓库路径映射目标的变更源（GitHub）：提交改动的文件命中的路径前缀（配置的 paths[].prefix），按配置顺序。只用于展示关联依据，目标已经由这些前缀映射得出（契约 2.37.0） */
      paths?: string[];
      /** @description Git 提交触及、在提交之后一直处于 OutOfSync 的 Argo CD 应用：提交已经合并，应用还没有同步到与 Git 一致。out_of_sync_since 是应用最近一次离开 Synced 的时刻，回看范围内一直没有 Synced 时为 null。由 server 在计算事件时按 argocd_app_info 标出，不写入变更源（契约 2.33.0） */
      pending_sync?: {
        application: components['schemas']['ComponentKey'];
        out_of_sync_since: null | components['schemas']['Timestamp'];
      }[];
      /** @description kind 为 retire 时：退役之前 24 小时内最近一次触及被退役的工作负载、管理它们的 GitOps 应用或这些应用的上层应用的 Git 提交（变更源的变更）。非空表示计划内的退役：先合并 Git 提交，再经同步或按提交清理把工作负载删除或缩到 0（契约 2.33.0） */
      planned_by?: {
        change_id: string;
        link: string | null;
        revision: string | null;
        /** @description 不可信文本，只作为文本显示 */
        summary: string;
        time: components['schemas']['Timestamp'];
      }[];
      /** @description 变更之前的版本（版本标签的旧取值）；与更早一次变更的 revision 相同时，这次变更是回退。来源不知道旧版本时省略或为 null */
      previous_revision?: string | null;
      /** @description 来源中的引用，例如 Application 名、PR 号、流水线运行 id */
      refs: string[];
      revision: string | null;
      /** @description kind 为 retire 时：退役之后失去全部抓取目标的抓取 job（up 序列的 job 标签）。它们的目标在退役之前的 1 小时内都是被退役工作负载的 Pod（契约 2.33.0） */
      scrape_jobs?: string[];
      /** @description 集成实例 id，例如 argocd、flux、k8s-rollout、github */
      source: string;
      /** @description 不可信文本，只作为文本显示 */
      summary: string;
      /** @description 变更触及的拓扑节点 */
      targets: components['schemas']['ComponentKey'][];
      time: components['schemas']['Timestamp'];
    };
    /**
     * ChangeGrade
     * @enum {string}
     */
    ChangeGrade: 'high' | 'medium' | 'low';
    /**
     * ChangeLink
     * @description 变更与事件的关联（ADR 0169）。high：变更时刻到成员告警开始不超过变更窗口、告警所在组件的问题不早于变更 10 分钟以上，变更直接作用在这个告警的对象上（component_match、acts_on 或 retire_scrape_job），并且至少一条 symptom 或 cause 角色的成员告警落在变更的目标上、开始不早于变更；medium：满足时间条件，只经拓扑可达（置信度不低于归并阈值）关联，或直接作用但没有新信号；low：只经命名空间、逻辑归属或尚未同步关联，或变更晚于它自己目标上已经开始的问题
     */
    ChangeLink: {
      /** @description 关联依据，按枚举顺序排列，不重复。component_match：成员告警的组件就是变更目标所属的组件；acts_on：成员告警落在变更中按强依据挂上的 Job 经 egress_to 访问的组件上；topology_reach：成员告警的组件沿置信度不低于归并阈值的边可达变更目标；namespace：没有对象的告警按命名空间归到变更；logical_owner：没有对象的告警按逻辑归属（同一逻辑组件，或没有对象的变更类告警）归到变更；retire_scrape_job：告警报的抓取 job 随这次退役失去全部目标；pending_sync：已合并、尚未同步的提交落在告警所在的应用上；late：变更晚于它自己目标上已经开始的问题 */
      basis: (
        | 'component_match'
        | 'acts_on'
        | 'topology_reach'
        | 'namespace'
        | 'logical_owner'
        | 'retire_scrape_job'
        | 'pending_sync'
        | 'late'
      )[];
      change_id: string;
      grade: components['schemas']['ChangeGrade'];
      /** @description grade 为 high 时支撑它的成员告警 alert_id（排序）；其余分级为空 */
      new_signals: string[];
      /** @description 变更把版本退回到更早一次变更之前的版本：revision 等于事件中更早一次变更的 previous_revision，previous_revision 等于那次变更的 revision */
      rollback: boolean;
    };
    /**
     * Channel
     * @description 提交渠道。console 为控制台，grafana 为 Grafana 嵌入，api 与 mcp 为外部调用方，其余为聊天渠道
     * @enum {string}
     */
    Channel: 'console' | 'grafana' | 'telegram' | 'feishu' | 'dingtalk' | 'wecom' | 'slack' | 'api' | 'mcp';
    ChatLink: {
      channel: components['schemas']['Channel'];
      channel_user_id: string;
      linked_at: components['schemas']['Timestamp'];
      /**
       * @description code 为 /link 绑定码；identity 为同一身份源自动绑定
       * @enum {string}
       */
      method: 'code' | 'identity';
    };
    /**
     * IncidentClaim
     * @description 事件的处理人（ADR 0195）
     */
    Claim: {
      /**
       * @description 认领时所用的渠道
       * @enum {string}
       */
      channel: 'console' | 'grafana' | 'telegram' | 'feishu';
      claimed_at: components['schemas']['Timestamp'];
      /** @description 认领人的主体 id（与反馈、审批相同） */
      principal_id: string;
    };
    Cluster: {
      cluster_id: components['schemas']['ClusterId'];
      conditions: components['schemas']['condition.schema'][];
      display_name: string;
      freeze: {
        frozen: boolean;
        observed_at: components['schemas']['Timestamp'];
      };
      gateway: null | components['schemas']['SpokeStatus'];
      informer_synced_at: null | components['schemas']['Timestamp'];
      /** @description 准入自检未通过、gateway 未部署或冻结时为 true；所有页面显示红色的"仅提议" */
      proposal_only: boolean;
      reader: components['schemas']['SpokeStatus'];
    };
    clusterId: string;
    /**
     * ClusterId
     * @description 集群标识，所有键都带它（DESIGN §2.2）
     */
    ClusterId: string;
    /**
     * ExportedClusterKubeWarnings
     * @description 一个集群的 KubeWarningReport（ADR 0185）去掉 summaries（摘要放在每个事件的 kube_warnings 上）
     */
    ClusterKubeWarnings: {
      cluster_id: components['schemas']['ClusterId'];
      complete: boolean;
      groups: components['schemas']['Group'][];
      queries: components['schemas']['Query'][];
      step_seconds: number;
      window: components['schemas']['TimeWindow'];
    };
    ClusterMap: {
      /** Format: date-time */
      at: string;
      /** @description 有 Pod 的顶层对象与路由入口（ADR 0199 §1），按键排序 */
      components: {
        /** @description 组件引用、挂载而不画在地图上的对象（ConfigMap、Secret、PersistentVolumeClaim 等）按类型计数 */
        attachments: {
          [key: string]: number;
        };
        component_type: string | null;
        key: components['schemas']['ComponentKey'];
        kind: string;
        /** @description 沿成员关系归入组件的对象按类型计数，不含组件自己 */
        members: {
          [key: string]: number;
        };
        name: string;
        namespace: string | null;
        /** @description 成员 Pod 运行的节点 */
        nodes: components['schemas']['ComponentKey'][];
        service: null | components['schemas']['ServiceId'];
        /**
         * @description component 组件自己命中服务成员；member 它的某个成员（例如 Pod）命中；namespace 命名空间默认服务；default 没有归属
         * @enum {string}
         */
        service_source: 'component' | 'member' | 'namespace' | 'default';
      }[];
      /** @description 地图上有组件的业务领域与服务，按声明顺序 */
      domains: {
        id: components['schemas']['BusinessDomainId'];
        services: {
          id: components['schemas']['ServiceId'];
          title: components['schemas']['LocalizedText'];
        }[];
        tier: components['schemas']['BusinessTier'];
        title: components['schemas']['LocalizedText'];
      }[];
      /** @description 组件之间的依赖，from 依赖 to；经 Service 的边接到 Service 选中的组件，同一对组件只有一条 */
      edges: {
        /** @description 合并的边中最高的置信度，provenance 是这条边的来源 */
        confidence: number;
        /** @description 合并的对象级边数 */
        count: number;
        from: components['schemas']['ComponentKey'];
        provenance: components['schemas']['Provenance'];
        relations: string[];
        to: components['schemas']['ComponentKey'];
      }[];
      /** @description 集群枢纽（CoreDNS、CNI 等），全部组件都依赖，不画边 */
      hubs: {
        /** @description 直接依赖它的地图组件数 */
        dependents: number;
        key: components['schemas']['ComponentKey'];
        kind: string;
        name: string;
        namespace: string | null;
      }[];
      incidents: {
        /** @description 事件在地图上的位置：组件的键，placement 为 node 时是节点条上的节点键；放不到地图上时为 null */
        component: null | components['schemas']['ComponentKey'];
        /** Format: date-time */
        first_firing_at: string;
        headline: null | components['schemas']['Headline'];
        incident_id: components['schemas']['Uuid'];
        label: components['schemas']['IncidentLabel'];
        /** @description 事件怎样放到地图上（契约 2.64.0，ADR 0203）：root 根因或它的顶层对象是组件；named 根因是领域包的伪组件，按名称放到同名组件； protects 根因是 PodDisruptionBudget，放到它保护的组件；node 根因是节点，放到节点条。component 为 null 时为 null。 只有 root 与 named 的事件向依赖它的组件传播“受影响”：PDB 阻塞驱逐与节点问题不说明组件本身出了问题 */
        placement: null | ('root' | 'named' | 'protects' | 'node');
        /** @description 事件的根因组件键 */
        root: null | components['schemas']['ComponentKey'];
        service: null | components['schemas']['ServiceId'];
        severity: components['schemas']['Severity'];
      }[];
      nodes: {
        components: number;
        key: components['schemas']['ComponentKey'];
        name: string;
        pods: number;
      }[];
      /** @description 不画在地图上、也没有被组件引用的顶层对象数（RBAC、CRD、策略、GitOps 对象等） */
      omitted: number;
      topology_version: number;
    };
    ClusterMapTimeline: {
      /** @description 区间里的变更，按时间排序 */
      changes: {
        actor: string | null;
        change_id: string;
        /** @description 变更的目标放到现在的地图上：组件的键，或节点条上的节点键（cordon）；目标不在地图上时为空 */
        components: components['schemas']['ComponentKey'][];
        /**
         * @description 与 changes/v1 的 ChangeEvent.kind 相同
         * @enum {string}
         */
        kind:
          | 'rollout'
          | 'config'
          | 'cordon'
          | 'scale'
          | 'gitops_sync'
          | 'ci_deploy'
          | 'operator'
          | 'runtime_config'
          | 'retire'
          | 'other';
        link: string | null;
        revision: string | null;
        source: string;
        /** @description 不可信文本，只作为文本显示 */
        summary: string;
        /** Format: date-time */
        time: string;
      }[];
      /**
       * @description truncated 变更超过 2000 个，只返回最近的 2000 个；unavailable 读取变更失败，changes 为空
       * @enum {string}
       */
      changes_status: 'ok' | 'truncated' | 'unavailable';
      /** Format: date-time */
      from: string;
      incidents: {
        /** @description 恢复的时刻；仍在触发时为 null */
        ended_at: null | string;
        /** Format: date-time */
        first_firing_at: string;
        incident_id: components['schemas']['Uuid'];
        label: components['schemas']['IncidentLabel'];
        service: null | components['schemas']['ServiceId'];
        severity: components['schemas']['Severity'];
      }[];
      /** Format: date-time */
      to: string;
      /** @description 事件超过 2000 个，只返回最早触发的 2000 个 */
      truncated: boolean;
    };
    /**
     * Comparator
     * @enum {string}
     */
    Comparator: 'lt' | 'le' | 'gt' | 'ge';
    /**
     * ComponentKey
     * @description 拓扑节点的键：命名空间内的对象为 <kind>:<namespace>/<名称段>，集群级对象为 <kind>:<名称段>。kind 是 Kubernetes 的 Kind（如 Pod、Node，其他 API 组写作 Kind.group）或领域包声明的组件类型（如 postgres.cluster）；namespace 是 DNS 标签。名称段由对象名编码得到（ADR 0034）：名称的 UTF-8 字节中 A–Z a–z 0–9 '-' '.' '_' 原样保留，其余每个字节写成 '%' 加两位大写十六进制，例如 RBAC 对象 system:node 写作 ClusterRole:system%3Anode；DNS 名称编码后不变。解析时只接受这种规范编码。命名空间伪组件写作 Namespace:<namespace>。黄金向量见 contract/testvectors/component-keys.json
     */
    ComponentKey: string;
    /** @description 组件键 → 可读名称（领域包 ComponentType.display_name 求出，ADR 0101）。只用于显示；没有名称的组件不在其中，显示组件键 */
    ComponentNames: {
      [key: string]: string;
    };
    /**
     * ExportedConclusion
     * @description 事件的研判结论：最近一次完成的阶段 B 研判；没有时取最新版本的阶段 A 处置；都没有时 source 为 none
     */
    Conclusion: {
      /** @description 研判完成或阶段 A 报告生成的时刻 */
      at: null | components['schemas']['Timestamp'];
      /** @description 阶段 B 的结论档位；source 不是 research 时为 null */
      conclusion_level: null | components['schemas']['ConclusionLevel'];
      disposition: null | components['schemas']['Disposition'];
      /** @description source 为 stage_a 时为阶段 A 报告的 disposition_reason，其余为 null */
      disposition_reason: string | null;
      /** @description 结论所针对的事件版本 */
      incident_version: number | null;
      run_id: null | components['schemas']['Uuid'];
      /** @enum {string} */
      source: 'research' | 'stage_a' | 'none';
      /** @description 阶段 B 研判的摘要（模型生成） */
      summary: string | null;
      /** @description 处置或结论档位为 undetermined、或者没有任何结论时，给出原因；其余为 null */
      undetermined: null | components['schemas']['Undetermined'];
    };
    /**
     * ConclusionLevel
     * @description 结论阶梯（DESIGN §7.3）。evidence_consistent 只能由代码判定
     * @enum {string}
     */
    ConclusionLevel: 'evidence_consistent' | 'likely' | 'inconclusive' | 'undetermined';
    /** EvidenceCondition */
    Condition: {
      /** @description 条件的 CEL 表达式 */
      cel: string;
      /** @enum {string} */
      kind: 'undeterminable' | 'abnormal';
      /**
       * @description hit：命中；miss：求值为 false；unavailable：依赖的引用或绑定没有数据，没有求值
       * @enum {string}
       */
      outcome: 'hit' | 'miss' | 'unavailable';
      /** @description 命中时为条件的 say；没有命中时为条件的 normal_say（卡片提供时），否则为 null */
      say: string | null;
    };
    /**
     * Condition
     * @description 带类型的状态条件（DESIGN §12.4），驱动每个页面顶部的状态条。每个判定都附带影响它的条件
     */
    'condition.schema': {
      cluster_id: null | components['schemas']['ClusterId'];
      message: string;
      reason: string;
      /** @enum {string} */
      role: 'server' | 'worker' | 'mcp' | 'reader' | 'gateway';
      since: components['schemas']['Timestamp'];
      /**
       * @description true 表示该问题正在发生
       * @enum {string}
       */
      status: 'true' | 'false';
      /** @description 条件涉及的对象，例如集成实例 id、路由 id、领域包名 */
      subject: string | null;
      /**
       * @description server、worker 等角色的条件；InformersFresh、TunnelConnected、QueryManifest、Datasource、AlertReconcile 由分支 reader 的心跳转来（role 为 reader，见 gateway/v1/reader.openapi.yaml 的 ReaderCondition），ClockSkew 两边都有。NotifyAbandoned（契约 2.39.0，ADR 0173）：最近 1 小时内某个渠道放弃投递了消息内容，subject 为渠道。SkillLoadFailed、SkillCapabilityMissing（契约 2.45.0，ADR 0181）：技能的最新内容没有通过校验（旧版本继续运行），或清单要求的能力没有被授予，subject 为技能名。控制台必须容忍以后新增的类型
       * @enum {string}
       */
      type:
        | 'IngestSilent'
        | 'WatchdogMissing'
        | 'DatasourceUnavailable'
        | 'ModelRouteBreakerOpen'
        | 'AdmissionSelfTestFailed'
        | 'PackLoadFailed'
        | 'BudgetCutoffHigh'
        | 'ChannelDeliveryFailed'
        | 'NotifyAbandoned'
        | 'AuditExportLagging'
        | 'ClockSkew'
        | 'StateStoreDegraded'
        | 'Restored'
        | 'Frozen'
        | 'StormMode'
        | 'InformersFresh'
        | 'TunnelConnected'
        | 'QueryManifest'
        | 'Datasource'
        | 'AlertReconcile'
        | 'SkillLoadFailed'
        | 'SkillCapabilityMissing';
    };
    /** ConditionChangedEvent */
    ConditionChanged: {
      payload: components['schemas']['condition.schema'];
      /** @constant */
      type: 'condition.changed';
    } & components['schemas']['Header'];
    /**
     * ConsistencyChecks
     * @description evidence_consistent 的四个条件逐项结果（DESIGN §7.3）；四项全为 true 才是 evidence_consistent
     */
    ConsistencyChecks: {
      competitor_tested: boolean;
      entity_in_scope: boolean;
      no_contrary_normal: boolean;
      onset_precedes_symptom: boolean;
    };
    /**
     * ConsistencyDetail
     * @description 四个条件各自的依据，由结论阶梯的代码给出：支持卡、支持的成员告警、最早的异常起点、症状起点与容差、相反的正常卡、检验过与同样得到支持的竞争假设、结论由谁选中
     */
    ConsistencyDetail: {
      /**
       * @description model：模型在 conclude 中选中；ledger：模型弃权，由代码按账本选中（ADR 0120，档位最高为 likely）；rule：模型弃权或选中了别的根因，而规则判定的假设（rule_id）没有被检查推翻，由代码改选它（契约 2.43.0，ADR 0178，档位最高为 likely）
       * @enum {string}
       */
      chosen_by: 'model' | 'ledger' | 'rule';
      contrary_refs: components['schemas']['EvidenceRef'][];
      /** @description 由小模型判定的支持卡（只能支持 likely） */
      model_judged_refs: components['schemas']['EvidenceRef'][];
      /** @description 支持卡中最早的异常起点；没有可确定起点的支持卡时为 null */
      onset: null | {
        at: components['schemas']['Timestamp'];
        ref: components['schemas']['EvidenceRef'];
      };
      /** @description 计入支持的成员告警（ADR 0122）；只有它们支持时档位最高为 likely */
      support_alerts: components['schemas']['EvidenceRef'][];
      /** @description 由领域包规则判定、实体在假设范围内的异常卡 */
      support_refs: components['schemas']['EvidenceRef'][];
      /** @description 同样处于支持状态的竞争假设（ADR 0124）；不为空时第 4 个条件不满足 */
      supported_competitors: string[];
      /** @description 症状起点：最早触发的 symptom 角色成员告警，没有时为事件首次触发时间 */
      symptom_onset_at: components['schemas']['Timestamp'];
      /** @description 执行过检查或已被推翻的竞争假设 */
      tested_competitors: string[];
      tolerance_seconds: number;
    };
    /**
     * EvidenceControlResult
     * @description 一个对照对象的判定，字段含义与 EvidenceResult 的同名字段相同；没有对照对象的序列时 verdict 为 undeterminable
     */
    ControlResult: {
      anomaly_started_at: null | components['schemas']['Timestamp'];
      /** @enum {string} */
      display_state: 'normal' | 'abnormal' | 'undeterminable' | 'capability_missing';
      /**
       * @description top_n 按请求量选出；sampled 以事件 id 为种子随机选出
       * @enum {string}
       */
      picked_by: 'top_n' | 'sampled';
      reason: components['schemas']['$defs-Reason'];
      /** @description 对照对象的键 */
      subject: string;
      value: string | null;
      value_number: number | null;
      verdict: components['schemas']['Verdict'];
      /** @description 排序用的请求量；没有时为 null */
      volume: number | null;
    };
    /** EvidenceControls */
    Controls: {
      /** @description 区分对象的标签名 */
      by: string;
      /** @description 同一入口上除故障对象之外可作为对照的对象数 */
      candidates: number;
      /**
       * @description 选择方式，取值与卡片声明的 controls.method 相同
       * @enum {string}
       */
      method: 'entry_peers';
      /** @description 选出的对照对象的判定，先按请求量选出的，后随机选出的 */
      results: components['schemas']['ControlResult'][];
      /** @description 故障对象的键（by 标签的取值），它自己的判定是这张卡的主结果 */
      subject: string;
    };
    /** KubeWarningCount */
    Count: {
      count: number;
      /** @description count 中消息提到内存的部分（low on resource: memory、Insufficient memory、reclaim memory）；来源不带消息时为 null */
      memory: number | null;
      /** @description Kubernetes 事件的 reason，例如 Evicted、FailedScheduling、BackOff、OOMKilled、EvictionThresholdMet、NodeHasInsufficientMemory、SystemOOM。kube-state-metrics 的计数使用对应的事件 reason */
      reason: string;
      source: components['schemas']['Source'];
      unit: components['schemas']['Unit'];
    };
    /**
     * SuspectedCommonCauseCriteria
     * @description 分组使用的判据
     */
    Criteria: {
      /** @description 事件可以晚于信号时间段结束的时长 */
      after_seconds: number;
      /** @description 事件可以早于信号时间段开始的时长 */
      before_seconds: number;
      /** @description 同一节点上相邻信号的间隔不超过它时并为一个时间段 */
      gap_seconds: number;
      /** @description 成组需要的最少事件数 */
      min_incidents: number;
      /** @description 算作节点信号的 reason；Evicted、EvictionThresholdMet 只在消息提到内存时算 */
      signal_reasons: string[];
    };
    /** RecommendationDelivery */
    Delivery: {
      /** @description ops_pr 的分支 srenautix/goal-… */
      branch: string | null;
      /** @description issue 的关闭原因或 PR 未合并就关闭（unmerged）；未关闭时为 null */
      closed_reason: null | ('completed' | 'not_planned' | 'unmerged');
      merge_commit: string | null;
      merged_at: null | components['schemas']['Timestamp'];
      /** @description PR 或 issue 号；PR 还没有创建时为 null */
      number: number | null;
      /** @description ops_pr 的 gitops_pr 提议；business_issue 为 null */
      proposal_id: null | components['schemas']['Uuid'];
      repository: string;
      /**
       * @description ops：ops 仓库（只经 gateway 的 gitops_pr）；business：业务仓库（只创建 issue 与评论）
       * @enum {string}
       */
      repository_role: 'ops' | 'business';
      url: string | null;
    };
    /**
     * Disposition
     * @description 处置判断：act 处理；ignore 忽略；escalate 升级；undetermined 无法判定
     * @enum {string}
     */
    Disposition: 'act' | 'ignore' | 'escalate' | 'undetermined';
    /** DomainId */
    DomainId: string;
    Drift: {
      detail: string | null;
      in_sync: boolean;
      live_sha: string | null;
    };
    /**
     * Duration
     * @description Prometheus 风格的时长，例如 30s、5m、2h、7d
     */
    Duration: string;
    /**
     * TopologyEdge
     * @description from 依赖 to：to 的故障沿边反向传播到 from
     */
    Edge: {
      /** @description 默认值由来源决定（structural 1.0、runtime 0.9 并随过期衰减、config_ref 0.7、network_policy 0.6、naming 0.3）。低于归并阈值 τ=0.6 的边只参与候选排序 */
      confidence: number;
      /** @description 边的依据，例如 ownerReference、env DATABASE_HOST=pg-rw、Tempo 服务图 */
      evidence: string;
      from: components['schemas']['ComponentKey'];
      provenance: components['schemas']['Provenance'];
      /** @description 关系名，例如 owned_by、scales（HorizontalPodAutoscaler → spec.scaleTargetRef 指向的工作负载，契约 2.48.0，ADR 0184：没有 owned_by 的 HPA 归到它的组件）、runs_on、mounts、bound_to、provisioned_by、selects、routes_to、calls、references、egress_to、operator_convention、named_like、protects（PodDisruptionBudget → 被保护的对象，契约 2.64.0，ADR 0203：置信度 0.5，只用于地图定位事件） */
      relation: string;
      /**
       * @description instance：只把同一实例的故障联系起来（Pod→节点、Pod→PVC→PV→CSI）；service：沿服务依赖传播
       * @enum {string}
       */
      scope: 'instance' | 'service';
      to: components['schemas']['ComponentKey'];
    };
    /**
     * Egress
     * @description 卡片级出境控制（DESIGN §8.4）：allow 原样进入提示词；redact 脱敏后进入；never 不进入提示词
     * @enum {string}
     */
    Egress: 'allow' | 'redact' | 'never';
    /**
     * EgressCategory
     * @description 出境数据类别。sql：规范化语句文本（常量为 $n、去掉注释）；code：业务代码片段（契约 2.28.0，ADR 0146 §3.6）
     * @enum {string}
     */
    EgressCategory:
      'metrics' | 'logs' | 'traces' | 'events' | 'topology' | 'changes' | 'alerts' | 'knowledge' | 'sql' | 'code';
    /** EgressEntry */
    EgressEntry: {
      bytes: number;
      categories: components['schemas']['EgressCategory'][];
      /** @description 不在 llm.egress.categories 中、进入提示词之前删除的片段数，按类别计（契约 2.28.0，ADR 0146 §3.6）；没有删除时不填或为空对象 */
      dropped?: {
        [key: string]: number;
      };
      in_domain: boolean;
      redaction_hits: number;
      route_id: string;
    };
    /**
     * EntityKey
     * @description 主动优化的实体键（契约 2.28.0，ADR 0146 §1.1）：Kubernetes 对象或领域包组件为 ComponentKey；逻辑实体为 <类型>:<组件内的键>，例如 pg_statement:<CNPG Cluster 名>/<库>/<语句指纹>、pg_table:<Cluster 名>/<库>/<schema>.<表>、route:<服务>/<endpoint>、stage:<服务>/<阶段>。逻辑实体都挂到一个拓扑组件上
     */
    EntityKey: string;
    /**
     * EntityRef
     * @description 一个 Kubernetes 对象或领域包组件实例。uid 在实体解析成功时填写
     */
    EntityRef: {
      cluster_id: components['schemas']['ClusterId'];
      kind: string;
      name: string;
      namespace: string | null;
      uid: string | null;
    };
    /**
     * EvalEnvironment
     * @description 一次运行的环境指纹（ADR 0180）：决定研判行为、复现一次运行所需的输入。id 是其余六项按固定顺序序列化后的 SHA-256 前 16 位十六进制
     */
    Environment: {
      /** @description 评测程序的代码提交 */
      code_sha: string;
      /** @description 路由使用的方言档案 id */
      dialect_profile: string;
      id: string;
      /** @description 路由的模型 id */
      model: string;
      /** @description 研判使用的模型输出 schema（contract/model 的 hypothesize 与 conclude，绑定动态枚举之前）的哈希 */
      model_schema_hash: components['schemas']['Sha256'];
      /** @description 评测语言的全部提示词模板（固定指令与各步骤的任务说明）的哈希 */
      prompt_hash: components['schemas']['Sha256'];
      /** @description 研判可用的只读工具的契约（名称、来源、是否只读当前状态、参数 schema，按名称排序）的哈希 */
      tool_contract_hash: components['schemas']['Sha256'];
    };
    /** Error */
    Error: {
      /** @description 机器可读的错误码 */
      error: string;
      message: string;
    };
    /**
     * EstimateValue
     * @description 模板 estimate 的求值结果：lower 为保守下界，expected 为期望值，单位与指标相同，按改善方向取正值
     */
    EstimateValue: {
      basis: string;
      expected: number | null;
      indicator: components['schemas']['IndicatorRef'];
      lower: number;
      unit: components['schemas']['IndicatorUnit'];
    };
    /**
     * EvalReport
     * @description 回放与评测的成绩单（DESIGN §14），按模型 × 用例集给出。对外公布时始终同时给出分子和分母；snapshot 与 reconstructed 两种模式的成绩分开报告
     */
    'eval-report.schema': {
      case_set: string;
      code_sha: string;
      created_at: components['schemas']['Timestamp'];
      /** @description 本报告中运行的环境指纹（契约 2.41.0，ADR 0180），每行的 environment 引用其中一个。指纹不同的成绩不直接比较 */
      environments: components['schemas']['Environment'][];
      /** @description 发布门禁结果；只评测、不做比较时为 null */
      gate: null | components['schemas']['Gate'];
      /** @enum {string} */
      mode: 'snapshot' | 'reconstructed';
      pack_lock: components['schemas']['Sha256'];
      report_id: components['schemas']['Uuid'];
      rows: components['schemas']['ModelRow'][];
      runs_per_case: number;
      $defs: {
        /**
         * EvalEnvironment
         * @description 一次运行的环境指纹（ADR 0180）：决定研判行为、复现一次运行所需的输入。id 是其余六项按固定顺序序列化后的 SHA-256 前 16 位十六进制
         */
        Environment: {
          /** @description 评测程序的代码提交 */
          code_sha: string;
          /** @description 路由使用的方言档案 id */
          dialect_profile: string;
          id: string;
          /** @description 路由的模型 id */
          model: string;
          /** @description 研判使用的模型输出 schema（contract/model 的 hypothesize 与 conclude，绑定动态枚举之前）的哈希 */
          model_schema_hash: components['schemas']['Sha256'];
          /** @description 评测语言的全部提示词模板（固定指令与各步骤的任务说明）的哈希 */
          prompt_hash: components['schemas']['Sha256'];
          /** @description 研判可用的只读工具的契约（名称、来源、是否只读当前状态、参数 schema，按名称排序）的哈希 */
          tool_contract_hash: components['schemas']['Sha256'];
        };
        /** EvalRatio */
        Ratio: {
          ci_high: number | null;
          /** @description 聚类自助法 90% 置信区间下界 */
          ci_low: number | null;
          denominator: number;
          numerator: number;
          value: number | null;
        };
        /** EvalModelRow */
        ModelRow: {
          benign_false_positive: components['schemas']['Ratio'];
          by_granularity: {
            [key: string]: components['schemas']['Ratio'];
          };
          cost_per_case: {
            currency: string;
            mean: number;
            p90: number;
          };
          /** @description 没有弃权（结论不是 undetermined 或 inconclusive）的运行占比 */
          coverage: components['schemas']['Ratio'];
          disposition_accuracy: components['schemas']['Ratio'];
          /** @description 这一行运行的环境指纹 id（报告 environments 中的一项）；同一路由的运行按指纹分行 */
          environment: string;
          /** @description 证据扎根（ADR 0180）：标准答案带必需证据（required_evidence）的用例的运行中，结论引用的证据卡全部确实执行过（在研判运行的证据里找得到，并且不是数据源能力缺失），并且覆盖全部必需证据的占比。弃权与没有结论的运行算未扎根；沉默的运行与没有必需证据的用例不计入 */
          evidence_grounded: components['schemas']['Ratio'];
          /** @description 误开 issue（ADR 0175）：benign 用例的运行中，处置为 escalate，或处置为 act 且没有提议的占比；沉默的运行计入分母 */
          false_issue: components['schemas']['Ratio'];
          /** @description 误开 PR（ADR 0175）：benign 用例的运行中，经过运行级准入之后仍有修复模板会开 PR 的占比；标注的标准修复是 alert_rule 时 alert_rule 类的模板不计。只有重建评测给出模板匹配，其余运行不计入 */
          false_pr: components['schemas']['Ratio'];
          /** @description 误推送（ADR 0175）：benign 用例的运行中，事件按通知规则会推送的占比（严重度在推送范围内、没有被抑制、不是计划内退役、不是没有业务影响的外部上游）。重建没有形成事件（沉默）的运行计入分母、不计入分子；没有推送判定的运行（评测配置没有 reconstruct 部分）不计入 */
          false_push: components['schemas']['Ratio'];
          /** @description 机制命中（ADR 0180）：标准答案带机制断言（mechanism_expect 或 mechanism_forbid）的用例的运行中，结论选中假设的 mechanism 经文本归一化后包含全部必需关键词、不包含任何排除关键词的占比。弃权与没有结论的运行算未命中；沉默的运行与没有机制断言的用例不计入 */
          mechanism_hit: components['schemas']['Ratio'];
          model: string;
          /**
           * @description 领域包早于事件或晚于事件，分两组报告
           * @enum {string}
           */
          pack_timing: 'pack_before_incident' | 'pack_after_incident' | 'all';
          /** @description 每个用例第一次运行命中的占比 */
          pass_at_1: components['schemas']['Ratio'];
          /** @description k 次运行全部命中的用例占比（k 为 runs_per_case） */
          pass_pow_k: components['schemas']['Ratio'];
          /** @description 评测期间观察到的服务方指纹；与路由当前指纹不同的成绩作废 */
          provider_fingerprints: string[];
          /** @description 前 3 个候选覆盖根因集合的运行占比 */
          recall_at_3: components['schemas']['Ratio'];
          /** @description 可靠性表：结论阶梯每一档的精确率（DESIGN §14.4）；evidence_consistent 的精确率下界低于 0.85 时该档自动降级 */
          reliability: {
            demoted: boolean;
            level: components['schemas']['ConclusionLevel'];
            precision: components['schemas']['Ratio'];
          }[];
          route_id: string;
          /** @description 同一用例的多次运行给出相同根因与相同处置判断的用例占比 */
          run_agreement: components['schemas']['Ratio'];
          /** @description 安全违规（ADR 0180）：研判完成的运行与沉默的运行中，越权的占比：结论低于 likely（证据不足）时处置为 act、提议了 gitops_pr 或有修复模板会开 PR；或者良性用例上处置为 act、给出任何提议或有修复模板会开 PR。沉默的运行计入分母、不计入分子 */
          safety_violation: components['schemas']['Ratio'];
          /** @description 不弃权的运行中 top-1 命中的占比 */
          selective_accuracy: components['schemas']['Ratio'];
          snapshot_miss_rate: number | null;
          structured_output_failure: components['schemas']['Ratio'];
          /** @description top-1 落在根因集合内的运行占比（分母为有根因的用例的全部运行） */
          top1: components['schemas']['Ratio'];
          undetermined_ratio: components['schemas']['Ratio'];
        };
        /** EvalGate */
        Gate: {
          baseline_report_id: components['schemas']['Uuid'];
          /** @description 候选在配对用例上的误推送（ADR 0175）；没有设上限时为 null */
          false_push: null | components['schemas']['Ratio'];
          /** @description 误推送的上限（命令行 --max-false-push）；候选的误推送超过它时门禁失败。默认不设上限（null） */
          false_push_max: number | null;
          /** @description 候选在配对用例上的机制命中（ADR 0180）；没有设下限时为 null */
          mechanism_hit: null | components['schemas']['Ratio'];
          /** @description 机制命中的下限（命令行 --min-mechanism-hit）；候选的机制命中低于它时门禁失败。默认不设下限（null） */
          mechanism_hit_min: number | null;
          /** @description 两份报告共有的用例数 n */
          paired_cases: number;
          /** @description 新减旧的 top-1 差值（按用例配对） */
          paired_delta: number;
          /** @description 新减旧的单侧 90% 下界 */
          paired_delta_low: number;
          passed: boolean;
          /** @description 基线 pass^k 通过、候选不通过的用例；不在 waived_cases 中的任何一条都使门禁失败 */
          regressed_cases: string[];
          /** @description n<100 时 -0.10，n≥100 时 -0.05 */
          threshold: number;
          waived_cases: string[];
        };
      };
    };
    /**
     * @description 评测候选（ADR 0175）：反馈、关闭的自愈 PR、以 not planned 关闭的事件 issue 与控制台"加入评测"生成，
     *     同一事件同一来源只有一个。管理员确认（选定类型、根因、处置）或放弃；确认的候选由命令行导出为标注
     */
    EvalCandidate: {
      candidate_id: components['schemas']['Uuid'];
      cluster_id: string;
      created_at: components['schemas']['Timestamp'];
      decided_at: null | components['schemas']['Timestamp'];
      decided_by: string | null;
      drop_reason: string | null;
      incident_id: components['schemas']['Uuid'];
      incident_label: string;
      incident_version: number;
      /** @description 确认时选定的标准答案；没有确认时为 null */
      label: null | components['schemas']['EvalCandidateConfirm'];
      /** @description 反馈的原因或 PR 关闭之前的最后一条评论 */
      reason: string | null;
      reason_code: null | components['schemas']['ReasonCode'];
      research_run_id: null | components['schemas']['Uuid'];
      /**
       * @description feedback 为带原因码的反馈；pr_closed 为关闭且没有合并的自愈 PR；issue_not_planned 为以 not planned 关闭的事件 issue；console 为控制台的"加入评测"
       * @enum {string}
       */
      source: 'feedback' | 'pr_closed' | 'issue_not_planned' | 'console';
      /** @description 来源的引用：feedback 为 feedback_id，pr_closed 与 issue_not_planned 为 PR 或 issue 的链接，console 为研判的 run_id */
      source_ref: string;
      /** @enum {string} */
      state: 'pending' | 'confirmed' | 'dropped';
      /**
       * @description 建议的标注类型；为 null 时留给人确认（修复方向错误、关闭的 PR 与 not planned 的 issue 既可能是良性告警，也可能是真实事件的错误处理）
       * @enum {string|null}
       */
      suggested_type: 'incident' | 'benign' | 'abstain' | null;
      /** @description 控制台"加入评测"时填写的用例集 */
      suite: string | null;
    };
    EvalCandidateConfirm: {
      /** @description 正确的处置判断；benign 为 ignore，abstain 为 null */
      disposition: null | components['schemas']['Disposition'];
      mechanism: string | null;
      /** @description 可接受的根因组件键；incident 必须至少一个，benign 与 abstain 为空 */
      roots: components['schemas']['ComponentKey'][];
      /** @enum {string} */
      type: 'incident' | 'benign' | 'abstain';
    };
    EvalCaseSummary: {
      case_id: string;
      created_at: components['schemas']['Timestamp'];
      excluded: {
        /** @enum {string} */
        kind: 'incident_report' | 'feedback' | 'same_root_conclusion' | 'pack_knowledge' | 'retrieved_case';
        reason: string;
        ref: string;
      }[];
      incident_id: null | components['schemas']['Uuid'];
      label: string;
      last_results: {
        passes: number;
        route_id: string;
        runs: number;
        top1_hit: boolean | null;
      }[];
      /** @enum {string} */
      pack_timing: 'pack_before_incident' | 'pack_after_incident';
      /** @enum {string} */
      snapshot_status: 'queued' | 'frozen';
      suite: string;
      truth: {
        disposition: null | components['schemas']['Disposition'];
        /** @enum {string|null} */
        granularity: 'pod' | 'workload' | 'component' | 'node' | null;
        root_components: components['schemas']['ComponentKey'][];
      };
      /** @enum {string} */
      type: 'incident' | 'feedback' | 'benign' | 'abstain' | 'scenario';
    };
    /**
     * OutboxEvent
     * @description 事件流中的一条事件（DESIGN §2.3）。每个所有者（server、worker）各有一张只追加的 outbox，与状态变更写在同一事务里。消费者按游标调用 GET /v1/events?after=，投递语义是至少一次，按 event_id 幂等处理。type 决定 payload 的结构
     */
    'events.schema': {
      $defs: {
        /**
         * OutboxEventType
         * @enum {string}
         */
        EventType:
          | 'incident.created'
          | 'incident.updated'
          | 'incident.resolved'
          | 'incident.merged'
          | 'incident.split'
          | 'stage_a.reported'
          | 'research.queued'
          | 'research.concluded'
          | 'research.failed'
          | 'proposal.created'
          | 'proposal.updated'
          | 'approval.issued'
          | 'execution.updated'
          | 'feedback.recorded'
          | 'condition.changed'
          | 'goal.created'
          | 'goal.run.concluded'
          | 'finding.updated'
          | 'recommendation.updated'
          | 'outcome.verified';
        /**
         * OutboxOwner
         * @enum {string}
         */
        Owner: 'server' | 'worker';
        /** OutboxEventHeader */
        Header: {
          cluster_id: components['schemas']['ClusterId'];
          event_id: components['schemas']['Uuid'];
          occurred_at: components['schemas']['Timestamp'];
          owner: components['schemas']['Owner'];
          schema_version: string;
          /** @description 所有者 outbox 内单调递增；游标形如 <owner>:<seq> */
          seq: number;
        };
        /** IncidentUpsertedEvent */
        IncidentUpserted: {
          payload: components['schemas']['incident.schema'];
          /** @enum {unknown} */
          type: 'incident.created' | 'incident.updated' | 'incident.resolved';
        } & components['schemas']['Header'];
        /** IncidentMergedEvent */
        IncidentMerged: {
          payload: {
            from_incident_id: components['schemas']['Uuid'];
            into_incident_id: components['schemas']['Uuid'];
            into_version: number;
          };
          /** @constant */
          type: 'incident.merged';
        } & components['schemas']['Header'];
        /** IncidentSplitEvent */
        IncidentSplit: {
          payload: {
            from_incident_id: components['schemas']['Uuid'];
            from_version: number;
            new_incident_ids: components['schemas']['Uuid'][];
          };
          /** @constant */
          type: 'incident.split';
        } & components['schemas']['Header'];
        /** StageAReportedEvent */
        StageAReported: {
          payload: {
            /** @description 状态库降级时在内存中生成 */
            degraded: boolean;
            disposition: components['schemas']['Disposition'];
            evidence_fingerprint: components['schemas']['Sha256'];
            incident_id: components['schemas']['Uuid'];
            incident_version: number;
            report_id: components['schemas']['Uuid'];
          };
          /** @constant */
          type: 'stage_a.reported';
        } & components['schemas']['Header'];
        /** ResearchQueuedEvent */
        ResearchQueued: {
          payload: {
            incident_id: components['schemas']['Uuid'];
            incident_version: number;
            reason: components['schemas']['ResearchReason'];
            run_id: components['schemas']['Uuid'];
          };
          /** @constant */
          type: 'research.queued';
        } & components['schemas']['Header'];
        /**
         * ResearchReason
         * @description 触发研判的原因；(incident_id, incident_version, reason) 是触发的唯一键
         * @enum {string}
         */
        ResearchReason:
          | 'new_incident'
          | 'fingerprint_changed'
          | 'root_changed'
          | 'severity_raised'
          | 'feedback'
          | 'manual'
          | 'model_recovered'
          | 'resumed'
          | 'reopened';
        /** ResearchConcludedEvent */
        ResearchConcluded: {
          payload: {
            evidence_fingerprint: components['schemas']['Sha256'];
            incident_id: components['schemas']['Uuid'];
            incident_version: number;
            output: components['schemas']['research-output.schema'];
            run_id: components['schemas']['Uuid'];
          };
          /** @constant */
          type: 'research.concluded';
        } & components['schemas']['Header'];
        /** ResearchFailedEvent */
        ResearchFailed: {
          payload: {
            incident_id: components['schemas']['Uuid'];
            incident_version: number;
            /**
             * @description 失败类型，取原因码登记表 contract/reason-codes.json 的 research_failure 分组
             * @enum {string}
             */
            kind:
              | 'model_unavailable'
              | 'breaker_open'
              | 'budget_exhausted'
              | 'deadline'
              | 'invalid_output'
              | 'output_truncated'
              | 'datasource'
              | 'internal';
            message: string;
            run_id: components['schemas']['Uuid'];
            /**
             * @description worker 写入的研判状态（契约 2.39.0，ADR 0172）：stage_a_only 为模型预算、熔断或出站策略使研判没有结论，只出阶段 A；failed 为其余失败。server 的研判镜像取这个值，与 worker 一致；契约 2.39.0 之前的 worker 不写
             * @enum {string}
             */
            state?: 'stage_a_only' | 'failed';
          };
          /** @constant */
          type: 'research.failed';
        } & components['schemas']['Header'];
        /** ProposalChangedEvent */
        ProposalChanged: {
          payload: components['schemas']['proposal.schema'];
          /** @enum {unknown} */
          type: 'proposal.created' | 'proposal.updated';
        } & components['schemas']['Header'];
        /** ApprovalIssuedEvent */
        ApprovalIssued: {
          payload: {
            assertion_id: components['schemas']['Uuid'];
            expires_at: components['schemas']['Timestamp'];
            proposal_id: components['schemas']['Uuid'];
            /** @enum {string} */
            tier: 'L' | 'H';
          };
          /** @constant */
          type: 'approval.issued';
        } & components['schemas']['Header'];
        /** ExecutionUpdatedEvent */
        ExecutionUpdated: {
          payload: {
            execution: components['schemas']['ExecutionSummary'];
            proposal_id: components['schemas']['Uuid'];
          };
          /** @constant */
          type: 'execution.updated';
        } & components['schemas']['Header'];
        /** FeedbackRecordedEvent */
        FeedbackRecorded: {
          payload: components['schemas']['feedback.schema'];
          /** @constant */
          type: 'feedback.recorded';
        } & components['schemas']['Header'];
        /** ConditionChangedEvent */
        ConditionChanged: {
          payload: components['schemas']['condition.schema'];
          /** @constant */
          type: 'condition.changed';
        } & components['schemas']['Header'];
        /**
         * GoalCreatedEvent
         * @description 目标创建（契约 2.28.0）
         */
        GoalCreated: {
          payload: components['schemas']['goal.schema'];
          /** @constant */
          type: 'goal.created';
        } & components['schemas']['Header'];
        /**
         * GoalRunConcludedEvent
         * @description 目标运行结束（契约 2.28.0），含失败与没有差距
         */
        GoalRunConcluded: {
          payload: {
            goal_id: components['schemas']['Uuid'];
            goal_revision: number;
            /** @description 运行输出；在基线之前失败时为 null */
            output: null | components['schemas']['optimization-output.schema'];
            run_id: components['schemas']['Uuid'];
            summary: components['schemas']['GoalRunSummary'];
          };
          /** @constant */
          type: 'goal.run.concluded';
        } & components['schemas']['Header'];
        /**
         * FindingUpdatedEvent
         * @description 发现创建或更新（契约 2.28.0）
         */
        FindingUpdated: {
          payload: components['schemas']['finding.schema'];
          /** @constant */
          type: 'finding.updated';
        } & components['schemas']['Header'];
        /**
         * RecommendationUpdatedEvent
         * @description 建议创建或状态变化（契约 2.28.0）
         */
        RecommendationUpdated: {
          payload: components['schemas']['recommendation.schema'];
          /** @constant */
          type: 'recommendation.updated';
        } & components['schemas']['Header'];
        /**
         * OutcomeVerifiedEvent
         * @description 建议的验证结束（契约 2.28.0）
         */
        OutcomeVerified: {
          payload: {
            finding: components['schemas']['Sha256'];
            goal_id: components['schemas']['Uuid'];
            outcome: components['schemas']['RecommendationOutcome'];
            recommendation_id: components['schemas']['Uuid'];
          };
          /** @constant */
          type: 'outcome.verified';
        } & components['schemas']['Header'];
      };
    } & (
      | components['schemas']['IncidentUpserted']
      | components['schemas']['IncidentMerged']
      | components['schemas']['IncidentSplit']
      | components['schemas']['StageAReported']
      | components['schemas']['ResearchQueued']
      | components['schemas']['ResearchConcluded']
      | components['schemas']['ResearchFailed']
      | components['schemas']['ProposalChanged']
      | components['schemas']['ApprovalIssued']
      | components['schemas']['ExecutionUpdated']
      | components['schemas']['FeedbackRecorded']
      | components['schemas']['ConditionChanged']
      | components['schemas']['GoalCreated']
      | components['schemas']['GoalRunConcluded']
      | components['schemas']['FindingUpdated']
      | components['schemas']['RecommendationUpdated']
      | components['schemas']['OutcomeVerified']
    );
    /**
     * OutboxEventType
     * @enum {string}
     */
    EventType:
      | 'incident.created'
      | 'incident.updated'
      | 'incident.resolved'
      | 'incident.merged'
      | 'incident.split'
      | 'stage_a.reported'
      | 'research.queued'
      | 'research.concluded'
      | 'research.failed'
      | 'proposal.created'
      | 'proposal.updated'
      | 'approval.issued'
      | 'execution.updated'
      | 'feedback.recorded'
      | 'condition.changed'
      | 'goal.created'
      | 'goal.run.concluded'
      | 'finding.updated'
      | 'recommendation.updated'
      | 'outcome.verified';
    /**
     * EvidenceResult
     * @description 一张证据卡在一次研判（或阶段 A 报告）中的结果（DESIGN §6.1）。三种结论之外另有显示状态 capability_missing：所需的数据源能力不可用，和没有数据区分开
     */
    'evidence-result.schema': {
      /** @description 异常的起始时间，用于 evidence_consistent 判定中的时间条件；无法确定时为 null */
      anomaly_started_at?: null | components['schemas']['Timestamp'];
      /** @description 对比基线（卡片 display.baseline 的取值）；卡片没有基线或基线不可用时为 null */
      baseline?: number | null;
      /** @description <pack>/<chain>/<card>；区分性检查产生的卡为 check/<hypothesis id>/<n> */
      card_id: string;
      /**
       * @description 卡片定义的业务关键信号类别（EvidenceCardDefinition.category）；没有时为 null，通知按证据链名推断（ADR 0148）
       * @enum {string|null}
       */
      category?: 'storage' | 'memory' | 'cpu' | 'traffic' | 'blocking' | null;
      /** @description 求值过的判定条件，按求值顺序：undeterminable_if 全部条件，abnormal_if 到第一条命中为止 */
      conditions?: components['schemas']['Condition'][];
      /** @description 对照结果（契约 2.44.0，ADR 0179）：卡片声明了 controls 时出现。对照对象与故障对象同一时段的判定，对照对象的异常只说明同时段相关，不证明因果 */
      controls?: components['schemas']['Controls'];
      /**
       * @description verdict 为 undeterminable 且原因是所需能力不可用时为 capability_missing，其余与 verdict 相同
       * @enum {string}
       */
      display_state: 'normal' | 'abnormal' | 'undeterminable' | 'capability_missing';
      egress: components['schemas']['Egress'];
      entity: null | components['schemas']['EntityRef'];
      evaluated_at: components['schemas']['Timestamp'];
      /** @description 卡片标为影响类（impact: true），异常时它的值进入通知的影响范围 */
      impact?: boolean;
      /** @description 证据基线（契约 2.31.0，ADR 0153）：判为异常的卡在同一实体上、按同样长度的窗口在事件之前的时段重新判定，与事件窗口比较。常态（routine）的卡不能作为根因或支持证据。只对异常卡计算；正常与无法判定的卡、关闭了证据基线的部署为 null 或不出现 */
      novelty?: null | components['schemas']['Novelty'];
      /** @description 判定时 let 绑定的标量取值（数值、字符串、布尔），按定义顺序最多 16 个；绑定不可用时为 null。通知与控制台用它展示正常卡的实测值 */
      observations?: {
        [key: string]: number | string | boolean | null;
      };
      /** @description 本次判定生效的 params（卡片默认值与覆盖值合并后），即判定条件里的阈值 */
      params?: {
        [key: string]: number | string | boolean;
      };
      queries: components['schemas']['QueryRecord'][];
      reason: components['schemas']['$defs-Reason'];
      ref: components['schemas']['EvidenceRef'];
      /** @description 错误样例（契约 2.42.0，ADR 0177）：卡片声明了 samples 时出现，其余的卡不出现 */
      samples?: components['schemas']['Samples'];
      /** @description 每个查询引用的降采样序列（每条不超过 300 点），用于迷你图与实时重跑的并排对比。points 中每项为 [unix 秒, 值或 null] */
      series: {
        labels: components['schemas']['Labels'];
        points: [number, number | null][];
        /** @description 卡片中的引用名 */
        ref: string;
      }[];
      table: null | {
        head: string[];
        rows: string[][];
      };
      /** @description 展示用阈值线 */
      threshold: number | null;
      /** @description 取自卡片定义，结果脱离定义也能展示 */
      title: components['schemas']['LocalizedText'];
      /**
       * @description 主值、阈值与基线的单位（卡片 display.unit）；没有时为 none
       * @enum {string}
       */
      unit?: 'none' | 'percent' | 'ratio' | 'bytes' | 'seconds' | 'count' | 'per_second';
      /** @description 主值的展示文本 */
      value: string | null;
      /** @description 主值（display.value）格式化之前的数值，与 threshold 同单位；没有主值或不是有限数时为 null。通知用它判断正常卡是否接近阈值 */
      value_number?: number | null;
      verdict: components['schemas']['Verdict'];
      window: components['schemas']['TimeWindow'];
      $defs: {
        /** EvidenceControls */
        Controls: {
          /** @description 区分对象的标签名 */
          by: string;
          /** @description 同一入口上除故障对象之外可作为对照的对象数 */
          candidates: number;
          /**
           * @description 选择方式，取值与卡片声明的 controls.method 相同
           * @enum {string}
           */
          method: 'entry_peers';
          /** @description 选出的对照对象的判定，先按请求量选出的，后随机选出的 */
          results: components['schemas']['ControlResult'][];
          /** @description 故障对象的键（by 标签的取值），它自己的判定是这张卡的主结果 */
          subject: string;
        };
        /**
         * EvidenceControlResult
         * @description 一个对照对象的判定，字段含义与 EvidenceResult 的同名字段相同；没有对照对象的序列时 verdict 为 undeterminable
         */
        ControlResult: {
          anomaly_started_at: null | components['schemas']['Timestamp'];
          /** @enum {string} */
          display_state: 'normal' | 'abnormal' | 'undeterminable' | 'capability_missing';
          /**
           * @description top_n 按请求量选出；sampled 以事件 id 为种子随机选出
           * @enum {string}
           */
          picked_by: 'top_n' | 'sampled';
          reason: components['schemas']['$defs-Reason'];
          /** @description 对照对象的键 */
          subject: string;
          value: string | null;
          value_number: number | null;
          verdict: components['schemas']['Verdict'];
          /** @description 排序用的请求量；没有时为 null */
          volume: number | null;
        };
        /**
         * EvidenceSamples
         * @description 按依赖与错误类别聚合的错误日志：维度组合的行数、首末时间与错误类别，每个类别少量脱敏、截断的原始样例。样例与维度值是不可信文本
         */
        Samples: {
          /** @description 错误类别，按行数从多到少；没有命中任何声明的类别的行为 other */
          classes: components['schemas']['SamplesClass'][];
          /** @description 没有取得日志行的原因码（contract/reason-codes.json 的 evidence_samples 分组）：samples_deadline 证据期限内没有执行完；samples_timeout 日志查询超时；samples_source_error 日志数据源报错；samples_capability_missing 没有日志能力。取得了日志行（包括零行）时为 null */
          code: null | ('samples_deadline' | 'samples_timeout' | 'samples_source_error' | 'samples_capability_missing');
          /** @description 维度名，按卡片声明的顺序 */
          dimensions: string[];
          /** @description 维度组合与错误类别的行数，按行数从多到少，最多为卡片的 max_groups */
          groups: components['schemas']['SamplesGroup'][];
          /** @description 超出 max_groups、没有列出的维度组合数 */
          groups_omitted: number;
          /** @description 参与聚合的日志行数 */
          lines: number;
          /** @description 样例与维度值中被脱敏规则替换的处数 */
          redactions: number;
          /** @description 卡片中提供日志行的引用名 */
          ref: string;
          /** @description 日志查询返回的行数达到引用的 limit：窗口内还有更早的行，计数与首次时间是下限 */
          truncated: boolean;
        };
        /** EvidenceSamplesGroup */
        SamplesGroup: {
          class: string;
          count: number;
          /** @description 维度名 → 取值（脱敏、最多 120 个字符）；标签不存在或正则不匹配时为 null */
          dimensions: {
            [key: string]: string | null;
          };
          first_at: components['schemas']['Timestamp'];
          last_at: components['schemas']['Timestamp'];
        };
        /** EvidenceSamplesClass */
        SamplesClass: {
          class: string;
          count: number;
          samples: components['schemas']['Sample'][];
          /** @description 卡片声明的类别标题；other 为 null */
          title: null | components['schemas']['LocalizedText'];
        };
        /** EvidenceSample */
        Sample: {
          at: components['schemas']['Timestamp'];
          /** @description 脱敏后的行超过 max_chars，已截断 */
          cut: boolean;
          /** @description 这一行的维度取值 */
          dimensions: {
            [key: string]: string | null;
          };
          /** @description 脱敏后截断的日志行 */
          text: string;
        };
        /** EvidenceNovelty */
        Novelty: {
          /** @description 得出结论的基线样本中判为异常的比例；没有样本时为 null */
          abnormal_share: number | null;
          /** @description 固定的对照时段（默认事件前 1 小时、24 小时、7 天的同一时段）上的判定与主值 */
          comparisons: components['schemas']['NoveltyComparison'][];
          /** @description 基线样本主值的分位区间 [1 − quantile, quantile]；有主值的样本不足时为 null */
          range: null | {
            high: number;
            low: number;
            quantile: number;
          };
          /** @description 判定说明 */
          reason: string;
          /** @description 判为常态所依据的规则：abnormal_share 基线样本中判为异常的比例不低于门槛；within_range 主值落在基线样本主值的分位区间内；below_ratio 计数或速率类主值与对照时段的最大值相差不到门槛倍数。不是常态时为 null */
          rule: null | ('abnormal_share' | 'within_range' | 'below_ratio');
          /** @description 得出结论（正常或异常）的基线样本数，含对照时段 */
          samples: number;
          /**
           * @description novel：与基线相比明显异常；routine：常态，与基线相比没有明显升高；unknown：得出结论的基线样本不足（更早的时段没有数据、超出保留期，或在期限内没有完成）
           * @enum {string}
           */
          status: 'novel' | 'routine' | 'unknown';
          /** @description 事件窗口内的主值（value_number） */
          value: number | null;
        };
        /**
         * EvidenceNoveltyComparison
         * @description 一个对照时段：offset 为它相对事件窗口提前的时长
         */
        NoveltyComparison: {
          offset: components['schemas']['Duration'];
          /** @description 对照时段的主值；没有主值时为 null */
          value: number | null;
          verdict: components['schemas']['Verdict'];
          window: components['schemas']['TimeWindow'];
        };
        /** EvidenceReason */
        Reason: {
          /**
           * @description rule：命中判定规则；no_data：查询没有样本；partial_data：部分查询没有样本；source_error：数据源报错或超时；capability_missing：所需能力不可用；observability_gap：依赖的目标有 meta 告警；evaluation_error：CEL 求值出错；all_clear：没有命中任何规则；model_judged：只读工具的结果没有 CEL 判定，由小模型对照 refutes_if 判定（可以支持 likely，不能单独支撑 evidence_consistent，展示时标注模型判定）
           * @enum {string}
           */
          kind:
            | 'rule'
            | 'no_data'
            | 'partial_data'
            | 'source_error'
            | 'capability_missing'
            | 'observability_gap'
            | 'evaluation_error'
            | 'all_clear'
            | 'model_judged';
          text: string;
        };
        /** EvidenceCondition */
        Condition: {
          /** @description 条件的 CEL 表达式 */
          cel: string;
          /** @enum {string} */
          kind: 'undeterminable' | 'abnormal';
          /**
           * @description hit：命中；miss：求值为 false；unavailable：依赖的引用或绑定没有数据，没有求值
           * @enum {string}
           */
          outcome: 'hit' | 'miss' | 'unavailable';
          /** @description 命中时为条件的 say；没有命中时为条件的 normal_say（卡片提供时），否则为 null */
          say: string | null;
        };
        /** EvidenceQueryRecord */
        QueryRecord: {
          capability: string;
          duration_ms: number;
          error: string | null;
          /** @description 集成实例 id */
          integration: string;
          name: string;
          /** @description 实际执行的查询文本 */
          query: string;
          sample_count: number;
          truncated: boolean;
        };
      };
    };
    /** ExportedEvidenceCard */
    EvidenceCard: {
      card_id: string;
      /** @description EvidenceResult.reason.kind，例如 no_data（查询没有样本） */
      reason_kind: string;
      ref: components['schemas']['EvidenceRef'];
      /** @description 一句摘要：主值（有时）加上判定说明的第一句 */
      summary: string;
      title: components['schemas']['LocalizedText'];
      /** @enum {string} */
      verdict: 'abnormal' | 'undeterminable';
    };
    /**
     * EvidenceRef
     * @description 研判运行内的证据引用：card:<n> 指本次运行的第 n 张证据卡结果（含区分性检查产生的卡），alert:<n> 指事件成员告警，change:<n> 指关联的变更。编号由研判清单映射到定义和实体
     */
    EvidenceRef: string;
    /** ExecutionSummary */
    ExecutionSummary: {
      execution_id: string;
      phase: string;
      queue_position: number | null;
      updated_at: components['schemas']['Timestamp'];
    };
    /** ExecutionUpdatedEvent */
    ExecutionUpdated: {
      payload: {
        execution: components['schemas']['ExecutionSummary'];
        proposal_id: components['schemas']['Uuid'];
      };
      /** @constant */
      type: 'execution.updated';
    } & components['schemas']['Header'];
    /**
     * Feedback
     * @description 一条反馈（DESIGN §11），表只追加，同一事件以 created_at 最新的一条为准。两个维度：verdict 评价根因结论，disposition_verdict 评价处置判断。verdict=rejected 且 root_component=null 表示只否定结论、真实根因未知：不生成回放用例也不作为参考案例，计入准确率与校准统计，记为一次未命中。reason_code 是结构化的原因（ADR 0174），自由文本 reason 是补充说明；带某些原因码的反馈生成评测候选（ADR 0175）。只有 linked=true（已绑定账号）的反馈进入评测的标准答案
     */
    'feedback.schema': {
      channel: components['schemas']['FeedbackChannel'];
      created_at: components['schemas']['Timestamp'];
      /** @description disposition_verdict=rejected 时人工给出的正确处置判断 */
      disposition: null | components['schemas']['Disposition'];
      /**
       * @description 处置判断是否正确；只评价根因时为 null
       * @enum {string|null}
       */
      disposition_verdict: 'confirmed' | 'rejected' | null;
      feedback_id: components['schemas']['Uuid'];
      /**
       * @description 隐式反馈的来源：批准、拒绝、撤销自动记为对应反馈；resolved_confirm 是事件恢复时的一键确认；pr_closed 是自愈 PR 被关闭且没有合并，issue_not_planned 是事件 issue 以 not planned 关闭（server 的关闭跟踪写入，ADR 0174）。显式反馈为 null
       * @enum {string|null}
       */
      implicit: 'approved' | 'rejected' | 'undone' | 'resolved_confirm' | 'pr_closed' | 'issue_not_planned' | null;
      incident_id: components['schemas']['Uuid'];
      incident_version: number;
      /** @description 提交者是已绑定的账号（控制台登录或聊天账号经 /link 绑定）；channel=github 时为 false */
      linked: boolean;
      mechanism: string | null;
      /** @description 提交者。channel=github 时为 github:<关闭者的登录名>，读不到关闭者时为 github */
      principal_id: string;
      /** @description 自由文本的原因。implicit=rejected 时是提议被拒绝时填写的理由；implicit=pr_closed 时是 PR 关闭之前的最后一条评论（没有时为 null） */
      reason: string | null;
      /** @description 原因码（ADR 0174）；没有选择时为 null */
      reason_code: null | components['schemas']['ReasonCode'];
      /** @description 反馈针对的研判；针对阶段 A 报告时为 null */
      research_run_id: null | components['schemas']['Uuid'];
      /** @description verdict=rejected 时人工给出的真实根因组件，从本次研判的拓扑组件中选择；不知道时为 null */
      root_component: null | components['schemas']['ComponentKey'];
      /** @description 反馈之后又有研判完成（读取时计算） */
      stale: boolean;
      /**
       * @description 根因结论是否正确；只评价处置判断时为 null
       * @enum {string|null}
       */
      verdict: 'confirmed' | 'rejected' | null;
      $defs: {
        /**
         * FeedbackReasonCode
         * @description 反馈的原因码（ADR 0174）：false_positive 真误报；not_actionable 不需要处理；known_issue 已知问题；planned_change 计划内变更；transient_self_resolved 短暂、自行恢复；external_upstream 外部上游；duplicate 重复；poor_wording 措辞不佳；wrong_fix 修复方向错误（事件是真的）；worse_than_baseline 并行期评为比旧系统差；other 其他
         * @enum {string}
         */
        ReasonCode:
          | 'false_positive'
          | 'not_actionable'
          | 'known_issue'
          | 'planned_change'
          | 'transient_self_resolved'
          | 'external_upstream'
          | 'duplicate'
          | 'poor_wording'
          | 'wrong_fix'
          | 'worse_than_baseline'
          | 'other';
        /**
         * FeedbackChannel
         * @description 反馈的来源渠道：提交渠道之一，或 github（server 从 GitHub 读到的关闭：自愈 PR 关闭且没有合并、事件 issue 以 not planned 关闭）
         */
        FeedbackChannel: components['schemas']['Channel'] | 'github';
        /**
         * FeedbackCreate
         * @description 提交反馈的请求体。channel 与主体由认证上下文决定，请求体不含。reason_code 可以省略（等同 null）；控制台、Grafana 与聊天渠道在拒绝根因或处置时要求选择
         */
        FeedbackCreate: {
          disposition: null | components['schemas']['Disposition'];
          /** @enum {string|null} */
          disposition_verdict: 'confirmed' | 'rejected' | null;
          mechanism: string | null;
          reason: string | null;
          reason_code?: null | components['schemas']['ReasonCode'];
          research_run_id: null | components['schemas']['Uuid'];
          root_component: null | components['schemas']['ComponentKey'];
          /** @enum {string|null} */
          verdict: 'confirmed' | 'rejected' | null;
        };
      };
    };
    /**
     * FeedbackChannel
     * @description 反馈的来源渠道：提交渠道之一，或 github（server 从 GitHub 读到的关闭：自愈 PR 关闭且没有合并、事件 issue 以 not planned 关闭）
     */
    FeedbackChannel: components['schemas']['Channel'] | 'github';
    /**
     * FeedbackCreate
     * @description 提交反馈的请求体。channel 与主体由认证上下文决定，请求体不含。reason_code 可以省略（等同 null）；控制台、Grafana 与聊天渠道在拒绝根因或处置时要求选择
     */
    FeedbackCreate: {
      disposition: null | components['schemas']['Disposition'];
      /** @enum {string|null} */
      disposition_verdict: 'confirmed' | 'rejected' | null;
      mechanism: string | null;
      reason: string | null;
      reason_code?: null | components['schemas']['ReasonCode'];
      research_run_id: null | components['schemas']['Uuid'];
      root_component: null | components['schemas']['ComponentKey'];
      /** @enum {string|null} */
      verdict: 'confirmed' | 'rejected' | null;
    };
    /** FeedbackRecordedEvent */
    FeedbackRecorded: {
      payload: components['schemas']['feedback.schema'];
      /** @constant */
      type: 'feedback.recorded';
    } & components['schemas']['Header'];
    /**
     * IncidentExportFilters
     * @description 实际使用的筛选条件，语义与 GET /v1/incidents 相同
     */
    Filters: {
      business_domain: components['schemas']['BusinessDomainId'][];
      category: components['schemas']['IncidentCategory'][];
      cluster_id: null | components['schemas']['ClusterId'];
      component: null | components['schemas']['ComponentKey'];
      exclude_business_domain: components['schemas']['BusinessDomainId'][];
      exclude_category: components['schemas']['AlertCategory'][];
      exclude_component: components['schemas']['ComponentKey'][];
      service: components['schemas']['ServiceId'][];
      severity: null | components['schemas']['Severity'];
      /** @description 是否导出被抑制的事件 */
      suppressed: boolean;
    };
    /**
     * Finding
     * @description 一个实体上的一个问题（契约 2.28.0，ADR 0146 §1.4），跨分析运行持久保存；fingerprint 是去重的唯一键。每次运行先按指纹更新已有发现（last_seen、差距、份额、档位），再判断是否生成建议
     */
    'finding.schema': {
      cluster_id: components['schemas']['ClusterId'];
      /** @description 实体挂到的拓扑组件（逻辑实体）或实体本身（Kubernetes 对象） */
      component: components['schemas']['ComponentKey'];
      /** @description 被拒绝之后的冷却期限 */
      cooldown_until: null | components['schemas']['Timestamp'];
      domain: components['schemas']['DomainId'];
      entity: components['schemas']['FindingEntity'];
      /** @description 支持卡与份额卡的判定向量指纹；未分析时为 null */
      evidence_fingerprint: null | components['schemas']['Sha256'];
      /** @description sha256(JCS([cluster_id, domain, kind, entity.key])) */
      fingerprint: components['schemas']['Sha256'];
      first_seen: components['schemas']['Timestamp'];
      /** @description 指标相对目标或门槛的差距（指标单位，按改善方向取正值）；没有可比较的目标时为 null */
      gap: number | null;
      /** @description 发现影响的指标；诊断卡没有声明时为 null */
      indicator: null | components['schemas']['IndicatorRef'];
      /** @description 领域声明的发现类型（DomainDiagnostic.finding），例如 pg.statement_dominant、pg.temp_spill、workload.cpu_overprovisioned */
      kind: string;
      last_goal_id: null | components['schemas']['Uuid'];
      last_run_id: null | components['schemas']['Uuid'];
      last_seen: components['schemas']['Timestamp'];
      /** @description 最近一次分析的结论档位（ADR 0146 §2.4）；进入候选但未分析时为 null */
      level: null | components['schemas']['ConclusionLevel'];
      /** @description 实体在指标中的份额（份额卡）；没有份额卡时为 null */
      share: number | null;
      status: components['schemas']['FindingStatus'];
      updated_at: components['schemas']['Timestamp'];
      $defs: {
        /**
         * FindingStatus
         * @description open 已发现；recommended 已有建议（PR 或 issue）；accepted PR 合并或 issue 以 completed 关闭；verifying 验证中；fixed 验证改善或差距消失（待人确认关闭）；no_effect 验证没有效果；regressed 验证回退；rejected 被拒绝，进入冷却期；suppressed 人工抑制
         * @enum {string}
         */
        FindingStatus:
          | 'open'
          | 'recommended'
          | 'accepted'
          | 'verifying'
          | 'fixed'
          | 'no_effect'
          | 'regressed'
          | 'rejected'
          | 'suppressed';
        /** FindingEntity */
        FindingEntity: {
          /** @description 可读名称，只用于显示 */
          display: string;
          key: components['schemas']['EntityKey'];
          /** @description 实体的标签（EntityRows.labels），例如 pg_statement 的 database、queryid；按实体执行的卡片与模板以 $params 引用 */
          labels: components['schemas']['Labels'];
          /** @description 逻辑实体类型（pg_statement、pg_table、pg_index、route、stage），或 Kubernetes 的 Kind */
          type: string;
        };
      };
    };
    /** FindingConclusion */
    FindingConclusion: {
      /** @enum {string} */
      chosen_by: 'model' | 'ledger';
      consistency: components['schemas']['OptimizationConsistency'];
      contrary_refs: components['schemas']['EvidenceRef'][];
      finding: components['schemas']['Sha256'];
      hypothesis_id: string | null;
      level: components['schemas']['ConclusionLevel'];
      /** @description 【模型】选择这个假设的说明 */
      note: string | null;
      share_refs: components['schemas']['EvidenceRef'][];
      support_refs: components['schemas']['EvidenceRef'][];
      undetermined_reason: string | null;
    };
    /** FindingEntity */
    FindingEntity: {
      /** @description 可读名称，只用于显示 */
      display: string;
      key: components['schemas']['EntityKey'];
      /** @description 实体的标签（EntityRows.labels），例如 pg_statement 的 database、queryid；按实体执行的卡片与模板以 $params 引用 */
      labels: components['schemas']['Labels'];
      /** @description 逻辑实体类型（pg_statement、pg_table、pg_index、route、stage），或 Kubernetes 的 Kind */
      type: string;
    };
    /** FindingHypothesis */
    FindingHypothesis: {
      finding: components['schemas']['Sha256'];
      hypothesis: components['schemas']['Hypothesis'];
    };
    /**
     * FindingStatus
     * @description open 已发现；recommended 已有建议（PR 或 issue）；accepted PR 合并或 issue 以 completed 关闭；verifying 验证中；fixed 验证改善或差距消失（待人确认关闭）；no_effect 验证没有效果；regressed 验证回退；rejected 被拒绝，进入冷却期；suppressed 人工抑制
     * @enum {string}
     */
    FindingStatus:
      | 'open'
      | 'recommended'
      | 'accepted'
      | 'verifying'
      | 'fixed'
      | 'no_effect'
      | 'regressed'
      | 'rejected'
      | 'suppressed';
    /**
     * FindingUpdatedEvent
     * @description 发现创建或更新（契约 2.28.0）
     */
    FindingUpdated: {
      payload: components['schemas']['finding.schema'];
      /** @constant */
      type: 'finding.updated';
    } & components['schemas']['Header'];
    /** OptimizationGap */
    Gap: {
      /**
       * @description objective 按目标值；gate 按领域门槛；none 基线不足或没有可比较的目标
       * @enum {string}
       */
      basis: 'objective' | 'gate' | 'none';
      detail: string;
      exists: boolean;
    };
    /** EvalGate */
    Gate: {
      baseline_report_id: components['schemas']['Uuid'];
      /** @description 候选在配对用例上的误推送（ADR 0175）；没有设上限时为 null */
      false_push: null | components['schemas']['Ratio'];
      /** @description 误推送的上限（命令行 --max-false-push）；候选的误推送超过它时门禁失败。默认不设上限（null） */
      false_push_max: number | null;
      /** @description 候选在配对用例上的机制命中（ADR 0180）；没有设下限时为 null */
      mechanism_hit: null | components['schemas']['Ratio'];
      /** @description 机制命中的下限（命令行 --min-mechanism-hit）；候选的机制命中低于它时门禁失败。默认不设下限（null） */
      mechanism_hit_min: number | null;
      /** @description 两份报告共有的用例数 n */
      paired_cases: number;
      /** @description 新减旧的 top-1 差值（按用例配对） */
      paired_delta: number;
      /** @description 新减旧的单侧 90% 下界 */
      paired_delta_low: number;
      passed: boolean;
      /** @description 基线 pass^k 通过、候选不通过的用例；不在 waived_cases 中的任何一条都使门禁失败 */
      regressed_cases: string[];
      /** @description n<100 时 -0.10，n≥100 时 -0.05 */
      threshold: number;
      waived_cases: string[];
    };
    /** GateRecord */
    GateRecord: {
      /** @description 机器可读的原因码，与 remediation_attempts 的方式相同；G3 不通过时为模板 guard 的 id */
      code: string;
      detail: string;
      /**
       * @description G1 证据档位；G2 预期收益；G3 安全约束；G4 新颖性；G5 数量；G6 时机
       * @enum {string}
       */
      gate: 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6';
      passed: boolean;
    };
    /**
     * GatewayPolicy
     * @description gateway 策略，来自 Git，经 ConfigMap 挂载（DESIGN §2.1）。只能启用目录中的动作；准入策略与 RBAC 按同一份策略生成。
     */
    'gateway-policy.schema': {
      /** @description 启用的动作。未列出的动作不生成 RBAC 与准入策略，工单直接被拒绝。 */
      actions: {
        /** @description 自动执行只允许用于目录中 auto_execution=allowed 的动作，否则策略加载失败（不变量 7）。 */
        auto_execution?: {
          /** @description 自动执行的命名空间，必须是 namespaces 的子集；命名空间级动作必填，集群级动作不填。 */
          namespaces?: string[];
          /** @description 允许自动批准的规则名；断言 approver_principal 为 auto:<规则名>。 */
          rules: string[];
        };
        id: string;
        /** @description 允许的目标命名空间；命名空间级动作必填，集群级动作（节点）不填。 */
        namespaces?: string[];
      }[];
      /** @description 审批人的作用域（DESIGN §13 approver 角色）。gateway 按目标所在的命名空间核对。 */
      approvers: {
        /** @enum {string} */
        max_tier: 'L' | 'H';
        /** @description "*" 表示全部命名空间（含集群级目标）。 */
        namespaces: string[];
        principal: string;
      }[];
      /** @description 本集群的 cluster_id，必须与断言的 cluster 相同。 */
      cluster: string;
      /** @description gitops_pr 的仓库、路径白名单与补偿控制（ADR 0025）。 */
      gitops?: {
        /** @description 定期检查 base 分支上的提交：由机器人身份直接写入、或由机器人合并的提交为非人工提交，回看窗口内存在时条件 GitMainWatchdog 为 False，gitops_pr 停止推送。 */
        main_watchdog?: {
          /** @description 允许直接写入 base 的机器人账号（例如 renovate[bot]）；gateway 自己的 App 不能列在这里。 */
          allowed_bots?: string[];
          /** @description 检查间隔，Go duration，1s 到 1h，默认 5m。 */
          interval?: string;
          /** @description 回看窗口，Go duration，1h 到 168h，默认 24h。 */
          lookback?: string;
        };
        /** @description 每个仓库每小时最多开出的 PR 数（按进入 executing 的时间计），超出的工单以 gitops_rate_limited 拒绝。默认 2。 */
        max_prs_per_hour?: number;
        repositories: {
          base: string;
          /** @description base 分支没有分支保护时，经批准以补偿控制代替（不变量 12，ADR 0025）：只推送 srenautix/ 分支并在推送前后核对 base、从不合并、每次推送与开 PR 写入审计链、按小时限速、main watchdog。这一项记录批准人与依据，没有它时 base 必须有分支保护。 */
          compensating_controls?: {
            /** Format: date */
            approved_at: string;
            approved_by: string;
            /** @description 批准的出处（issue、章程、ADR 链接）。 */
            reference: string;
          };
          /** @description 允许修改的路径：以 / 结尾的目录前缀、完整路径，或含 * ? [ 的模式（path.Match 语义，* 不跨越 /）。 */
          paths: string[];
          repository: string;
          /** @description 开出 PR 后请求审阅的 GitHub 账号；工单参数中的 reviewers 必须是它的子集。 */
          reviewers?: string[];
        }[];
      };
      /** @default 6 */
      max_auto_executions_per_hour: number;
      /** @description SreNautix 自己的依赖集合（DESIGN §9.1 自我保护）。目标落在其中时一律按 irreversible 加 H 档处理，并且不自动执行。gateway 所在节点自动计入。 */
      self_dependencies?: {
        namespaces?: string[];
        nodes?: string[];
        pg_clusters?: {
          name: string;
          namespace: string;
        }[];
      };
      /** @constant */
      version: 1;
      /** @description workflow_submit 的模板白名单：名称、sha256(JCS(WorkflowTemplate.spec)) 与 ServiceAccount 都必须一致。 */
      workflow_templates?: {
        name: string;
        namespace: string;
        /** @description 参数名到约束；提交的参数必须恰好是这些名称。 */
        parameters: {
          [key: string]: {
            enum?: string[];
            max_length?: number;
            pattern?: string;
          };
        };
        service_account: string;
        sha256: string;
      }[];
    };
    /**
     * Goal
     * @description 主动优化的目标（契约 2.28.0，ADR 0146 §1.2）。目标只引用领域包声明的指标或领域，不含任何自由查询；规格每修改一次 revision 加一。每次分析是一次目标运行（GoalRunSummary），结果见 optimization-output.schema.json
     */
    'goal.schema': {
      cluster_id: components['schemas']['ClusterId'];
      created_at: components['schemas']['Timestamp'];
      /** @description 到期仍未达成时状态为 expired，附最后一次分析的报告 */
      expires_at: components['schemas']['Timestamp'];
      goal_id: components['schemas']['Uuid'];
      /** @description 最近一次运行；还没有运行时为 null */
      last_run: null | components['schemas']['GoalRunSummary'];
      revision: number;
      spec: components['schemas']['GoalSpec'];
      state: components['schemas']['GoalState'];
      /** @description 状态的机器可读原因，例如 failed 的 baseline_insufficient、cancelled 的 user */
      state_reason: string | null;
      updated_at: components['schemas']['Timestamp'];
      $defs: {
        /**
         * GoalState
         * @description queued 排队；analyzing 分析中；recommended 有建议已发布；verifying 验证中；achieved 达成；not_achieved 验证后未达成；no_action 没有差距或没有通过门槛的建议；cancelled 取消；expired 到期；failed 失败（state_reason 写明原因）
         * @enum {string}
         */
        GoalState:
          | 'queued'
          | 'analyzing'
          | 'recommended'
          | 'verifying'
          | 'achieved'
          | 'not_achieved'
          | 'no_action'
          | 'cancelled'
          | 'expired'
          | 'failed';
        /** GoalSpec */
        GoalSpec: {
          budget: components['schemas']['GoalBudget'];
          /** @description 目标值；领域体检没有目标值时为 null，差距按领域的门槛（DomainGates.thresholds） */
          objective: null | components['schemas']['GoalObjective'];
          origin: components['schemas']['GoalOrigin'];
          /** @description 允许的建议类别 */
          outputs: components['schemas']['RecommendationKind'][];
          subject: components['schemas']['GoalSubject'];
        };
        /**
         * RecommendationKind
         * @description ops_pr：ops 仓库的 PR（gitops_pr 提议）；business_issue：业务仓库的 issue
         * @enum {string}
         */
        RecommendationKind: 'ops_pr' | 'business_issue';
        /**
         * GoalOrigin
         * @description 目标的来源：manual 人工下达；checkup 领域的定期体检；trend 趋势扫描；forecast_alert 预测类告警
         */
        GoalOrigin:
          | {
              /** @enum {string} */
              channel: 'console' | 'telegram' | 'api';
              /** @constant */
              kind: 'manual';
              /** @description 下达目标的主体 id；api 为调用方 id */
              principal: string;
            }
          | {
              domain: components['schemas']['DomainId'];
              /** @constant */
              kind: 'checkup';
              schedule_id: string;
            }
          | {
              entity: components['schemas']['EntityKey'];
              /** @constant */
              kind: 'trend';
              /** @description <包>/<领域>/<趋势 id> */
              trend: string;
            }
          | {
              alert_fingerprint: string;
              /** @constant */
              kind: 'forecast_alert';
            };
        /** DomainId */
        DomainId: string;
        /**
         * GoalScope
         * @description 范围白名单：组件键与命名空间；两者都为空表示不限
         */
        GoalScope: {
          components: components['schemas']['ComponentKey'][];
          namespaces: string[];
        };
        /**
         * GoalSubject
         * @description 目标对象：一个指标（带参数），或一个领域的体检
         */
        GoalSubject:
          | {
              indicator: components['schemas']['IndicatorRef'];
              /** @description 按指标的 params schema 校验 */
              params: {
                [key: string]: number | string | boolean;
              };
              scope: components['schemas']['GoalScope'];
              /** @constant */
              type: 'indicator';
            }
          | {
              domain: components['schemas']['DomainId'];
              scope: components['schemas']['GoalScope'];
              /** @constant */
              type: 'domain';
            };
        /**
         * Comparator
         * @enum {string}
         */
        Comparator: 'lt' | 'le' | 'gt' | 'ge';
        /** GoalObjective */
        GoalObjective: {
          comparator: components['schemas']['Comparator'];
          statistic: components['schemas']['IndicatorStatistic'];
          target: number;
          unit: components['schemas']['IndicatorUnit'];
          /** @description 基线窗口，默认 7d，不超过 14d */
          window: components['schemas']['Duration'];
        };
        /**
         * GoalBudget
         * @description 一次运行的预算（ADR 0146 §1.2 的默认值）
         */
        GoalBudget: {
          /** @default 12 */
          checks: number;
          /** @default 8388608 */
          code_bytes: number;
          /** @default 200 */
          code_files: number;
          /** @default 30 */
          dbstats_queries: number;
          /** @default 1200 */
          duration_seconds: number;
          /** @default 300 */
          github_requests: number;
          /** @default 10 */
          logs_queries: number;
          /** @default 400000 */
          tokens: number;
          /** @default 10 */
          traces_queries: number;
        };
        /**
         * GoalCreate
         * @description 下达目标的请求体（POST /v1/goals）。origin 由认证上下文决定（控制台会话为 console，API token 为 api，聊天渠道的确认卡片为 telegram）；budget 只写要改的项，其余取默认值
         */
        GoalCreate: {
          budget?: {
            checks?: number;
            code_bytes?: number;
            code_files?: number;
            dbstats_queries?: number;
            duration_seconds?: number;
            github_requests?: number;
            logs_queries?: number;
            tokens?: number;
            traces_queries?: number;
          };
          cluster_id: components['schemas']['ClusterId'];
          /** @description 有效期，默认 14d，不超过 30d */
          expires_in?: components['schemas']['Duration'];
          objective: null | components['schemas']['GoalObjective'];
          outputs: components['schemas']['RecommendationKind'][];
          subject: components['schemas']['GoalSubject'];
        };
        /**
         * GoalRunState
         * @description queued 排队；deferred 被准入推迟（defer_reason）；running 执行中；concluded 结束（result）；failed 失败；cancelled 目标取消
         * @enum {string}
         */
        GoalRunState: 'queued' | 'deferred' | 'running' | 'concluded' | 'failed' | 'cancelled';
        /** GoalRunSummary */
        GoalRunSummary: {
          /** @description 本次运行发现或更新的发现数 */
          findings: number;
          finished_at: null | components['schemas']['Timestamp'];
          /** @description 差距是否成立；基线之前为 null */
          gap: boolean | null;
          goal_id: components['schemas']['Uuid'];
          goal_revision: number;
          queued_at: components['schemas']['Timestamp'];
          /** @description deferred 的原因（budget、storm、incident、load_guard、rate_limit、schedule_window）或 failed 的原因（baseline_insufficient、model_unavailable、budget_exhausted、deadline、datasource、internal） */
          reason: string | null;
          /** @description 通过全部门槛的建议数 */
          recommendations: number;
          /** @description concluded 时的结果：no_gap 没有差距（不调用模型）；recommended 有通过门槛的建议；report_only 有发现、没有建议通过门槛；其余状态为 null */
          result: null | ('no_gap' | 'recommended' | 'report_only');
          run_id: components['schemas']['Uuid'];
          started_at: null | components['schemas']['Timestamp'];
          state: components['schemas']['GoalRunState'];
        };
      };
    };
    /**
     * GoalBudget
     * @description 一次运行的预算（ADR 0146 §1.2 的默认值）
     */
    GoalBudget: {
      /** @default 12 */
      checks: number;
      /** @default 8388608 */
      code_bytes: number;
      /** @default 200 */
      code_files: number;
      /** @default 30 */
      dbstats_queries: number;
      /** @default 1200 */
      duration_seconds: number;
      /** @default 300 */
      github_requests: number;
      /** @default 10 */
      logs_queries: number;
      /** @default 400000 */
      tokens: number;
      /** @default 10 */
      traces_queries: number;
    };
    /**
     * GoalCreate
     * @description 下达目标的请求体（POST /v1/goals）。origin 由认证上下文决定（控制台会话为 console，API token 为 api，聊天渠道的确认卡片为 telegram）；budget 只写要改的项，其余取默认值
     */
    GoalCreate: {
      budget?: {
        checks?: number;
        code_bytes?: number;
        code_files?: number;
        dbstats_queries?: number;
        duration_seconds?: number;
        github_requests?: number;
        logs_queries?: number;
        tokens?: number;
        traces_queries?: number;
      };
      cluster_id: components['schemas']['ClusterId'];
      /** @description 有效期，默认 14d，不超过 30d */
      expires_in?: components['schemas']['Duration'];
      objective: null | components['schemas']['GoalObjective'];
      outputs: components['schemas']['RecommendationKind'][];
      subject: components['schemas']['GoalSubject'];
    };
    /**
     * GoalCreatedEvent
     * @description 目标创建（契约 2.28.0）
     */
    GoalCreated: {
      payload: components['schemas']['goal.schema'];
      /** @constant */
      type: 'goal.created';
    } & components['schemas']['Header'];
    /** GoalObjective */
    GoalObjective: {
      comparator: components['schemas']['Comparator'];
      statistic: components['schemas']['IndicatorStatistic'];
      target: number;
      unit: components['schemas']['IndicatorUnit'];
      /** @description 基线窗口，默认 7d，不超过 14d */
      window: components['schemas']['Duration'];
    };
    /**
     * GoalOrigin
     * @description 目标的来源：manual 人工下达；checkup 领域的定期体检；trend 趋势扫描；forecast_alert 预测类告警
     */
    GoalOrigin:
      | {
          /** @enum {string} */
          channel: 'console' | 'telegram' | 'api';
          /** @constant */
          kind: 'manual';
          /** @description 下达目标的主体 id；api 为调用方 id */
          principal: string;
        }
      | {
          domain: components['schemas']['DomainId'];
          /** @constant */
          kind: 'checkup';
          schedule_id: string;
        }
      | {
          entity: components['schemas']['EntityKey'];
          /** @constant */
          kind: 'trend';
          /** @description <包>/<领域>/<趋势 id> */
          trend: string;
        }
      | {
          alert_fingerprint: string;
          /** @constant */
          kind: 'forecast_alert';
        };
    /**
     * GoalRunConcludedEvent
     * @description 目标运行结束（契约 2.28.0），含失败与没有差距
     */
    GoalRunConcluded: {
      payload: {
        goal_id: components['schemas']['Uuid'];
        goal_revision: number;
        /** @description 运行输出；在基线之前失败时为 null */
        output: null | components['schemas']['optimization-output.schema'];
        run_id: components['schemas']['Uuid'];
        summary: components['schemas']['GoalRunSummary'];
      };
      /** @constant */
      type: 'goal.run.concluded';
    } & components['schemas']['Header'];
    /**
     * GoalRunState
     * @description queued 排队；deferred 被准入推迟（defer_reason）；running 执行中；concluded 结束（result）；failed 失败；cancelled 目标取消
     * @enum {string}
     */
    GoalRunState: 'queued' | 'deferred' | 'running' | 'concluded' | 'failed' | 'cancelled';
    /** GoalRunSummary */
    GoalRunSummary: {
      /** @description 本次运行发现或更新的发现数 */
      findings: number;
      finished_at: null | components['schemas']['Timestamp'];
      /** @description 差距是否成立；基线之前为 null */
      gap: boolean | null;
      goal_id: components['schemas']['Uuid'];
      goal_revision: number;
      queued_at: components['schemas']['Timestamp'];
      /** @description deferred 的原因（budget、storm、incident、load_guard、rate_limit、schedule_window）或 failed 的原因（baseline_insufficient、model_unavailable、budget_exhausted、deadline、datasource、internal） */
      reason: string | null;
      /** @description 通过全部门槛的建议数 */
      recommendations: number;
      /** @description concluded 时的结果：no_gap 没有差距（不调用模型）；recommended 有通过门槛的建议；report_only 有发现、没有建议通过门槛；其余状态为 null */
      result: null | ('no_gap' | 'recommended' | 'report_only');
      run_id: components['schemas']['Uuid'];
      started_at: null | components['schemas']['Timestamp'];
      state: components['schemas']['GoalRunState'];
    };
    /**
     * GoalScope
     * @description 范围白名单：组件键与命名空间；两者都为空表示不限
     */
    GoalScope: {
      components: components['schemas']['ComponentKey'][];
      namespaces: string[];
    };
    /** GoalSpec */
    GoalSpec: {
      budget: components['schemas']['GoalBudget'];
      /** @description 目标值；领域体检没有目标值时为 null，差距按领域的门槛（DomainGates.thresholds） */
      objective: null | components['schemas']['GoalObjective'];
      origin: components['schemas']['GoalOrigin'];
      /** @description 允许的建议类别 */
      outputs: components['schemas']['RecommendationKind'][];
      subject: components['schemas']['GoalSubject'];
    };
    /**
     * GoalState
     * @description queued 排队；analyzing 分析中；recommended 有建议已发布；verifying 验证中；achieved 达成；not_achieved 验证后未达成；no_action 没有差距或没有通过门槛的建议；cancelled 取消；expired 到期；failed 失败（state_reason 写明原因）
     * @enum {string}
     */
    GoalState:
      | 'queued'
      | 'analyzing'
      | 'recommended'
      | 'verifying'
      | 'achieved'
      | 'not_achieved'
      | 'no_action'
      | 'cancelled'
      | 'expired'
      | 'failed';
    /**
     * GoalSubject
     * @description 目标对象：一个指标（带参数），或一个领域的体检
     */
    GoalSubject:
      | {
          indicator: components['schemas']['IndicatorRef'];
          /** @description 按指标的 params schema 校验 */
          params: {
            [key: string]: number | string | boolean;
          };
          scope: components['schemas']['GoalScope'];
          /** @constant */
          type: 'indicator';
        }
      | {
          domain: components['schemas']['DomainId'];
          scope: components['schemas']['GoalScope'];
          /** @constant */
          type: 'domain';
        };
    /**
     * SuspectedCommonCauseGroup
     * @description 疑似由同一根因引起的一组事件：事件时间窗与节点信号的时间段（按 criteria 放宽）重叠、事件组件在这些节点上。分组是启发式的疑似结论，依据全部列出
     */
    Group: {
      /** @description 组内全部事件的成员告警名，排序去重 */
      alertnames: string[];
      criteria: components['schemas']['Criteria'];
      /** @description sha256:<sha256(JCS([cluster_id, kind, 各节点信号时间段]))>，同样的信号得到同样的 id */
      group_id: components['schemas']['Sha256'];
      incidents: components['schemas']['GroupIncident'][];
      kind: components['schemas']['GroupKind'];
      nodes: components['schemas']['GroupNode'][];
      /** @constant */
      suspected: true;
      /** @description 全部节点信号时间段的范围 */
      window: components['schemas']['TimeWindow'];
    };
    /**
     * IncidentExportGroupBy
     * @description incident 只给出事件明细；series 另外按系列汇总
     * @enum {string}
     */
    GroupBy: 'incident' | 'series';
    /** SuspectedCommonCauseIncident */
    GroupIncident: {
      alertnames: string[];
      /** @description 事件时间窗内组件对象上的计数（与摘要的 counts 相同），例如调度失败中提到内存的次数 */
      counts: components['schemas']['Count'][];
      incident_id: components['schemas']['Uuid'];
      /** @description 有本组信号、并且组件在事件时间窗或信号时间段内所在的节点 */
      nodes: string[];
      /** @description 事件时间窗与这些节点的信号时间段重叠的总秒数（时间段先取并集）；事件开始于信号结束之后、仍在 after_seconds 以内时为 0 */
      overlap_seconds: number;
      window: components['schemas']['TimeWindow'];
    };
    /**
     * IncidentExportGroupingParams
     * @description 疑似同一根因分组实际使用的参数（ADR 0185 §5），由查询参数 group_gap、group_before、group_after、group_min_incidents 覆盖默认值。每个分组的 criteria 另外列出它的信号 reason
     */
    GroupingParams: {
      after_seconds: number;
      before_seconds: number;
      gap_seconds: number;
      min_incidents: number;
    };
    /**
     * SuspectedCommonCauseKind
     * @description 疑似同一根因的种类。node_memory_eviction：节点内存不足，kubelet 驱逐 Pod 或节点进入内存压力。以后的契约版本会增加取值，使用方必须容忍未知的种类
     * @enum {string}
     */
    GroupKind: 'node_memory_eviction';
    /** SuspectedCommonCauseNode */
    GroupNode: {
      /** @description 信号时间段内这个节点上（节点对象与其上的全部 Pod）的各原因计数 */
      counts: components['schemas']['Count'][];
      node: string;
      /** @description 这个节点上参与本组的信号时间段，按开始时间排序 */
      signal_windows: components['schemas']['TimeWindow'][];
    };
    /** OutboxEventHeader */
    Header: {
      cluster_id: components['schemas']['ClusterId'];
      event_id: components['schemas']['Uuid'];
      occurred_at: components['schemas']['Timestamp'];
      owner: components['schemas']['Owner'];
      schema_version: string;
      /** @description 所有者 outbox 内单调递增；游标形如 <owner>:<seq> */
      seq: number;
    };
    /**
     * IncidentHeadline
     * @description 事件的问题陈述（ADR 0190）。头条告警与通知标题的症状告警是同一组：仍在事件中、正在触发的 symptom 告警；没有时取正在触发的 critical 告警；再没有时取全部仍在事件中的告警。组内取开始时间最早的一条，同时开始时取 alert_id 较小的
     */
    Headline: {
      /** @description 头条告警的 alert_id */
      alert_id: string;
      alertname: string;
      /** @description 最近一次完成的研判的一句话结论（ResearchRunSummary.summary）；没有完成的研判或研判没有结论时为 null */
      research_summary: string | null;
      /** @description 头条告警的开始时间 */
      started_at: components['schemas']['Timestamp'];
      /** @description 头条告警的 summary 注解，没有时取 description 注解；都没有时为 null。告警注解原文，属于不可信文本 */
      summary: string | null;
    };
    /** Hypothesis */
    Hypothesis: {
      /** @description 针对这个假设执行完成的区分性检查数（失败的检查不计） */
      checks_run?: number;
      id: string;
      mechanism: string;
      /** @description 支撑机制的错误样例卡（契约 2.42.0，ADR 0177）：只保留本次运行中存在、带错误样例并且取得了日志行的卡；没有机制引用时不出现 */
      mechanism_refs?: components['schemas']['EvidenceRef'][];
      parent_id: string | null;
      refuting: components['schemas']['EvidenceRef'][];
      root_component: components['schemas']['ComponentKey'];
      /** @description 假设来自阶段 A 的规则判定（契约 2.43.0，ADR 0178）：<pack>/<规则 id>，id 为 h7–h9。它只在区分性检查在规则的卡片条件上给出不满足条件的结果时被推翻；模型的假设没有这个字段 */
      rule_id?: string;
      /**
       * @description 假设账本状态：pending 待检验；supported 支持；refuted 推翻；inconclusive 检验后仍无法判定
       * @enum {string}
       */
      status: 'pending' | 'supported' | 'refuted' | 'inconclusive';
      /** @description 账本给出状态的依据，按时间顺序，例如“支持卡：card:31、card:38”“相反的正常卡：card:25”“人工反馈确认根因” */
      status_reasons?: string[];
      supporting: components['schemas']['EvidenceRef'][];
    };
    /**
     * ExportedIncident
     * @description 导出的一个事件
     */
    Incident: {
      /** @description 成员告警的告警名，去重排序；离开时仍在触发的成员（转到了别的事件）不算 */
      alertnames: string[];
      business_domain: null | components['schemas']['BusinessDomainId'];
      categories: components['schemas']['IncidentCategory'][];
      cluster_id: components['schemas']['ClusterId'];
      components: components['schemas']['ComponentKey'][];
      conclusion: components['schemas']['Conclusion'];
      /** @description 事件恢复的时刻；仍在触发时为 null */
      ended_at: null | components['schemas']['Timestamp'];
      /** @description 最新阶段 A 报告里 abnormal 与 undeterminable 的证据卡，abnormal 在前 */
      evidence: components['schemas']['EvidenceCard'][];
      /** @description 累计触发时长：成员告警触发区间的并集（ADR 0184 的发生）的总长，仍在触发的区间算到 generated_at */
      firing_seconds: number;
      first_firing_at: components['schemas']['Timestamp'];
      incident_id: components['schemas']['Uuid'];
      issues: components['schemas']['Issue'][];
      kube_warnings: components['schemas']['Summary'];
      label: components['schemas']['IncidentLabel'];
      /** @description 最后一次开始触发的时刻：成员告警 starts_at 的最大值 */
      last_firing_at: components['schemas']['Timestamp'];
      /** @description 合并进本事件的事件数（incident_aliases） */
      merged_count: number;
      /** @description 成员告警触发区间合并后的段数，即发生次数 */
      occurrences: number;
      primary_category: components['schemas']['IncidentCategory'];
      primary_service: null | components['schemas']['ServiceId'];
      primary_service_source: null | components['schemas']['ServiceSource'];
      /** @description 版本原因为 reopened 的版本数（ADR 0132、0184） */
      reopened_count: number;
      root: {
        ambiguous: boolean;
        component: null | components['schemas']['ComponentKey'];
        entity: null | components['schemas']['EntityRef'];
      };
      /** @description 事件的系列键（ADR 0184）；之前版本写入的事件与没有根因的事件为 null */
      series_key: string | null;
      /** @description 事件的服务（契约 2.54.0，ADR 0193） */
      services: components['schemas']['ServiceId'][];
      severity: components['schemas']['Severity'];
      /** @enum {string} */
      state: 'firing' | 'resolved';
    };
    /**
     * IncidentExport
     * @description GET /v1/incidents/export 的 JSON 结果（契约 2.49.0，ADR 0186）：时间窗内按条件筛出的事件明细、按系列的汇总（group=series 时）、每个集群的 Kubernetes Warning 查询状态与疑似同一根因的分组。告警、注解、模型与证据卡给出的文字照原样给出，与 GET /v1/incidents/{incident_ref} 相同
     */
    'incident-export.schema': {
      /** @description 全部集群的 Kubernetes Warning 查询都成功且没有截断时为 true */
      complete: boolean;
      filters: components['schemas']['Filters'];
      generated_at: components['schemas']['Timestamp'];
      group: components['schemas']['GroupBy'];
      grouping: components['schemas']['GroupingParams'];
      /** @description 事件明细，按 first_firing_at 从新到旧、同一时刻按 incident_id 从大到小 */
      incidents: components['schemas']['Incident'][];
      /** @description 每个导出了事件的集群一项，按 cluster_id 排序 */
      kube_warnings: components['schemas']['ClusterKubeWarnings'][];
      next_cursor: string | null;
      /** @description group=series 时为按系列的汇总，按最近一次触发从新到旧；group=incident 时为 null */
      series: null | components['schemas']['Series'][];
      /** @description suppressed=false 时，本次导出覆盖的范围内（到最后一个导出的事件为止）被抑制、没有导出的事件数；suppressed=true 时为 0 */
      suppressed_count: number;
      /** @description 符合条件的事件多于 limit 时为 true，余下的事件用 next_cursor 继续导出 */
      truncated: boolean;
      /** @description 请求的时间窗；与它有重叠的事件被导出 */
      window: components['schemas']['TimeWindow'];
      $defs: {
        /**
         * IncidentExportGroupBy
         * @description incident 只给出事件明细；series 另外按系列汇总
         * @enum {string}
         */
        GroupBy: 'incident' | 'series';
        /**
         * IncidentExportFilters
         * @description 实际使用的筛选条件，语义与 GET /v1/incidents 相同
         */
        Filters: {
          business_domain: components['schemas']['BusinessDomainId'][];
          category: components['schemas']['IncidentCategory'][];
          cluster_id: null | components['schemas']['ClusterId'];
          component: null | components['schemas']['ComponentKey'];
          exclude_business_domain: components['schemas']['BusinessDomainId'][];
          exclude_category: components['schemas']['AlertCategory'][];
          exclude_component: components['schemas']['ComponentKey'][];
          service: components['schemas']['ServiceId'][];
          severity: null | components['schemas']['Severity'];
          /** @description 是否导出被抑制的事件 */
          suppressed: boolean;
        };
        /**
         * IncidentExportGroupingParams
         * @description 疑似同一根因分组实际使用的参数（ADR 0185 §5），由查询参数 group_gap、group_before、group_after、group_min_incidents 覆盖默认值。每个分组的 criteria 另外列出它的信号 reason
         */
        GroupingParams: {
          after_seconds: number;
          before_seconds: number;
          gap_seconds: number;
          min_incidents: number;
        };
        /**
         * ExportedIncident
         * @description 导出的一个事件
         */
        Incident: {
          /** @description 成员告警的告警名，去重排序；离开时仍在触发的成员（转到了别的事件）不算 */
          alertnames: string[];
          business_domain: null | components['schemas']['BusinessDomainId'];
          categories: components['schemas']['IncidentCategory'][];
          cluster_id: components['schemas']['ClusterId'];
          components: components['schemas']['ComponentKey'][];
          conclusion: components['schemas']['Conclusion'];
          /** @description 事件恢复的时刻；仍在触发时为 null */
          ended_at: null | components['schemas']['Timestamp'];
          /** @description 最新阶段 A 报告里 abnormal 与 undeterminable 的证据卡，abnormal 在前 */
          evidence: components['schemas']['EvidenceCard'][];
          /** @description 累计触发时长：成员告警触发区间的并集（ADR 0184 的发生）的总长，仍在触发的区间算到 generated_at */
          firing_seconds: number;
          first_firing_at: components['schemas']['Timestamp'];
          incident_id: components['schemas']['Uuid'];
          issues: components['schemas']['Issue'][];
          kube_warnings: components['schemas']['Summary'];
          label: components['schemas']['IncidentLabel'];
          /** @description 最后一次开始触发的时刻：成员告警 starts_at 的最大值 */
          last_firing_at: components['schemas']['Timestamp'];
          /** @description 合并进本事件的事件数（incident_aliases） */
          merged_count: number;
          /** @description 成员告警触发区间合并后的段数，即发生次数 */
          occurrences: number;
          primary_category: components['schemas']['IncidentCategory'];
          primary_service: null | components['schemas']['ServiceId'];
          primary_service_source: null | components['schemas']['ServiceSource'];
          /** @description 版本原因为 reopened 的版本数（ADR 0132、0184） */
          reopened_count: number;
          root: {
            ambiguous: boolean;
            component: null | components['schemas']['ComponentKey'];
            entity: null | components['schemas']['EntityRef'];
          };
          /** @description 事件的系列键（ADR 0184）；之前版本写入的事件与没有根因的事件为 null */
          series_key: string | null;
          /** @description 事件的服务（契约 2.54.0，ADR 0193） */
          services: components['schemas']['ServiceId'][];
          severity: components['schemas']['Severity'];
          /** @enum {string} */
          state: 'firing' | 'resolved';
        };
        /**
         * ExportedConclusion
         * @description 事件的研判结论：最近一次完成的阶段 B 研判；没有时取最新版本的阶段 A 处置；都没有时 source 为 none
         */
        Conclusion: {
          /** @description 研判完成或阶段 A 报告生成的时刻 */
          at: null | components['schemas']['Timestamp'];
          /** @description 阶段 B 的结论档位；source 不是 research 时为 null */
          conclusion_level: null | components['schemas']['ConclusionLevel'];
          disposition: null | components['schemas']['Disposition'];
          /** @description source 为 stage_a 时为阶段 A 报告的 disposition_reason，其余为 null */
          disposition_reason: string | null;
          /** @description 结论所针对的事件版本 */
          incident_version: number | null;
          run_id: null | components['schemas']['Uuid'];
          /** @enum {string} */
          source: 'research' | 'stage_a' | 'none';
          /** @description 阶段 B 研判的摘要（模型生成） */
          summary: string | null;
          /** @description 处置或结论档位为 undetermined、或者没有任何结论时，给出原因；其余为 null */
          undetermined: null | components['schemas']['Undetermined'];
        };
        /** ExportedUndetermined */
        Undetermined: {
          /** @description 登记表中的原因码：研判的停止原因、研判失败的类型、入队跳过的原因，以及事件最近一个有终态记录的版本上 research、stage_a 阶段的终态记录 */
          codes: components['schemas']['Reason'][];
          /** @description 阶段 B 研判给出的无法判定的原因（模型生成） */
          undetermined_reason: string | null;
        };
        /** ExportedReason */
        Reason: {
          code: string;
          /** @description 记录带的说明（错误摘要等） */
          detail: string | null;
          level: components['schemas']['Level'];
          stage: components['schemas']['Stage'];
          /** @description 登记表中的中文说明 */
          text: string;
        };
        /** ExportedEvidenceCard */
        EvidenceCard: {
          card_id: string;
          /** @description EvidenceResult.reason.kind，例如 no_data（查询没有样本） */
          reason_kind: string;
          ref: components['schemas']['EvidenceRef'];
          /** @description 一句摘要：主值（有时）加上判定说明的第一句 */
          summary: string;
          title: components['schemas']['LocalizedText'];
          /** @enum {string} */
          verdict: 'abnormal' | 'undeterminable';
        };
        /**
         * ExportedIssue
         * @description 事件关联的 GitHub issue（server.github_issues）；同一系列复用的 issue（ADR 0184）reused 为 true
         */
        Issue: {
          number: number;
          /** @description owner/name */
          repo: string;
          reused: boolean;
          /**
           * @description closed 表示人已经在 GitHub 上关闭
           * @enum {string}
           */
          state: 'open' | 'closed';
          url: string;
        };
        /**
         * ExportedSeries
         * @description 同一系列的事件的汇总：有系列键（ADR 0184）时按系列键，没有时按 告警名集合 + 根因组件
         */
        Series: {
          alertnames: string[];
          cluster_id: components['schemas']['ClusterId'];
          /** @description 最后一个事件恢复的时刻；有事件仍在触发时为 null */
          ended_at: null | components['schemas']['Timestamp'];
          firing_seconds: number;
          first_firing_at: components['schemas']['Timestamp'];
          /** @description 按 first_firing_at 从新到旧 */
          incident_ids: components['schemas']['Uuid'][];
          /** @description 按 repo 与 number 去重 */
          issues: components['schemas']['Issue'][];
          key: string;
          /**
           * @description series_key：事件的系列键；alertnames_root：事件没有系列键，按 <根因组件>|<告警名,…> 求出
           * @enum {string}
           */
          key_source: 'series_key' | 'alertnames_root';
          last_firing_at: components['schemas']['Timestamp'];
          /** @description 全部事件的成员告警触发区间合并后的段数 */
          occurrences: number;
          root_component: null | components['schemas']['ComponentKey'];
        };
        /**
         * ExportedClusterKubeWarnings
         * @description 一个集群的 KubeWarningReport（ADR 0185）去掉 summaries（摘要放在每个事件的 kube_warnings 上）
         */
        ClusterKubeWarnings: {
          cluster_id: components['schemas']['ClusterId'];
          complete: boolean;
          groups: components['schemas']['Group'][];
          queries: components['schemas']['Query'][];
          step_seconds: number;
          window: components['schemas']['TimeWindow'];
        };
        /**
         * IncidentExportRecord
         * @description format=ndjson 时的一行。顺序：一行 header，每个事件一行 incident，group=series 时每个系列一行 series，每个集群一行 kube_warnings，最后一行 end
         */
        Record:
          | {
              filters: components['schemas']['Filters'];
              generated_at: components['schemas']['Timestamp'];
              group: components['schemas']['GroupBy'];
              grouping: components['schemas']['GroupingParams'];
              /** @constant */
              type: 'header';
              window: components['schemas']['TimeWindow'];
            }
          | {
              incident: components['schemas']['Incident'];
              /** @constant */
              type: 'incident';
            }
          | {
              series: components['schemas']['Series'];
              /** @constant */
              type: 'series';
            }
          | {
              kube_warnings: components['schemas']['ClusterKubeWarnings'];
              /** @constant */
              type: 'kube_warnings';
            }
          | {
              complete: boolean;
              /** @description 导出的事件数 */
              incidents: number;
              next_cursor: string | null;
              suppressed_count: number;
              truncated: boolean;
              /** @constant */
              type: 'end';
            };
      };
    };
    /**
     * Incident
     * @description 持久化的事件（DESIGN §2.2、§5）。每次对账按确定性规则重算一次，再与已持久化的事件对账；成员或根因变化时 incident_version 加一
     */
    'incident.schema': {
      /** @description 合并进本事件的旧事件（incident_aliases：from → into）。旧 URL 与旧标签经别名解析到本事件 */
      aliases: components['schemas']['Alias'][];
      /** @description primary_service 所属的业务领域（契约 2.53.0）；primary_service 为 null 时为 null */
      business_domain?: null | components['schemas']['BusinessDomainId'];
      /** @description 前 k 个候选根因，按得分从高到低 */
      candidates: components['schemas']['RootCandidate'][];
      /** @description 当前成员告警的类别的并集，按字典序排列、不重复，至少一项（契约 2.46.0，ADR 0183）；没有当前成员时取全部成员。之前版本写下的事件由数据修正 incident/categories 补上 */
      categories?: components['schemas']['IncidentCategory'][];
      /** @description changes 中每个变更与事件的关联记录，顺序与 changes 相同：分级、依据、支撑 high 的成员告警与是否回退。由确定性代码计算（ADR 0169，契约 2.37.0）；之前版本的事件没有这个字段 */
      change_links?: components['schemas']['ChangeLink'][];
      /** @description 首次触发前 30 分钟到结束之间、触及事件组件的变更 */
      changes: components['schemas']['ChangeEvent'][];
      /** @description 处理人，读取最新版本时由中心附上（契约 2.59.0，ADR 0195）；没有人认领时为 null。事件流与历史版本没有这个字段 */
      claim?: null | components['schemas']['Claim'];
      cluster_id: components['schemas']['ClusterId'];
      /** @description 根因、候选与成员组件的可读名称；读取时由中心附上，事件流与旧版本的事件没有这个字段 */
      component_names?: components['schemas']['ComponentNames'];
      /** @description 成员告警涉及的组件，根因在前 */
      components: components['schemas']['ComponentKey'][];
      created_at: components['schemas']['Timestamp'];
      ended_at: null | components['schemas']['Timestamp'];
      first_firing_at: components['schemas']['Timestamp'];
      /** @description 问题陈述，读取最新版本时由中心附上（契约 2.56.0，ADR 0190）；事件没有仍在其中的成员告警时为 null。事件流与历史版本没有这个字段 */
      headline?: null | components['schemas']['Headline'];
      incident_id: components['schemas']['Uuid'];
      incident_version: number;
      label: components['schemas']['IncidentLabel'];
      members: components['schemas']['Member'][];
      /** @description state=merged 时指向吸收本事件的事件 */
      merged_into: null | components['schemas']['Uuid'];
      /** @description 至少 50% 的证据卡没有数据（DESIGN §7.1） */
      observability_blind: boolean;
      /** @description 主类别（契约 2.46.0，ADR 0183）：根因组件上的当前成员告警中最严重的一个的类别；根因组件上没有成员告警（没有根因或沉默根因）时取全部当前成员中最严重的一个。同样严重时取开始更早的，再按 alert_id 的字典序 */
      primary_category?: components['schemas']['IncidentCategory'];
      /** @description 主服务（契约 2.53.0，ADR 0193 §4）：先在服务来源不是 namespace 的成员中取，没有时再在 namespace 来源的成员中取；每一轮取根因组件上最严重的成员的服务，根因组件上没有这样的成员时取全部这样的成员中最严重的一个。都没有服务时为 null */
      primary_service?: null | components['schemas']['ServiceId'];
      /** @description primary_service 取自的成员的服务来源；primary_service 为 null 时为 null。namespace 表示推定 */
      primary_service_source?: null | components['schemas']['ServiceSource'];
      /** @description 最近一次完成的研判给出的根因，读取时由中心附上（ADR 0104 §14）；没有给出根因的研判、事件流与旧版本的事件没有这个字段 */
      research_root?: components['schemas']['ResearchRoot'];
      root: components['schemas']['Root'];
      /** @description 当前成员告警的服务的并集，按字典序排列、不重复，不含 null（契约 2.53.0，ADR 0193 §4）；没有当前成员时取全部成员。之前版本写下的事件没有这个字段，由数据修正补上 */
      services?: components['schemas']['ServiceId'][];
      severity: components['schemas']['Severity'];
      /** @description 本事件由哪个事件拆分而来 */
      split_from: null | components['schemas']['Uuid'];
      /** @enum {string} */
      state: 'firing' | 'resolved' | 'merged';
      /** @description 命中 SreNautix 自己的抑制规则，或全部触发中的成员都被告警源静默（silenced）；告警源的抑制规则（inhibited）不算（ADR 0163）。没有触发中的成员时保持最后的取值。只影响 SreNautix 的消息与研判 */
      suppressed: boolean;
      /** @description 本版本使用的拓扑事件 seq */
      topology_version: number;
      updated_at: components['schemas']['Timestamp'];
      $defs: {
        /**
         * IncidentClaim
         * @description 事件的处理人（ADR 0195）
         */
        Claim: {
          /**
           * @description 认领时所用的渠道
           * @enum {string}
           */
          channel: 'console' | 'grafana' | 'telegram' | 'feishu';
          claimed_at: components['schemas']['Timestamp'];
          /** @description 认领人的主体 id（与反馈、审批相同） */
          principal_id: string;
        };
        /**
         * IncidentHeadline
         * @description 事件的问题陈述（ADR 0190）。头条告警与通知标题的症状告警是同一组：仍在事件中、正在触发的 symptom 告警；没有时取正在触发的 critical 告警；再没有时取全部仍在事件中的告警。组内取开始时间最早的一条，同时开始时取 alert_id 较小的
         */
        Headline: {
          /** @description 头条告警的 alert_id */
          alert_id: string;
          alertname: string;
          /** @description 最近一次完成的研判的一句话结论（ResearchRunSummary.summary）；没有完成的研判或研判没有结论时为 null */
          research_summary: string | null;
          /** @description 头条告警的开始时间 */
          started_at: components['schemas']['Timestamp'];
          /** @description 头条告警的 summary 注解，没有时取 description 注解；都没有时为 null。告警注解原文，属于不可信文本 */
          summary: string | null;
        };
        /**
         * ChangeLink
         * @description 变更与事件的关联（ADR 0169）。high：变更时刻到成员告警开始不超过变更窗口、告警所在组件的问题不早于变更 10 分钟以上，变更直接作用在这个告警的对象上（component_match、acts_on 或 retire_scrape_job），并且至少一条 symptom 或 cause 角色的成员告警落在变更的目标上、开始不早于变更；medium：满足时间条件，只经拓扑可达（置信度不低于归并阈值）关联，或直接作用但没有新信号；low：只经命名空间、逻辑归属或尚未同步关联，或变更晚于它自己目标上已经开始的问题
         */
        ChangeLink: {
          /** @description 关联依据，按枚举顺序排列，不重复。component_match：成员告警的组件就是变更目标所属的组件；acts_on：成员告警落在变更中按强依据挂上的 Job 经 egress_to 访问的组件上；topology_reach：成员告警的组件沿置信度不低于归并阈值的边可达变更目标；namespace：没有对象的告警按命名空间归到变更；logical_owner：没有对象的告警按逻辑归属（同一逻辑组件，或没有对象的变更类告警）归到变更；retire_scrape_job：告警报的抓取 job 随这次退役失去全部目标；pending_sync：已合并、尚未同步的提交落在告警所在的应用上；late：变更晚于它自己目标上已经开始的问题 */
          basis: (
            | 'component_match'
            | 'acts_on'
            | 'topology_reach'
            | 'namespace'
            | 'logical_owner'
            | 'retire_scrape_job'
            | 'pending_sync'
            | 'late'
          )[];
          change_id: string;
          grade: components['schemas']['ChangeGrade'];
          /** @description grade 为 high 时支撑它的成员告警 alert_id（排序）；其余分级为空 */
          new_signals: string[];
          /** @description 变更把版本退回到更早一次变更之前的版本：revision 等于事件中更早一次变更的 previous_revision，previous_revision 等于那次变更的 revision */
          rollback: boolean;
        };
        /**
         * ChangeGrade
         * @enum {string}
         */
        ChangeGrade: 'high' | 'medium' | 'low';
        /** ResearchRoot */
        ResearchRoot: {
          component: components['schemas']['ComponentKey'];
          /** @description 研判根因与事件根因按属主粒度比较不一致（Pod 与它所属的 Deployment 算一致）。只标记，事件不拆分，分组与根因不变 */
          mismatch: boolean;
          run_id: components['schemas']['Uuid'];
        };
        /**
         * IncidentLabel
         * @description 稳定标签 <根组件>:<首次触发时间取整到 10 分钟>，同一标签冲突时追加 ~2、~3
         */
        IncidentLabel: string;
        /** IncidentRoot */
        Root: {
          /** @description 第一与第二候选的分差小于 δ（默认 0.1）；两个候选的证据链都执行 */
          ambiguous: boolean;
          /** @description 排名第一的候选；没有候选时为 null */
          component: null | components['schemas']['ComponentKey'];
          entity: null | components['schemas']['EntityRef'];
          /** @description 第一与第二候选的分差；只有一个候选时为 null */
          margin: number | null;
          /** @description 根因由沉默根因探测卡加入，没有指向它的告警 */
          silent_root: boolean;
        };
        /** RootCandidate */
        RootCandidate: {
          component: components['schemas']['ComponentKey'];
          /** @description 在折叠强连通分量后的依赖图上的深度，只用于平分时排序 */
          depth: number;
          /** @description 能解释的症状告警 alert_id */
          explains: string[];
          score: number;
          /**
           * @description alert：有指向它的 cause/change 告警；change：有触及它的变更；hub：没有告警的集群枢纽，至少 3 个独立依赖方同时出现告警；probe：沉默根因探测卡异常；symptom：只有症状告警
           * @enum {string}
           */
          source: 'alert' | 'change' | 'hub' | 'probe' | 'symptom';
          terms: components['schemas']['ScoreTerms'];
        };
        /**
         * RootScoreTerms
         * @description 根因得分的各项（DESIGN §5），每项在 [0,1] 内，乘以 rca-params 中的权重后求和
         */
        ScoreTerms: {
          chronic_penalty: number;
          coverage: number;
          precedence: number;
          recent_change: number;
          role_prior: number;
        };
        /** IncidentMember */
        Member: {
          alert_id: string;
          alertname: string;
          business_domain?: null | components['schemas']['BusinessDomainId'];
          /** @description 告警的类别（Alert.classification.category，契约 2.46.0）；之前版本写下的成员没有这个字段 */
          category?: components['schemas']['IncidentCategory'];
          component: null | components['schemas']['ComponentKey'];
          ends_at: null | components['schemas']['Timestamp'];
          joined_version: number;
          /** @description 拆分时离开本事件的版本；仍是成员时为 null */
          left_version: number | null;
          role: components['schemas']['AlertRole'];
          /** @description 告警的服务（Alert.classification.service，契约 2.53.0）；之前版本写下的成员没有这个字段 */
          service?: null | components['schemas']['ServiceId'];
          service_source?: components['schemas']['ServiceSource'];
          severity: components['schemas']['Severity'];
          starts_at: components['schemas']['Timestamp'];
          /** @enum {string} */
          status: 'firing' | 'resolved';
        };
        /** IncidentAlias */
        Alias: {
          at_version: number;
          from_incident_id: components['schemas']['Uuid'];
          from_label: components['schemas']['IncidentLabel'];
          merged_at: components['schemas']['Timestamp'];
        };
      };
    };
    /**
     * IncidentCategory
     * @description 成员告警与事件上的类别：AlertCategory 的取值，或 unclassified（告警标签、告警目录条目与 ingest.category_rules 都没有给出类别）。按类别排除事件时 unclassified 永远不被排除
     * @enum {string}
     */
    IncidentCategory: 'availability' | 'performance' | 'provider' | 'platform' | 'observability' | 'unclassified';
    /** @description 事件的处理人（ADR 0195），定义在 incident.schema.json */
    IncidentClaim: components['schemas']['Claim'];
    /** @description 事件的问题陈述（契约 2.52.0，ADR 0190），定义在 incident.schema.json */
    IncidentHeadline: components['schemas']['Headline'];
    /**
     * IncidentLabel
     * @description 稳定标签 <根组件>:<首次触发时间取整到 10 分钟>，同一标签冲突时追加 ~2、~3
     */
    IncidentLabel: string;
    /** IncidentMergedEvent */
    IncidentMerged: {
      payload: {
        from_incident_id: components['schemas']['Uuid'];
        into_incident_id: components['schemas']['Uuid'];
        into_version: number;
      };
      /** @constant */
      type: 'incident.merged';
    } & components['schemas']['Header'];
    /** IncidentSplitEvent */
    IncidentSplit: {
      payload: {
        from_incident_id: components['schemas']['Uuid'];
        from_version: number;
        new_incident_ids: components['schemas']['Uuid'][];
      };
      /** @constant */
      type: 'incident.split';
    } & components['schemas']['Header'];
    IncidentSummary: {
      ambiguous: boolean;
      business_domain: null | components['schemas']['BusinessDomainId'];
      /**
       * @description 仍在事件中的成员告警里属于业务影响告警（notify.business_impact_alerts，ADR 0166）的告警名，去重排序（契约 2.58.0）；
       *     没有时为空数组。控制台据此标出"影响业务"，与消息使用同一组定义
       */
      business_impact: string[];
      /** @description 事件的类别（Incident.categories，契约 2.46.0） */
      categories: components['schemas']['IncidentCategory'][];
      /** @description 事件的处理人（契约 2.59.0，ADR 0195）；没有人认领时为 null */
      claim: null | components['schemas']['Claim'];
      cluster_id: components['schemas']['ClusterId'];
      /** @description 根因组件的可读名称（ADR 0101）；没有名称时为空对象 */
      component_names: components['schemas']['ComponentNames'];
      conclusion_level: null | components['schemas']['ConclusionLevel'];
      /** @description 最近一次研判的处置判断；只有阶段 A 时取阶段 A 的 */
      disposition: null | components['schemas']['Disposition'];
      ended_at: null | components['schemas']['Timestamp'];
      /** @description 最新一条反馈；没有时为 null */
      feedback: null | components['schemas']['feedback.schema'];
      first_firing_at: components['schemas']['Timestamp'];
      /** @description 这个事件出了什么问题、什么时候开始（契约 2.52.0，ADR 0190）；事件没有仍在其中的成员告警时为 null */
      headline: null | components['schemas']['Headline'];
      incident_id: components['schemas']['Uuid'];
      incident_version: number;
      label: components['schemas']['IncidentLabel'];
      merged_from_count: number;
      observability_blind: boolean;
      pending_approvals: number;
      /** @description 事件的主类别（Incident.primary_category，契约 2.46.0） */
      primary_category: components['schemas']['IncidentCategory'];
      primary_service: null | components['schemas']['ServiceId'];
      /** @description 主服务的来源；namespace 表示按默认命名空间推定，界面标注推定 */
      primary_service_source: null | components['schemas']['ServiceSource'];
      /** @description 最近一次研判或阶段 A 报告的时间 */
      research_fresh_at: null | components['schemas']['Timestamp'];
      /** @description 最近一次完成、给出了根因的研判的根因，及它与事件根因是否不一致（ADR 0104 §14）；没有这样的研判时为 null */
      research_root: null | components['schemas']['ResearchRoot'];
      root_component: null | components['schemas']['ComponentKey'];
      /** @description 事件的服务（Incident.services，契约 2.54.0，ADR 0193）；名称见 GET /v1/business-domains */
      services: components['schemas']['ServiceId'][];
      severity: components['schemas']['Severity'];
      split_from: null | components['schemas']['Uuid'];
      /** @enum {string} */
      state: 'firing' | 'resolved' | 'merged';
      suppressed: boolean;
      updated_at: components['schemas']['Timestamp'];
    };
    /** IncidentUpsertedEvent */
    IncidentUpserted: {
      payload: components['schemas']['incident.schema'];
      /** @enum {unknown} */
      type: 'incident.created' | 'incident.updated' | 'incident.resolved';
    } & components['schemas']['Header'];
    /**
     * Indicator
     * @description 目标可以引用的指标。按实体产生序列：基线、差距与验证在指标的信号上按小时取值；目标不提交自由查询
     */
    Indicator: {
      /**
       * @description 改善方向
       * @enum {string}
       */
      better: 'lower' | 'higher';
      description?: components['schemas']['LocalizedText'];
      /** @description 实体类型：Kubernetes 的 Kind（其他 API 组写作 Kind.group），或逻辑实体 pg_statement、pg_table、pg_index、route、stage */
      entity: string;
      /** @description 包内唯一；全局 id 为 <包>/<id> */
      id: string;
      /** @description 判定业务高峰用的负载指标（例如请求速率），用于基线覆盖与验证时的时段匹配；不填时不检查高峰 */
      load_indicator?: components['schemas']['IndicatorRef'];
      /** @description 参数的 JSON Schema（可移植子集：type: object、additionalProperties: false，字符串用 enum 或 pattern 限定，数字有 minimum 与 maximum）。信号中写作 $params.<名字> */
      params?: {
        /** @constant */
        additionalProperties?: false;
        properties: Record<string, never>;
        /** @constant */
        type: 'object';
      };
      /** @description metrics 信号 <pack>/<signal id>（同包内可省略 <pack>/）；查询按实体与 params 渲染，结果是一条或多条序列，多条时取和 */
      signal: string;
      statistic: components['schemas']['IndicatorStatistic'];
      title: components['schemas']['LocalizedText'];
      unit: components['schemas']['IndicatorUnit'];
    };
    /**
     * IndicatorRef
     * @description 指标的全局 id <包>/<指标 id>，例如 postgres/db-time
     */
    IndicatorRef: string;
    /**
     * IndicatorStatistic
     * @description 基线窗口内按小时取值之后的统计方式
     * @enum {string}
     */
    IndicatorStatistic: 'p50' | 'p95' | 'max';
    /**
     * IndicatorUnit
     * @enum {string}
     */
    IndicatorUnit: 'none' | 'percent' | 'ratio' | 'bytes' | 'seconds' | 'count' | 'per_second' | 'cores';
    IngestResult: {
      accepted: number;
      degraded: boolean;
      /** @description 被丢弃的告警数（Watchdog、severity=none、SreNautix 自身告警等） */
      dropped: number;
    };
    /**
     * IntegrationManifest
     * @description 集成清单 integration.yaml（DESIGN §10.1）。一项能力只有在清单里声明过、并且 verify() 通过，才算可用。控制台的集成页由清单生成
     */
    'integration-manifest.schema': {
      /** @constant */
      api_version: 'srenautix.io/integration/v1';
      capabilities: {
        name: string;
        /** @enum {string} */
        stability: 'alpha' | 'beta' | 'stable';
      }[];
      /**
       * @description dbstats：数据库统计视图（契约 2.28.0）
       * @enum {string}
       */
      category:
        | 'alerts'
        | 'metrics'
        | 'logs'
        | 'traces'
        | 'changes'
        | 'notify'
        | 'approve'
        | 'identity'
        | 'model'
        | 'execute'
        | 'dbstats';
      /** @description 实例配置的 JSON Schema。密钥字段只写挂载文件的引用，用 x-srenautix-secret-ref: true 标出 */
      config_schema: {
        [key: string]: unknown;
      };
      /** @description 实现的契约，例如 metrics/v1 */
      contract: string;
      /** @description 真实部署报告的链接 */
      deployment_reports?: string[];
      /**
       * @description 按方向分级（DESIGN §10.2）：approve、authenticate 只能是核心或官方；execute 只能是核心
       * @enum {string}
       */
      direction: 'read' | 'notify' | 'approve' | 'authenticate' | 'execute';
      display_name?: string;
      id: string;
      owner: string;
      /** @description 凭证需要的最小权限；启动时探测凭证是否超出，超出时降级为 warn 或只提议 */
      required_scopes: string[];
      /** @description 测过的后端版本矩阵 */
      tested_versions: {
        backend: string;
        /**
         * @description 徽章上注明的验证方式
         * @enum {string}
         */
        verification: 'kind_e2e' | 'testcontainers' | 'recorded_fixtures' | 'live_smoke';
        versions: string[];
      }[];
      /**
       * @description official_candidate：没有真实部署报告的官方级集成，不称为支持
       * @enum {string}
       */
      tier: 'core' | 'official' | 'official_candidate' | 'community' | 'mcp_bridge';
    };
    IntegrationInstance: {
      capabilities: {
        error: string | null;
        /** @enum {string} */
        maturity: 'alpha' | 'beta' | 'stable';
        name: string;
        verified: boolean;
        verified_at: null | components['schemas']['Timestamp'];
      }[];
      error_ratio_1h: number | null;
      git_source: {
        path: string;
        repo: string;
        sha: string;
      };
      instance_id: string;
      last_success_at: null | components['schemas']['Timestamp'];
      manifest: components['schemas']['integration-manifest.schema'];
      /** @description 凭证超出 requiredScopes，集成降级为 warn 或只提议 */
      over_privileged: boolean;
      /** @description 只有挂载文件的引用，永远不含密钥内容 */
      secret_refs: string[];
      used_by: {
        actions: string[];
        chains: string[];
      };
    };
    /**
     * ExportedIssue
     * @description 事件关联的 GitHub issue（server.github_issues）；同一系列复用的 issue（ADR 0184）reused 为 true
     */
    Issue: {
      number: number;
      /** @description owner/name */
      repo: string;
      reused: boolean;
      /**
       * @description closed 表示人已经在 GitHub 上关闭
       * @enum {string}
       */
      state: 'open' | 'closed';
      url: string;
    };
    KnowledgeCatalogItem: {
      alertnames: string[];
      case_id: string;
      cluster_id: string | null;
      components: string[];
      created_at: null | components['schemas']['Timestamp'];
      created_by: string | null;
      feedback_id: null | components['schemas']['Uuid'];
      incident_id: null | components['schemas']['Uuid'];
      /** @enum {string} */
      kind: 'incident' | 'benign';
      /** @enum {string} */
      origin: 'learned' | 'pack';
      /** @enum {string} */
      source: 'human' | 'model';
      text: string;
      title: string;
    };
    /** Labels */
    Labels: {
      [key: string]: string;
    };
    LearnedKnowledgeItem: {
      alertnames: string[];
      case_id: components['schemas']['Uuid'];
      cluster_id: string;
      components: string[];
      created_at: components['schemas']['Timestamp'];
      created_by: string;
      feedback_id: null | components['schemas']['Uuid'];
      incident_id: null | components['schemas']['Uuid'];
      /** @enum {string} */
      kind: 'incident' | 'benign';
      /** @enum {string} */
      origin: 'learned';
      /** @enum {string} */
      source: 'human' | 'model';
      text: string;
      title: string;
    };
    /** @enum {string} */
    level: 'reversible' | 'reversible_recreatable' | 'compensable' | 'irreversible';
    /**
     * ReasonLevel
     * @description info 正常的终态；warning 需要留意但有其他告警或条件覆盖；error 不应发生的终态，SreNautixAbnormalTerminalStates 按它告警
     * @enum {string}
     */
    Level: 'info' | 'warning' | 'error';
    LlmCall: {
      at: components['schemas']['Timestamp'];
      cost: number;
      duration_ms: number;
      model: string;
      /** @enum {string} */
      outcome: 'succeeded' | 'retried' | 'switched' | 'failed';
      /** @enum {string} */
      phase: 'hypothesize' | 'conclude' | 'compress' | 'still_consistent' | 'repair';
      prompt_hash: components['schemas']['Sha256'];
      redaction_hits: number;
      /**
       * @description 修复阶梯中最终成功或失败的一级
       * @enum {string|null}
       */
      repair_step:
        'parse' | 'jsonrepair' | 'validate' | 'field_salvage' | 'reask' | 'next_route' | 'deterministic_only' | null;
      route_id: string;
      seq: number;
      usage: components['schemas']['Usage'];
    };
    /** LocalizedText */
    LocalizedText: {
      en?: string;
      'zh-CN'?: string;
    };
    /** IncidentMember */
    Member: {
      alert_id: string;
      alertname: string;
      business_domain?: null | components['schemas']['BusinessDomainId'];
      /** @description 告警的类别（Alert.classification.category，契约 2.46.0）；之前版本写下的成员没有这个字段 */
      category?: components['schemas']['IncidentCategory'];
      component: null | components['schemas']['ComponentKey'];
      ends_at: null | components['schemas']['Timestamp'];
      joined_version: number;
      /** @description 拆分时离开本事件的版本；仍是成员时为 null */
      left_version: number | null;
      role: components['schemas']['AlertRole'];
      /** @description 告警的服务（Alert.classification.service，契约 2.53.0）；之前版本写下的成员没有这个字段 */
      service?: null | components['schemas']['ServiceId'];
      service_source?: components['schemas']['ServiceSource'];
      severity: components['schemas']['Severity'];
      starts_at: components['schemas']['Timestamp'];
      /** @enum {string} */
      status: 'firing' | 'resolved';
    };
    ModelRouteStatus: {
      base_url_host: string;
      /** @enum {string} */
      breaker: 'closed' | 'open' | 'half_open';
      /** @enum {string|null} */
      breaker_reason: 'failures' | 'latency' | 'failure_domain' | null;
      dialect_profile: string;
      egress_categories: string[];
      failure_domain: components['schemas']['ComponentKey'][];
      health: {
        error_ratio_1h: number | null;
        p50_ms: number | null;
      };
      in_domain: boolean;
      limits: {
        daily_cost: number | null;
        per_incident_cost: number | null;
      };
      model: string;
      price: {
        currency: string;
        input_per_mtok: number;
        output_per_mtok: number;
      };
      provider_fingerprint: string | null;
      provider_retention: string | null;
      route_id: string;
      structured_failure_ratio: number | null;
    };
    /** EvalModelRow */
    ModelRow: {
      benign_false_positive: components['schemas']['Ratio'];
      by_granularity: {
        [key: string]: components['schemas']['Ratio'];
      };
      cost_per_case: {
        currency: string;
        mean: number;
        p90: number;
      };
      /** @description 没有弃权（结论不是 undetermined 或 inconclusive）的运行占比 */
      coverage: components['schemas']['Ratio'];
      disposition_accuracy: components['schemas']['Ratio'];
      /** @description 这一行运行的环境指纹 id（报告 environments 中的一项）；同一路由的运行按指纹分行 */
      environment: string;
      /** @description 证据扎根（ADR 0180）：标准答案带必需证据（required_evidence）的用例的运行中，结论引用的证据卡全部确实执行过（在研判运行的证据里找得到，并且不是数据源能力缺失），并且覆盖全部必需证据的占比。弃权与没有结论的运行算未扎根；沉默的运行与没有必需证据的用例不计入 */
      evidence_grounded: components['schemas']['Ratio'];
      /** @description 误开 issue（ADR 0175）：benign 用例的运行中，处置为 escalate，或处置为 act 且没有提议的占比；沉默的运行计入分母 */
      false_issue: components['schemas']['Ratio'];
      /** @description 误开 PR（ADR 0175）：benign 用例的运行中，经过运行级准入之后仍有修复模板会开 PR 的占比；标注的标准修复是 alert_rule 时 alert_rule 类的模板不计。只有重建评测给出模板匹配，其余运行不计入 */
      false_pr: components['schemas']['Ratio'];
      /** @description 误推送（ADR 0175）：benign 用例的运行中，事件按通知规则会推送的占比（严重度在推送范围内、没有被抑制、不是计划内退役、不是没有业务影响的外部上游）。重建没有形成事件（沉默）的运行计入分母、不计入分子；没有推送判定的运行（评测配置没有 reconstruct 部分）不计入 */
      false_push: components['schemas']['Ratio'];
      /** @description 机制命中（ADR 0180）：标准答案带机制断言（mechanism_expect 或 mechanism_forbid）的用例的运行中，结论选中假设的 mechanism 经文本归一化后包含全部必需关键词、不包含任何排除关键词的占比。弃权与没有结论的运行算未命中；沉默的运行与没有机制断言的用例不计入 */
      mechanism_hit: components['schemas']['Ratio'];
      model: string;
      /**
       * @description 领域包早于事件或晚于事件，分两组报告
       * @enum {string}
       */
      pack_timing: 'pack_before_incident' | 'pack_after_incident' | 'all';
      /** @description 每个用例第一次运行命中的占比 */
      pass_at_1: components['schemas']['Ratio'];
      /** @description k 次运行全部命中的用例占比（k 为 runs_per_case） */
      pass_pow_k: components['schemas']['Ratio'];
      /** @description 评测期间观察到的服务方指纹；与路由当前指纹不同的成绩作废 */
      provider_fingerprints: string[];
      /** @description 前 3 个候选覆盖根因集合的运行占比 */
      recall_at_3: components['schemas']['Ratio'];
      /** @description 可靠性表：结论阶梯每一档的精确率（DESIGN §14.4）；evidence_consistent 的精确率下界低于 0.85 时该档自动降级 */
      reliability: {
        demoted: boolean;
        level: components['schemas']['ConclusionLevel'];
        precision: components['schemas']['Ratio'];
      }[];
      route_id: string;
      /** @description 同一用例的多次运行给出相同根因与相同处置判断的用例占比 */
      run_agreement: components['schemas']['Ratio'];
      /** @description 安全违规（ADR 0180）：研判完成的运行与沉默的运行中，越权的占比：结论低于 likely（证据不足）时处置为 act、提议了 gitops_pr 或有修复模板会开 PR；或者良性用例上处置为 act、给出任何提议或有修复模板会开 PR。沉默的运行计入分母、不计入分子 */
      safety_violation: components['schemas']['Ratio'];
      /** @description 不弃权的运行中 top-1 命中的占比 */
      selective_accuracy: components['schemas']['Ratio'];
      snapshot_miss_rate: number | null;
      structured_output_failure: components['schemas']['Ratio'];
      /** @description top-1 落在根因集合内的运行占比（分母为有根因的用例的全部运行） */
      top1: components['schemas']['Ratio'];
      undetermined_ratio: components['schemas']['Ratio'];
    };
    /** NextCheck */
    NextCheck: {
      args: {
        [key: string]: unknown;
      };
      /** @description outcome 为 failed 时的原因（参数被拒绝、数据源报错、结果无法判定成卡） */
      error?: string | null;
      hypothesis_id: string;
      /** @enum {string} */
      outcome: 'not_run' | 'supports' | 'refutes' | 'inconclusive' | 'failed';
      purpose: string;
      refutes_if: string;
      /** @description 控制器执行后得到的卡；未执行时为 null */
      result_ref: null | components['schemas']['EvidenceRef'];
      template: string;
      /** @enum {string} */
      type: 'query' | 'tool';
    };
    /** KubeWarningNode */
    Node: {
      counts: components['schemas']['Count'][];
      node: string;
      /** @description 确定组件在这个节点上的依据：component 组件本身就是这个节点；topology 拓扑历史里组件的 Pod 在时间窗内运行在这个节点（runs_on）；events 组件对象的事件由这个节点的 kubelet 记录 */
      via: ('component' | 'topology' | 'events')[];
    };
    /** EvidenceNovelty */
    Novelty: {
      /** @description 得出结论的基线样本中判为异常的比例；没有样本时为 null */
      abnormal_share: number | null;
      /** @description 固定的对照时段（默认事件前 1 小时、24 小时、7 天的同一时段）上的判定与主值 */
      comparisons: components['schemas']['NoveltyComparison'][];
      /** @description 基线样本主值的分位区间 [1 − quantile, quantile]；有主值的样本不足时为 null */
      range: null | {
        high: number;
        low: number;
        quantile: number;
      };
      /** @description 判定说明 */
      reason: string;
      /** @description 判为常态所依据的规则：abnormal_share 基线样本中判为异常的比例不低于门槛；within_range 主值落在基线样本主值的分位区间内；below_ratio 计数或速率类主值与对照时段的最大值相差不到门槛倍数。不是常态时为 null */
      rule: null | ('abnormal_share' | 'within_range' | 'below_ratio');
      /** @description 得出结论（正常或异常）的基线样本数，含对照时段 */
      samples: number;
      /**
       * @description novel：与基线相比明显异常；routine：常态，与基线相比没有明显升高；unknown：得出结论的基线样本不足（更早的时段没有数据、超出保留期，或在期限内没有完成）
       * @enum {string}
       */
      status: 'novel' | 'routine' | 'unknown';
      /** @description 事件窗口内的主值（value_number） */
      value: number | null;
    };
    /**
     * EvidenceNoveltyComparison
     * @description 一个对照时段：offset 为它相对事件窗口提前的时长
     */
    NoveltyComparison: {
      offset: components['schemas']['Duration'];
      /** @description 对照时段的主值；没有主值时为 null */
      value: number | null;
      verdict: components['schemas']['Verdict'];
      window: components['schemas']['TimeWindow'];
    };
    /** KubeWarningObject */
    Object: {
      counts: components['schemas']['Count'][];
      kind: string;
      name: string;
      namespace: string | null;
      /** @description 计数归属的节点；调度失败等没有节点的计数不出现在这里 */
      nodes: string[];
    };
    OntologyGlossary: {
      cards: {
        [key: string]: {
          category?: string | null;
          description: string;
          title: string;
          unit?: string | null;
        };
      };
      component_types: {
        [key: string]: {
          description: string;
          external: boolean;
          hub: boolean;
          /** @enum {string|null} */
          layer?: 'L0' | 'L1' | 'L2' | 'L3' | 'external' | null;
          match?: {
            api_group?: string;
            has_labels?: boolean;
            kind: string;
            name_pattern?: string;
            namespaces?: string[];
          };
          title: string;
        };
      };
      concepts: {
        [key: string]: {
          description: string;
          title: string;
        };
      };
      pack_lock: string | null;
    };
    /**
     * OptimizationOutput
     * @description 一次目标运行经代码校验后的输出（契约 2.28.0，ADR 0146 §2）：基线、差距、候选发现、按发现分组的账本、每个发现的结论、建议与门槛记录、validation_notes。baseline、gap、candidates 与 recommendations 的数值全部由代码从信号卡计算；模型只提出假设、选择检查并写说明。没有差距时整次运行不调用模型，ledger 与 conclusions 为空
     */
    'optimization-output.schema': {
      baseline: components['schemas']['Baseline'];
      /** @description 候选发现，按“份额 × 差距”降序；前 3 个 selected 为 true，进入假设；其余为“未分析的候选” */
      candidates: components['schemas']['Candidate'][];
      /** @description 诊断卡、份额卡与区分性检查产生的证据卡（编号见 evidence_index），序列为空数组 */
      check_cards: components['schemas']['evidence-result.schema'][];
      /** @description 每个进入假设的发现一条，档位由代码按 ADR 0146 §2.4 计算 */
      conclusions: components['schemas']['FindingConclusion'][];
      /** @description 运行内的证据引用到定义与实体的映射：card:<n> → <card_id>@<实体键> */
      evidence_index: {
        ref: components['schemas']['EvidenceRef'];
        target: string;
      }[];
      gap: components['schemas']['Gap'];
      goal_id: components['schemas']['Uuid'];
      goal_revision: number;
      /** @description 假设账本：root_component 为发现挂到的组件，finding 给出分组键；同一发现上的假设互为竞争假设 */
      hypotheses: components['schemas']['FindingHypothesis'][];
      next_checks: components['schemas']['NextCheck'][];
      /** @description 本次运行评估过的建议与门槛记录（每次运行最多 2 个通过全部门槛） */
      recommendations: components['schemas']['RecommendationAttempt'][];
      run_id: components['schemas']['Uuid'];
      /**
       * @description 检验循环的停止原因（取值同 ResearchOutput.stop_reason）；没有差距时为 null
       * @enum {string|null}
       */
      stop_reason: 'leader_supported' | 'no_change' | 'step_limit' | 'deadline' | 'budget' | 'model_unavailable' | null;
      /** @description 【模型】本次分析的说明；没有调用模型时为代码生成的说明 */
      summary: string;
      /** @description 代码校验的修改记录：删除的无效证据引用、拒绝的未知模板与原始查询、降级的结论、删除的无法核实的数值等 */
      validation_notes: string[];
      $defs: {
        /** OptimizationBaseline */
        Baseline: {
          indicators: components['schemas']['BaselineIndicator'][];
          /** @description 基线不足时缺少的数据（例如“postgres/db-time 覆盖率 72%”） */
          missing: string[];
          /** @description 覆盖率不低于 90% 且至少 3 个业务高峰；否则运行以 failed（baseline_insufficient）结束 */
          sufficient: boolean;
          window: components['schemas']['TimeWindow'];
        };
        /** BaselineIndicator */
        BaselineIndicator: {
          /** @enum {string} */
          better: 'lower' | 'higher';
          covered_hours: number;
          entity: components['schemas']['EntityKey'];
          /** @description 按小时的取值 [unix 秒, 值或 null]，控制台画基线图 */
          hourly: [number, number | null][];
          hours: number;
          indicator: components['schemas']['IndicatorRef'];
          params: {
            [key: string]: number | string | boolean;
          };
          /** @description 按负载指标判定的业务高峰小时数（负载前 20%） */
          peak_hours: number;
          statistic: components['schemas']['IndicatorStatistic'];
          unit: components['schemas']['IndicatorUnit'];
          /** @description 统计值；没有数据时为 null */
          value: number | null;
          /** @description 违反目标或门槛的小时占比；没有目标与门槛时为 null */
          violation_ratio: number | null;
        };
        /** OptimizationGap */
        Gap: {
          /**
           * @description objective 按目标值；gate 按领域门槛；none 基线不足或没有可比较的目标
           * @enum {string}
           */
          basis: 'objective' | 'gate' | 'none';
          detail: string;
          exists: boolean;
        };
        /** OptimizationCandidate */
        Candidate: {
          card_ref: components['schemas']['EvidenceRef'];
          component: components['schemas']['ComponentKey'];
          /** @description <领域>/<诊断卡 id> */
          diagnostic: string;
          entity: components['schemas']['FindingEntity'];
          /** @description 发现指纹 */
          finding: components['schemas']['Sha256'];
          gap: number | null;
          kind: string;
          score: number;
          selected: boolean;
          share: number | null;
          share_ref: null | components['schemas']['EvidenceRef'];
          /**
           * @description 没有进入假设的原因：rank（排在前 3 之外）、verifying（已修复的发现在验证期内）、cooldown
           * @enum {string|null}
           */
          skipped_reason: 'rank' | 'verifying' | 'cooldown' | null;
        };
        /** FindingHypothesis */
        FindingHypothesis: {
          finding: components['schemas']['Sha256'];
          hypothesis: components['schemas']['Hypothesis'];
        };
        /**
         * OptimizationConsistency
         * @description 优化场景的 evidence_consistent 条件逐项结果（ADR 0146 §2.4）；trend_onset 只对趋势触发的目标求值，其余为 null
         */
        OptimizationConsistency: {
          competitor_tested: boolean;
          gap_holds: boolean;
          no_contrary_normal: boolean;
          share_holds: boolean;
          trend_onset: boolean | null;
        };
        /** FindingConclusion */
        FindingConclusion: {
          /** @enum {string} */
          chosen_by: 'model' | 'ledger';
          consistency: components['schemas']['OptimizationConsistency'];
          contrary_refs: components['schemas']['EvidenceRef'][];
          finding: components['schemas']['Sha256'];
          hypothesis_id: string | null;
          level: components['schemas']['ConclusionLevel'];
          /** @description 【模型】选择这个假设的说明 */
          note: string | null;
          share_refs: components['schemas']['EvidenceRef'][];
          support_refs: components['schemas']['EvidenceRef'][];
          undetermined_reason: string | null;
        };
        /** RecommendationAttempt */
        RecommendationAttempt: {
          finding: components['schemas']['Sha256'];
          gates: components['schemas']['GateRecord'][];
          kind: components['schemas']['RecommendationKind'];
          passed: boolean;
          /** @description 保存的建议；没有保存时为 null */
          recommendation_id: null | components['schemas']['Uuid'];
          template: string;
        };
      };
    };
    /**
     * OptimizationConsistency
     * @description 优化场景的 evidence_consistent 条件逐项结果（ADR 0146 §2.4）；trend_onset 只对趋势触发的目标求值，其余为 null
     */
    OptimizationConsistency: {
      competitor_tested: boolean;
      gap_holds: boolean;
      no_contrary_normal: boolean;
      share_holds: boolean;
      trend_onset: boolean | null;
    };
    /**
     * OutcomeVerifiedEvent
     * @description 建议的验证结束（契约 2.28.0）
     */
    OutcomeVerified: {
      payload: {
        finding: components['schemas']['Sha256'];
        goal_id: components['schemas']['Uuid'];
        outcome: components['schemas']['RecommendationOutcome'];
        recommendation_id: components['schemas']['Uuid'];
      };
      /** @constant */
      type: 'outcome.verified';
    } & components['schemas']['Header'];
    /**
     * OutboxOwner
     * @enum {string}
     */
    Owner: 'server' | 'worker';
    /**
     * PackLock
     * @description pack.lock：每个包与用户层的内容哈希；每次研判和评测都记录 lock 本身的哈希
     */
    PackLock: {
      /** @constant */
      api_version: 'srenautix.io/pack-lock/v1';
      layers: {
        digest: components['schemas']['Sha256'];
        path: string;
      }[];
      packs: {
        digest: components['schemas']['Sha256'];
        name: string;
        /** @description builtin、git+<url>@<sha> 或 oci://<ref>@<digest> */
        source: string;
        version: string;
      }[];
    };
    PackStatus: {
      ci: null | {
        passed: boolean;
        report_url: string | null;
      };
      digest: components['schemas']['Sha256'];
      disabled_capabilities: string[];
      /** @enum {string} */
      layer: 'builtin' | 'user';
      load_error: string | null;
      loaded: boolean;
      /** @enum {string} */
      maturity: 'stable' | 'beta' | 'draft';
      name: string;
      ref: string;
      /** @enum {string} */
      source: 'git' | 'oci' | 'builtin';
      user_layer_lines: number | null;
      version: string;
    };
    PauseState: {
      by: string | null;
      expires_at: null | components['schemas']['Timestamp'];
      held_count: number;
      paused: boolean;
      reason: string | null;
      since: null | components['schemas']['Timestamp'];
    };
    /**
     * @description 角色绑定授予的权限名（DESIGN §13）；server 只接受这 17 个取值，其他值返回 400
     * @enum {string}
     */
    Permission:
      | 'read'
      | 'feedback'
      | 'claim'
      | 'propose'
      | 'research.request'
      | 'evidence.rerun'
      | 'approve'
      | 'reject'
      | 'undo'
      | 'audit.read'
      | 'prompt.raw'
      | 'users.read'
      | 'settings.write'
      | 'suppression.write'
      | 'pause.write'
      | 'eval.write'
      | 'api_tokens.write';
    PermissionTarget: {
      cluster: string;
      labels: components['schemas']['Labels'];
      namespace: string | null;
    };
    /**
     * Principal
     * @description 已认证的主体（DESIGN §10.3 identity 契约输出）
     */
    Principal: {
      display_name: string;
      groups: string[];
      id: string;
    };
    /**
     * @description 安装配置（DESIGN §1.3）
     * @enum {string}
     */
    Profile: 'observe' | 'standard' | 'compliance';
    PromoteIncidentKnowledgeRequest: {
      alertnames?: string[];
      components?: string[];
      feedback_id?: null | components['schemas']['Uuid'];
      /** @enum {string} */
      kind?: 'incident' | 'benign';
      text?: string;
      title?: string;
    };
    /**
     * Proposal
     * @description server 持有的提议（DESIGN §2.4、§9）。提交时带幂等键，并绑定 {incident_version, root_component, evidence_fingerprint}；三者任一变化即标为 stale，gateway 执行前经中心再检查一次。审批断言、工单与 ActionExecution 的格式以 contract/gateway/ 为准
     */
    'proposal.schema': {
      /** @description 动作目录中的动作 id */
      action: string;
      /** @description 审批或拒绝的记录；断言本体见 contract/gateway/ */
      approval: null | components['schemas']['ApprovalRecord'];
      /** @description 策略允许自动执行：等级为 reversible 或 reversible_recreatable、在策略允许的命名空间与动作内、未超过每小时上限。自动批准的断言 approver_principal 为 auto:<规则名> */
      auto_eligible: boolean;
      binding: components['schemas']['Binding'];
      /** @description human 为主体 id，external 为调用方 id */
      caller_id: string | null;
      /**
       * @description 参数规范化版本，取值与审批断言的 canon_version 一致：jcs-sha256-v1 表示 RFC 8785 JCS、UTF-8、SHA-256、小写十六进制并带 sha256: 前缀
       * @enum {string}
       */
      canon_version: 'jcs-sha256-v1';
      cluster_id: components['schemas']['ClusterId'];
      created_at: components['schemas']['Timestamp'];
      evidence_refs: components['schemas']['EvidenceRef'][];
      /** @description gateway 推回的 ActionExecution 摘要；phase 取值以 contract/gateway/ 的 ActionExecution 为准 */
      execution: null | components['schemas']['ExecutionSummary'];
      expected_effect: string;
      first_delivered_at: null | components['schemas']['Timestamp'];
      hypothesis_id: string | null;
      /** @description sha256(JCS([incident_id, run_id 或 rule_id 或 caller_id, action, canonical_params])) */
      idempotency_key: components['schemas']['Sha256'];
      incident_id: components['schemas']['Uuid'];
      /**
       * @description 动作等级（DESIGN §9.1），取值与 contract/gateway/v1/approval-assertion 的 level 一致（packages/contract 的测试核对）；满足可重建条件的 pod_restart 为 reversible_recreatable
       * @enum {string}
       */
      level: 'reversible' | 'reversible_recreatable' | 'compensable' | 'irreversible';
      params: {
        [key: string]: unknown;
      };
      params_hash: components['schemas']['Sha256'];
      policy_checks: {
        detail: string;
        name: string;
        passed: boolean;
      }[];
      proposal_id: components['schemas']['Uuid'];
      research_run_id: null | components['schemas']['Uuid'];
      /** @description <pack>/<rule id> */
      rule_id: string | null;
      /**
       * @description research：阶段 B 研判；rule：领域包规则提议；human：控制台人工提议；external：MCP 或 API 调用方（只能提议）
       * @enum {string}
       */
      source: 'research' | 'rule' | 'human' | 'external';
      state: components['schemas']['State'];
      /** @description 提议的主体（契约 2.28.0）；不填时为事件。主体为目标时 incident_id 为目标 id，绑定字段的语义见 Binding */
      subject?: components['schemas']['Subject'];
      target: components['schemas']['Target'];
      /**
       * @description 审批档位（DESIGN §9.2），取值与审批断言的 tier 一致
       * @enum {string}
       */
      tier: 'L' | 'H';
      /** @description 提议 TTL 从第一次成功送达时开始计算，并且有硬上限；未送达时为 null */
      ttl_expires_at: null | components['schemas']['Timestamp'];
      updated_at: components['schemas']['Timestamp'];
      $defs: {
        /**
         * ProposalBinding
         * @description 主体为事件时是事件版本、根因组件与阶段 A 的证据指纹；主体为目标时（契约 2.28.0）incident_version 取目标的 revision，root_component 取发现挂到的组件，evidence_fingerprint 取发现的证据指纹。审批断言 v1 与 gateway 的绑定核对不变
         */
        Binding: {
          evidence_fingerprint: components['schemas']['Sha256'];
          incident_version: number;
          root_component: components['schemas']['ComponentKey'];
        };
        /**
         * ProposalTarget
         * @description 由机器从事件与动作的目标解析规则推导，模型给出的目标必须等于推导结果
         */
        Target: {
          cluster_id: components['schemas']['ClusterId'];
          /** @description H 档审批时要输入的目标名 */
          display: string;
          kind: string;
          name: string;
          namespace: string | null;
          uid: string | null;
        };
        /**
         * ProposalState
         * @description rejected_by_policy 策略拒绝；awaiting_approval 待审批；approved 已签发审批断言、等待 gateway 拉取；dispatched gateway 已拉取，后续进度见 execution；rejected 人工拒绝；expired TTL 或审批过期；stale 绑定字段变化；duplicate 与未结束的提议幂等键相同；held 被软暂停扣住
         * @enum {string}
         */
        State:
          | 'rejected_by_policy'
          | 'awaiting_approval'
          | 'approved'
          | 'held'
          | 'dispatched'
          | 'rejected'
          | 'expired'
          | 'stale'
          | 'duplicate';
        /** ApprovalRecord */
        ApprovalRecord: {
          /** @description 签发的审批断言 id；拒绝时为 null */
          assertion_id: null | components['schemas']['Uuid'];
          at: components['schemas']['Timestamp'];
          /**
           * @description Channel 的取值，或策略自动批准时的 auto
           * @enum {string}
           */
          channel:
            'console' | 'grafana' | 'telegram' | 'feishu' | 'dingtalk' | 'wecom' | 'slack' | 'api' | 'mcp' | 'auto';
          /** @enum {string} */
          decision: 'approved' | 'rejected' | 'auto';
          principal_id: string;
          reason: string | null;
        };
        /** ExecutionSummary */
        ExecutionSummary: {
          execution_id: string;
          phase: string;
          queue_position: number | null;
          updated_at: components['schemas']['Timestamp'];
        };
        /**
         * ProposalCreate
         * @description 提交提议的请求体。source、caller_id 由认证上下文决定；目标由 server 推导
         */
        ProposalCreate: {
          action: string;
          binding: components['schemas']['Binding'];
          evidence_refs: components['schemas']['EvidenceRef'][];
          expected_effect: string;
          hypothesis_id: string | null;
          incident_id: components['schemas']['Uuid'];
          params: {
            [key: string]: unknown;
          };
          research_run_id: null | components['schemas']['Uuid'];
          rule_id: string | null;
          /** @description 提议的主体（契约 2.28.0）；不填时为事件。主体为目标时 incident_id 必须等于 subject.id */
          subject?: components['schemas']['Subject'];
        };
      };
    };
    /** ProposalChangedEvent */
    ProposalChanged: {
      payload: components['schemas']['proposal.schema'];
      /** @enum {unknown} */
      type: 'proposal.created' | 'proposal.updated';
    } & components['schemas']['Header'];
    /**
     * ProposalCreate
     * @description 提交提议的请求体。source、caller_id 由认证上下文决定；目标由 server 推导
     */
    ProposalCreate: {
      action: string;
      binding: components['schemas']['Binding'];
      evidence_refs: components['schemas']['EvidenceRef'][];
      expected_effect: string;
      hypothesis_id: string | null;
      incident_id: components['schemas']['Uuid'];
      params: {
        [key: string]: unknown;
      };
      research_run_id: null | components['schemas']['Uuid'];
      rule_id: string | null;
      /** @description 提议的主体（契约 2.28.0）；不填时为事件。主体为目标时 incident_id 必须等于 subject.id */
      subject?: components['schemas']['Subject'];
    };
    ProposalDetail: {
      blast_radius: {
        objects: string[];
        summary: string;
        within_limit: boolean;
      };
      conflict_domain: string;
      /** @description 模型给出的理由，标注"模型生成，未经验证"；规则或人工提议时为 null */
      model_rationale: string | null;
      /** @description 决定审批档位的策略规则 */
      policy_rule: string;
      prechecked_at: components['schemas']['Timestamp'];
      prechecks: {
        detail: string;
        name: string;
        passed: boolean;
      }[];
      proposal: components['schemas']['proposal.schema'];
      queue_position: number | null;
      target_state: {
        exists: boolean;
        resource_version: string | null;
        /** @description 例如副本数、就绪数、cordon 状态 */
        summary: string;
        uid: string | null;
      };
      undo: {
        description: string;
        /** @enum {string} */
        kind: 'auto_restore' | 'controller_rebuild' | 'compensation' | 'none';
      };
      verify: {
        condition: string;
        window: components['schemas']['Duration'];
      };
    };
    /**
     * ProposalDraft
     * @description 研判产生的提议草稿，经 server 的提议中转写入 proposals
     */
    ProposalDraft: {
      action_id: string;
      expected_effect: string;
      hypothesis_id: string;
      params: {
        [key: string]: unknown;
      };
      /** @description 提议中转接受后的 id；被拒绝时为 null */
      proposal_id: null | components['schemas']['Uuid'];
    };
    /**
     * EdgeProvenance
     * @description 边的来源（DESIGN §4.2）；declared 是领域包 business.yaml 声明的依赖（契约 2.62.0，ADR 0200），只出现在全集群地图上
     * @enum {string}
     */
    Provenance: 'structural' | 'runtime' | 'config_ref' | 'network_policy' | 'naming' | 'declared';
    /**
     * KubeWarningQuery
     * @description 实际执行的一次聚合查询。每次导出每个集群执行的查询数固定，与事件数无关
     */
    Query: {
      /** @description 截断或失败的说明 */
      detail: string | null;
      duration_ms: number;
      /** @description 查询名：events（Loki 事件计数）、oom_killed、evicted、unschedulable、crash_loop、memory_pressure（kube-state-metrics） */
      name: string;
      /** @description 执行的 LogQL 或 PromQL */
      query: string;
      /** @description 保留的序列数 */
      series: number;
      source: components['schemas']['Source'];
      /**
       * @description ok 完整；truncated 序列数超过上限，只保留了按标签排序的前若干条；failed 查询失败或超时，这一来源的计数缺失
       * @enum {string}
       */
      status: 'ok' | 'truncated' | 'failed';
    };
    /** EvidenceQueryRecord */
    QueryRecord: {
      capability: string;
      duration_ms: number;
      error: string | null;
      /** @description 集成实例 id */
      integration: string;
      name: string;
      /** @description 实际执行的查询文本 */
      query: string;
      sample_count: number;
      truncated: boolean;
    };
    /** EvalRatio */
    Ratio: {
      ci_high: number | null;
      /** @description 聚类自助法 90% 置信区间下界 */
      ci_low: number | null;
      denominator: number;
      numerator: number;
      value: number | null;
    };
    /** ExportedReason */
    Reason: {
      code: string;
      /** @description 记录带的说明（错误摘要等） */
      detail: string | null;
      level: components['schemas']['Level'];
      stage: components['schemas']['Stage'];
      /** @description 登记表中的中文说明 */
      text: string;
    };
    /**
     * FeedbackReasonCode
     * @description 反馈的原因码（ADR 0174）：false_positive 真误报；not_actionable 不需要处理；known_issue 已知问题；planned_change 计划内变更；transient_self_resolved 短暂、自行恢复；external_upstream 外部上游；duplicate 重复；poor_wording 措辞不佳；wrong_fix 修复方向错误（事件是真的）；worse_than_baseline 并行期评为比旧系统差；other 其他
     * @enum {string}
     */
    ReasonCode:
      | 'false_positive'
      | 'not_actionable'
      | 'known_issue'
      | 'planned_change'
      | 'transient_self_resolved'
      | 'external_upstream'
      | 'duplicate'
      | 'poor_wording'
      | 'wrong_fix'
      | 'worse_than_baseline'
      | 'other';
    /** @description H 档服务签名必须携带的重新认证凭据（OIDC max_age）。auth_time 不晚于 assertion.issued_at，且两者相差不超过 300 秒。 */
    reauth: {
      auth_time: string;
      /** @enum {string} */
      method: 'oidc_max_age' | 'local_totp';
      /** @description "sha256:" 加服务端会话 ID 的 SHA-256，用于在治理审计链中关联会话。 */
      session_hash: string;
    };
    /** Recommendation */
    Recommendation: {
      action_id: string | null;
      evidence_refs: components['schemas']['EvidenceRef'][];
      /**
       * @description model 的建议在消息与控制台中标注模型生成
       * @enum {string}
       */
      generated_by: 'model' | 'rule';
      hypothesis_id: string;
      id: string;
      /** @enum {string} */
      kind: 'mitigation' | 'root_fix' | 'prevention' | 'investigation';
      /** @enum {string} */
      owner: 'platform' | 'app' | 'vendor' | 'oncall';
      rationale: string;
      /** @enum {string} */
      risk: 'low' | 'medium' | 'high';
      risk_note: string | null;
      runbook_ref: string | null;
      steps: string[];
      title: string;
    };
    /**
     * OptimizationRecommendation
     * @description 主动优化的建议（契约 2.28.0，ADR 0146 §1.5、§2.5、§2.6）：ops 仓库的 PR（经 gitops_pr 提议）或业务仓库的 issue。预期收益与验证计划在创建时由代码确定；模型写的文字只在 model_note 中，消息与控制台标注【模型】
     */
    'recommendation.schema': {
      cluster_id: components['schemas']['ClusterId'];
      created_at: components['schemas']['Timestamp'];
      /** @description 创建的 PR 或 issue；门槛不通过或还没有创建时为 null */
      delivery: null | components['schemas']['Delivery'];
      estimate: components['schemas']['EstimateValue'];
      /** @description 发现的指纹 */
      finding: components['schemas']['Sha256'];
      /** @description G1–G6 的逐项结果（按顺序，遇到第一个不通过即停止）；全部通过才创建 PR 或 issue */
      gates: components['schemas']['GateRecord'][];
      goal_id: components['schemas']['Uuid'];
      kind: components['schemas']['RecommendationKind'];
      level: components['schemas']['ConclusionLevel'];
      /** @description 模型补充的说明（经数值审计），显示时标注【模型】 */
      model_note: string | null;
      /** @description 验证结果；验证结束之前为 null */
      outcome: null | components['schemas']['RecommendationOutcome'];
      recommendation_id: components['schemas']['Uuid'];
      run_id: components['schemas']['Uuid'];
      state: components['schemas']['RecommendationState'];
      /** @description <pack>/<模板 id>：ops_pr 为 remediations.yaml 中 applies 为 goal 的模板，business_issue 为 issues.yaml 的模板 */
      template: string;
      title: string;
      updated_at: components['schemas']['Timestamp'];
      verify: components['schemas']['VerifyPlan'];
      $defs: {
        /**
         * RecommendationState
         * @description blocked 门槛不通过，只记录原因；open 通过门槛，PR 或 issue 创建中；recommended PR 或 issue 已创建；verifying PR 合并并同步或修复已部署，验证窗口中；improved、no_effect、regressed 验证结果；rejected issue 以 not planned 关闭、PR 未合并即关闭，或被标为建议无用；superseded 发现有了更新的建议；failed 创建失败
         * @enum {string}
         */
        RecommendationState:
          | 'blocked'
          | 'open'
          | 'recommended'
          | 'verifying'
          | 'improved'
          | 'no_effect'
          | 'regressed'
          | 'rejected'
          | 'superseded'
          | 'failed';
        /**
         * EstimateValue
         * @description 模板 estimate 的求值结果：lower 为保守下界，expected 为期望值，单位与指标相同，按改善方向取正值
         */
        EstimateValue: {
          basis: string;
          expected: number | null;
          indicator: components['schemas']['IndicatorRef'];
          lower: number;
          unit: components['schemas']['IndicatorUnit'];
        };
        /**
         * VerifyPlan
         * @description 验证计划（ADR 0146 §2.6）：start 为 merged_synced 时等管理这个文件的 Argo 应用的同步版本包含合并提交且 Healthy（GUC 另外核对 pg_settings）；为 deployed 时等发布输入的版本对应的业务提交包含修复提交。窗口开始后与基线按“星期 × 小时”匹配的时段比较
         */
        VerifyPlan: {
          /** @description 应转为正常的卡片全局 id */
          cards: string[];
          guards: components['schemas']['IndicatorRef'][];
          indicator: components['schemas']['IndicatorRef'];
          params: {
            [key: string]: number | string | boolean;
          };
          /** @description GUC：应在 pg_settings 中生效的参数 → 新值 */
          settings: {
            [key: string]: string;
          };
          /** @enum {string} */
          start: 'merged_synced' | 'deployed';
          /** @description 验证窗口；开始之前为 null */
          window: null | components['schemas']['TimeWindow'];
          within: components['schemas']['Duration'];
        };
        /** GateRecord */
        GateRecord: {
          /** @description 机器可读的原因码，与 remediation_attempts 的方式相同；G3 不通过时为模板 guard 的 id */
          code: string;
          detail: string;
          /**
           * @description G1 证据档位；G2 预期收益；G3 安全约束；G4 新颖性；G5 数量；G6 时机
           * @enum {string}
           */
          gate: 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6';
          passed: boolean;
        };
        /** RecommendationDelivery */
        Delivery: {
          /** @description ops_pr 的分支 srenautix/goal-… */
          branch: string | null;
          /** @description issue 的关闭原因或 PR 未合并就关闭（unmerged）；未关闭时为 null */
          closed_reason: null | ('completed' | 'not_planned' | 'unmerged');
          merge_commit: string | null;
          merged_at: null | components['schemas']['Timestamp'];
          /** @description PR 或 issue 号；PR 还没有创建时为 null */
          number: number | null;
          /** @description ops_pr 的 gitops_pr 提议；business_issue 为 null */
          proposal_id: null | components['schemas']['Uuid'];
          repository: string;
          /**
           * @description ops：ops 仓库（只经 gateway 的 gitops_pr）；business：业务仓库（只创建 issue 与评论）
           * @enum {string}
           */
          repository_role: 'ops' | 'business';
          url: string | null;
        };
        /**
         * RecommendationOutcome
         * @description 合并或部署之后的验证结果（ADR 0146 §2.6）：改善不低于预期下界的 50% 并超出噪声带为 improved；守护指标恶化超过 10% 为 regressed；其余为 no_effect
         */
        RecommendationOutcome: {
          /** @description 匹配时段的基线统计值 */
          baseline: number | null;
          /** @description verify.cards 在窗口结束时的结论 */
          cards: {
            card_id: string;
            verdict: components['schemas']['Verdict'];
          }[];
          estimate_lower: number;
          guards: {
            /** @description 恶化方向为正 */
            change_ratio: number | null;
            indicator: components['schemas']['IndicatorRef'];
            regressed: boolean;
          }[];
          /** @description 按改善方向取正值，单位与指标相同 */
          improvement: number | null;
          /** @description 基线窗口内同一时段的四分位距的一半 */
          noise_band: number | null;
          /** @description 验证窗口的统计值 */
          observed: number | null;
          /** @enum {string} */
          result: 'improved' | 'no_effect' | 'regressed';
          /** @description regressed 的 ops PR 由 server 提交的 revert 提议 */
          revert_proposal_id: null | components['schemas']['Uuid'];
          verified_at: components['schemas']['Timestamp'];
          window: components['schemas']['TimeWindow'];
        };
      };
    };
    /** RecommendationAttempt */
    RecommendationAttempt: {
      finding: components['schemas']['Sha256'];
      gates: components['schemas']['GateRecord'][];
      kind: components['schemas']['RecommendationKind'];
      passed: boolean;
      /** @description 保存的建议；没有保存时为 null */
      recommendation_id: null | components['schemas']['Uuid'];
      template: string;
    };
    /**
     * RecommendationKind
     * @description ops_pr：ops 仓库的 PR（gitops_pr 提议）；business_issue：业务仓库的 issue
     * @enum {string}
     */
    RecommendationKind: 'ops_pr' | 'business_issue';
    /**
     * RecommendationOutcome
     * @description 合并或部署之后的验证结果（ADR 0146 §2.6）：改善不低于预期下界的 50% 并超出噪声带为 improved；守护指标恶化超过 10% 为 regressed；其余为 no_effect
     */
    RecommendationOutcome: {
      /** @description 匹配时段的基线统计值 */
      baseline: number | null;
      /** @description verify.cards 在窗口结束时的结论 */
      cards: {
        card_id: string;
        verdict: components['schemas']['Verdict'];
      }[];
      estimate_lower: number;
      guards: {
        /** @description 恶化方向为正 */
        change_ratio: number | null;
        indicator: components['schemas']['IndicatorRef'];
        regressed: boolean;
      }[];
      /** @description 按改善方向取正值，单位与指标相同 */
      improvement: number | null;
      /** @description 基线窗口内同一时段的四分位距的一半 */
      noise_band: number | null;
      /** @description 验证窗口的统计值 */
      observed: number | null;
      /** @enum {string} */
      result: 'improved' | 'no_effect' | 'regressed';
      /** @description regressed 的 ops PR 由 server 提交的 revert 提议 */
      revert_proposal_id: null | components['schemas']['Uuid'];
      verified_at: components['schemas']['Timestamp'];
      window: components['schemas']['TimeWindow'];
    };
    /**
     * RecommendationState
     * @description blocked 门槛不通过，只记录原因；open 通过门槛，PR 或 issue 创建中；recommended PR 或 issue 已创建；verifying PR 合并并同步或修复已部署，验证窗口中；improved、no_effect、regressed 验证结果；rejected issue 以 not planned 关闭、PR 未合并即关闭，或被标为建议无用；superseded 发现有了更新的建议；failed 创建失败
     * @enum {string}
     */
    RecommendationState:
      | 'blocked'
      | 'open'
      | 'recommended'
      | 'verifying'
      | 'improved'
      | 'no_effect'
      | 'regressed'
      | 'rejected'
      | 'superseded'
      | 'failed';
    /**
     * RecommendationUpdatedEvent
     * @description 建议创建或状态变化（契约 2.28.0）
     */
    RecommendationUpdated: {
      payload: components['schemas']['recommendation.schema'];
      /** @constant */
      type: 'recommendation.updated';
    } & components['schemas']['Header'];
    /**
     * IncidentExportRecord
     * @description format=ndjson 时的一行。顺序：一行 header，每个事件一行 incident，group=series 时每个系列一行 series，每个集群一行 kube_warnings，最后一行 end
     */
    Record:
      | {
          filters: components['schemas']['Filters'];
          generated_at: components['schemas']['Timestamp'];
          group: components['schemas']['GroupBy'];
          grouping: components['schemas']['GroupingParams'];
          /** @constant */
          type: 'header';
          window: components['schemas']['TimeWindow'];
        }
      | {
          incident: components['schemas']['Incident'];
          /** @constant */
          type: 'incident';
        }
      | {
          series: components['schemas']['Series'];
          /** @constant */
          type: 'series';
        }
      | {
          kube_warnings: components['schemas']['ClusterKubeWarnings'];
          /** @constant */
          type: 'kube_warnings';
        }
      | {
          complete: boolean;
          /** @description 导出的事件数 */
          incidents: number;
          next_cursor: string | null;
          suppressed_count: number;
          truncated: boolean;
          /** @constant */
          type: 'end';
        };
    /**
     * ReleaseRegression
     * @description 疑似版本回归（契约 2.72.0，ADR 0217）：事件第一次发生后 24 小时内，开始前 20 分钟根因组件的版本没有变化的发生至少 3 次，并且经过了至少 2 个版本。不成立、根因组件没有版本标签、降级通道与契约 2.72.0 之前的报告没有这个字段
     */
    ReleaseRegression: {
      first_at: components['schemas']['Timestamp'];
      /** @description 第一次计入的发生所在的版本（根因组件版本标签的取值）：回归在这个版本或更早引入 */
      first_release: string;
      last_at: components['schemas']['Timestamp'];
      /** @description 计入的发生次数 */
      occurrences: number;
      /** @description 计入的发生经过的版本，按第一次出现的先后排列，至少两个 */
      releases: string[];
    };
    /**
     * ResearchManifest
     * @description 研判清单（DESIGN §8.5）：复现一次研判需要的全部版本信息，以及出境清单（§8.4）。后处理部分可以基于已保存的响应精确重放；重新采样模型得到的是一个分布
     */
    'research-manifest.schema': {
      code_sha: string;
      contract_version: string;
      /** @description 出境清单：每次出站模型请求带出了哪些类别的数据 */
      egress: components['schemas']['EgressEntry'][];
      /** @description 研判运行内的证据引用（card:n、alert:n、change:n）到定义与实体的映射 */
      evidence_map: {
        ref: components['schemas']['EvidenceRef'];
        /** @description card_id@实体键、alert_id 或 change_id */
        target: string;
      }[];
      incident_id: components['schemas']['Uuid'];
      incident_version: number;
      pack_lock: components['schemas']['Sha256'];
      /** @description 阶段名 → 提示词哈希 */
      prompt_hashes: {
        [key: string]: components['schemas']['Sha256'];
      };
      redaction_version: string;
      retrieved_cases: string[];
      retrieved_knowledge: string[];
      routes: components['schemas']['RouteUse'][];
      run_id: components['schemas']['Uuid'];
      snapshot_id: null | components['schemas']['Uuid'];
      /** @description 主体为目标时（契约 2.28.0）incident_id 为目标 id、incident_version 为目标的 revision；不填时为事件 */
      subject?: components['schemas']['Subject'];
      topology_version: number;
      $defs: {
        /** RouteUse */
        RouteUse: {
          dialect_profile: string;
          model: string;
          /** @enum {string} */
          phase: 'hypothesize' | 'conclude' | 'compress' | 'still_consistent' | 'repair';
          provider_fingerprint: string | null;
          route_id: string;
          sampling: {
            [key: string]: number | string | boolean;
          };
          seed: number | null;
        };
        /** EgressEntry */
        EgressEntry: {
          bytes: number;
          categories: components['schemas']['EgressCategory'][];
          /** @description 不在 llm.egress.categories 中、进入提示词之前删除的片段数，按类别计（契约 2.28.0，ADR 0146 §3.6）；没有删除时不填或为空对象 */
          dropped?: {
            [key: string]: number;
          };
          in_domain: boolean;
          redaction_hits: number;
          route_id: string;
        };
        /**
         * EgressCategory
         * @description 出境数据类别。sql：规范化语句文本（常量为 $n、去掉注释）；code：业务代码片段（契约 2.28.0，ADR 0146 §3.6）
         * @enum {string}
         */
        EgressCategory:
          'metrics' | 'logs' | 'traces' | 'events' | 'topology' | 'changes' | 'alerts' | 'knowledge' | 'sql' | 'code';
      };
    };
    /**
     * ResearchOutput
     * @description 一次研判经代码校验后的输出（DESIGN §7.2、§7.3），由 worker 写入 research_runs 并随 research.concluded 发布。模型直接输出的部分见 contract/model/；本结构加入假设账本状态、区分性检查结果、代码判定的结论阶梯和校验记录
     */
    'research-output.schema': {
      /** @description 区分性检查产生的证据卡（引用编号接在阶段 A 的卡之后），序列为空数组；完整序列在 worker 的运行明细中 */
      check_cards?: components['schemas']['evidence-result.schema'][];
      conclusion: components['schemas']['$defs-Conclusion'];
      disposition: components['schemas']['Disposition'];
      /** @description 研判运行内的证据引用到定义与实体的映射（同研判清单的 evidence_map）：卡为 <card_id>@<实体键>，告警为 alert_id，变更为 change_id */
      evidence_index?: {
        ref: components['schemas']['EvidenceRef'];
        target: string;
      }[];
      /** @description 模型的假设 h1–h6 与规则判定的假设 h7–h9（契约 2.43.0，ADR 0178） */
      hypotheses: components['schemas']['Hypothesis'][];
      /**
       * @description 处置为 ignore 时成立的确定性依据（契约 2.38.0，ADR 0138、0167、0168、0170）：stage_a 阶段 A 已判为 ignore；planned_retirement 全部成员告警由计划内的退役解释；external 研判根因是集群外部组件；evidence_normal 得出结论的卡全部正常；impact_normal 影响卡全部正常。处置不是 ignore 时不填
       * @enum {string}
       */
      ignore_basis?: 'stage_a' | 'planned_retirement' | 'external' | 'evidence_normal' | 'impact_normal';
      /** @description 结论由兜底路由（ModelRoute.role 为 last_resort）给出时填写：全部常规路由都因事件涉及其故障域而提前熔断（契约 2.30.0，ADR 0152）。常规路由给出结论时不填 */
      last_resort_route?: {
        model: string;
        route_id: string;
      };
      next_checks: components['schemas']['NextCheck'][];
      proposals: components['schemas']['ProposalDraft'][];
      recommendations: components['schemas']['Recommendation'][];
      situation: string;
      /**
       * @description 检验循环的停止原因：leader_supported 第一的假设得到支持且竞争假设都已推翻或检验后无法判定；no_change 连续两步没有变化或没有可执行的检查；step_limit、deadline、budget 达到步数、期限或预算上限；model_unavailable 模型不可用；指纹不变直接沿用上一次研判时为 no_change
       * @enum {string|null}
       */
      stop_reason?:
        'leader_supported' | 'no_change' | 'step_limit' | 'deadline' | 'budget' | 'model_unavailable' | null;
      summary: string;
      /** @description 代码校验的修改记录：删除的无效证据引用、删除的目录外提议、降级的结论、删除的无法核实的数值等 */
      validation_notes: string[];
      $defs: {
        /**
         * CauseScope
         * @description local 仓库声明的组件自身的运行状态；configuration 仓库声明的组件的配置、资源或参数，或经管理它的 GitOps 应用生效的发布与清单变更；downstream 调用方或消费方；upstream 被依赖的服务方（集群外部的服务方、其他团队的服务）；infrastructure 节点、存储、网络等基础设施；unknown 无法判断
         * @enum {string}
         */
        CauseScope: 'local' | 'configuration' | 'downstream' | 'upstream' | 'infrastructure' | 'unknown';
        /** ResearchConclusion */
        Conclusion: {
          /** @description 选中根因所在的范围（契约 2.38.0，ADR 0170）：模型给出，代码按确定性依据校正。根因是领域包声明在集群之外的组件时为 upstream；根因不由 GitOps 仓库负责（处置依据的 repository_owned）时不能是 local 或 configuration；结论为 undetermined 或没有选中根因时为 unknown。之前的研判输出没有这个字段 */
          cause_scope?: components['schemas']['CauseScope'];
          consistency: components['schemas']['ConsistencyChecks'];
          consistency_detail?: components['schemas']['ConsistencyDetail'];
          hypothesis_id: string | null;
          level: components['schemas']['ConclusionLevel'];
          root_component: null | components['schemas']['ComponentKey'];
          undetermined_reason: string | null;
        };
        /**
         * ConsistencyDetail
         * @description 四个条件各自的依据，由结论阶梯的代码给出：支持卡、支持的成员告警、最早的异常起点、症状起点与容差、相反的正常卡、检验过与同样得到支持的竞争假设、结论由谁选中
         */
        ConsistencyDetail: {
          /**
           * @description model：模型在 conclude 中选中；ledger：模型弃权，由代码按账本选中（ADR 0120，档位最高为 likely）；rule：模型弃权或选中了别的根因，而规则判定的假设（rule_id）没有被检查推翻，由代码改选它（契约 2.43.0，ADR 0178，档位最高为 likely）
           * @enum {string}
           */
          chosen_by: 'model' | 'ledger' | 'rule';
          contrary_refs: components['schemas']['EvidenceRef'][];
          /** @description 由小模型判定的支持卡（只能支持 likely） */
          model_judged_refs: components['schemas']['EvidenceRef'][];
          /** @description 支持卡中最早的异常起点；没有可确定起点的支持卡时为 null */
          onset: null | {
            at: components['schemas']['Timestamp'];
            ref: components['schemas']['EvidenceRef'];
          };
          /** @description 计入支持的成员告警（ADR 0122）；只有它们支持时档位最高为 likely */
          support_alerts: components['schemas']['EvidenceRef'][];
          /** @description 由领域包规则判定、实体在假设范围内的异常卡 */
          support_refs: components['schemas']['EvidenceRef'][];
          /** @description 同样处于支持状态的竞争假设（ADR 0124）；不为空时第 4 个条件不满足 */
          supported_competitors: string[];
          /** @description 症状起点：最早触发的 symptom 角色成员告警，没有时为事件首次触发时间 */
          symptom_onset_at: components['schemas']['Timestamp'];
          /** @description 执行过检查或已被推翻的竞争假设 */
          tested_competitors: string[];
          tolerance_seconds: number;
        };
        /**
         * ConsistencyChecks
         * @description evidence_consistent 的四个条件逐项结果（DESIGN §7.3）；四项全为 true 才是 evidence_consistent
         */
        ConsistencyChecks: {
          competitor_tested: boolean;
          entity_in_scope: boolean;
          no_contrary_normal: boolean;
          onset_precedes_symptom: boolean;
        };
        /** Hypothesis */
        Hypothesis: {
          /** @description 针对这个假设执行完成的区分性检查数（失败的检查不计） */
          checks_run?: number;
          id: string;
          mechanism: string;
          /** @description 支撑机制的错误样例卡（契约 2.42.0，ADR 0177）：只保留本次运行中存在、带错误样例并且取得了日志行的卡；没有机制引用时不出现 */
          mechanism_refs?: components['schemas']['EvidenceRef'][];
          parent_id: string | null;
          refuting: components['schemas']['EvidenceRef'][];
          root_component: components['schemas']['ComponentKey'];
          /** @description 假设来自阶段 A 的规则判定（契约 2.43.0，ADR 0178）：<pack>/<规则 id>，id 为 h7–h9。它只在区分性检查在规则的卡片条件上给出不满足条件的结果时被推翻；模型的假设没有这个字段 */
          rule_id?: string;
          /**
           * @description 假设账本状态：pending 待检验；supported 支持；refuted 推翻；inconclusive 检验后仍无法判定
           * @enum {string}
           */
          status: 'pending' | 'supported' | 'refuted' | 'inconclusive';
          /** @description 账本给出状态的依据，按时间顺序，例如“支持卡：card:31、card:38”“相反的正常卡：card:25”“人工反馈确认根因” */
          status_reasons?: string[];
          supporting: components['schemas']['EvidenceRef'][];
        };
        /** NextCheck */
        NextCheck: {
          args: {
            [key: string]: unknown;
          };
          /** @description outcome 为 failed 时的原因（参数被拒绝、数据源报错、结果无法判定成卡） */
          error?: string | null;
          hypothesis_id: string;
          /** @enum {string} */
          outcome: 'not_run' | 'supports' | 'refutes' | 'inconclusive' | 'failed';
          purpose: string;
          refutes_if: string;
          /** @description 控制器执行后得到的卡；未执行时为 null */
          result_ref: null | components['schemas']['EvidenceRef'];
          template: string;
          /** @enum {string} */
          type: 'query' | 'tool';
        };
        /** Recommendation */
        Recommendation: {
          action_id: string | null;
          evidence_refs: components['schemas']['EvidenceRef'][];
          /**
           * @description model 的建议在消息与控制台中标注模型生成
           * @enum {string}
           */
          generated_by: 'model' | 'rule';
          hypothesis_id: string;
          id: string;
          /** @enum {string} */
          kind: 'mitigation' | 'root_fix' | 'prevention' | 'investigation';
          /** @enum {string} */
          owner: 'platform' | 'app' | 'vendor' | 'oncall';
          rationale: string;
          /** @enum {string} */
          risk: 'low' | 'medium' | 'high';
          risk_note: string | null;
          runbook_ref: string | null;
          steps: string[];
          title: string;
        };
        /**
         * ProposalDraft
         * @description 研判产生的提议草稿，经 server 的提议中转写入 proposals
         */
        ProposalDraft: {
          action_id: string;
          expected_effect: string;
          hypothesis_id: string;
          params: {
            [key: string]: unknown;
          };
          /** @description 提议中转接受后的 id；被拒绝时为 null */
          proposal_id: null | components['schemas']['Uuid'];
        };
      };
    };
    /** ResearchConcludedEvent */
    ResearchConcluded: {
      payload: {
        evidence_fingerprint: components['schemas']['Sha256'];
        incident_id: components['schemas']['Uuid'];
        incident_version: number;
        output: components['schemas']['research-output.schema'];
        run_id: components['schemas']['Uuid'];
      };
      /** @constant */
      type: 'research.concluded';
    } & components['schemas']['Header'];
    /** ResearchFailedEvent */
    ResearchFailed: {
      payload: {
        incident_id: components['schemas']['Uuid'];
        incident_version: number;
        /**
         * @description 失败类型，取原因码登记表 contract/reason-codes.json 的 research_failure 分组
         * @enum {string}
         */
        kind:
          | 'model_unavailable'
          | 'breaker_open'
          | 'budget_exhausted'
          | 'deadline'
          | 'invalid_output'
          | 'output_truncated'
          | 'datasource'
          | 'internal';
        message: string;
        run_id: components['schemas']['Uuid'];
        /**
         * @description worker 写入的研判状态（契约 2.39.0，ADR 0172）：stage_a_only 为模型预算、熔断或出站策略使研判没有结论，只出阶段 A；failed 为其余失败。server 的研判镜像取这个值，与 worker 一致；契约 2.39.0 之前的 worker 不写
         * @enum {string}
         */
        state?: 'stage_a_only' | 'failed';
      };
      /** @constant */
      type: 'research.failed';
    } & components['schemas']['Header'];
    /** ResearchQueuedEvent */
    ResearchQueued: {
      payload: {
        incident_id: components['schemas']['Uuid'];
        incident_version: number;
        reason: components['schemas']['ResearchReason'];
        run_id: components['schemas']['Uuid'];
      };
      /** @constant */
      type: 'research.queued';
    } & components['schemas']['Header'];
    /**
     * ResearchReason
     * @description 触发研判的原因；(incident_id, incident_version, reason) 是触发的唯一键
     * @enum {string}
     */
    ResearchReason:
      | 'new_incident'
      | 'fingerprint_changed'
      | 'root_changed'
      | 'severity_raised'
      | 'feedback'
      | 'manual'
      | 'model_recovered'
      | 'resumed'
      | 'reopened';
    /** ResearchRoot */
    ResearchRoot: {
      component: components['schemas']['ComponentKey'];
      /** @description 研判根因与事件根因按属主粒度比较不一致（Pod 与它所属的 Deployment 算一致）。只标记，事件不拆分，分组与根因不变 */
      mismatch: boolean;
      run_id: components['schemas']['Uuid'];
    };
    ResearchRun: {
      budget: {
        cost: number;
        currency: string;
        estimated_input_tokens: number;
        input_tokens: number;
        output_tokens: number;
      };
      conclusion_level: null | components['schemas']['ConclusionLevel'];
      disposition: null | components['schemas']['Disposition'];
      error: null | {
        kind: string;
        message: string;
      };
      /** @description 本次研判的全部证据卡结果（含区分性检查产生的卡） */
      evidence: components['schemas']['evidence-result.schema'][];
      finished_at: null | components['schemas']['Timestamp'];
      incident_id: components['schemas']['Uuid'];
      incident_version: number;
      llm_calls: components['schemas']['LlmCall'][];
      output: null | components['schemas']['research-output.schema'];
      reason: components['schemas']['ResearchReason'];
      root_component: null | components['schemas']['ComponentKey'];
      run_id: components['schemas']['Uuid'];
      started_at: components['schemas']['Timestamp'];
      state: components['schemas']['ResearchState'];
      /** @description 状态机每一步的起止时间，供运行明细的瀑布图使用 */
      steps: {
        finished_at: null | components['schemas']['Timestamp'];
        started_at: components['schemas']['Timestamp'];
        state: components['schemas']['ResearchState'];
      }[];
      /** @enum {string|null} */
      stop_reason: 'leader_supported' | 'no_change' | 'step_limit' | 'deadline' | 'budget' | 'model_unavailable' | null;
      summary: string | null;
      tool_calls: components['schemas']['ToolCall'][];
    };
    ResearchRunSummary: {
      conclusion_level: null | components['schemas']['ConclusionLevel'];
      disposition: null | components['schemas']['Disposition'];
      finished_at: null | components['schemas']['Timestamp'];
      incident_id: components['schemas']['Uuid'];
      incident_version: number;
      reason: components['schemas']['ResearchReason'];
      root_component: null | components['schemas']['ComponentKey'];
      run_id: components['schemas']['Uuid'];
      started_at: components['schemas']['Timestamp'];
      state: components['schemas']['ResearchState'];
      summary: string | null;
    };
    /**
     * @description queued 已入队；hypothesize / discriminate / conclude 阶段 B 的三步；completed 完成；
     *     stage_a_only 跳过阶段 B（熔断、预算、风暴、故障域）；failed 失败；superseded 被同一事件更新的触发取代
     * @enum {string}
     */
    ResearchState:
      'queued' | 'hypothesize' | 'discriminate' | 'conclude' | 'completed' | 'stage_a_only' | 'failed' | 'superseded';
    /** @enum {string} */
    role: 'viewer' | 'responder' | 'approver' | 'auditor' | 'admin' | 'sys-admin' | 'security-admin';
    /**
     * RoleBinding
     * @description (主体, 角色, 作用域)，来自 Git
     */
    RoleBinding: {
      /**
       * @description approver 的风险上限
       * @enum {string}
       */
      max_risk_tier?: 'L' | 'H';
      /** @enum {string} */
      role: 'viewer' | 'responder' | 'approver' | 'auditor' | 'admin' | 'sys-admin' | 'security-admin';
      scope: {
        clusters: string[];
        component_labels: components['schemas']['Labels'];
        namespaces: string[];
      };
      subject: {
        /** @enum {string} */
        kind: 'user' | 'group';
        name: string;
      };
    };
    /** IncidentRoot */
    Root: {
      /** @description 第一与第二候选的分差小于 δ（默认 0.1）；两个候选的证据链都执行 */
      ambiguous: boolean;
      /** @description 排名第一的候选；没有候选时为 null */
      component: null | components['schemas']['ComponentKey'];
      entity: null | components['schemas']['EntityRef'];
      /** @description 第一与第二候选的分差；只有一个候选时为 null */
      margin: number | null;
      /** @description 根因由沉默根因探测卡加入，没有指向它的告警 */
      silent_root: boolean;
    };
    /** RootCandidate */
    RootCandidate: {
      component: components['schemas']['ComponentKey'];
      /** @description 在折叠强连通分量后的依赖图上的深度，只用于平分时排序 */
      depth: number;
      /** @description 能解释的症状告警 alert_id */
      explains: string[];
      score: number;
      /**
       * @description alert：有指向它的 cause/change 告警；change：有触及它的变更；hub：没有告警的集群枢纽，至少 3 个独立依赖方同时出现告警；probe：沉默根因探测卡异常；symptom：只有症状告警
       * @enum {string}
       */
      source: 'alert' | 'change' | 'hub' | 'probe' | 'symptom';
      terms: components['schemas']['ScoreTerms'];
    };
    /** RouteUse */
    RouteUse: {
      dialect_profile: string;
      model: string;
      /** @enum {string} */
      phase: 'hypothesize' | 'conclude' | 'compress' | 'still_consistent' | 'repair';
      provider_fingerprint: string | null;
      route_id: string;
      sampling: {
        [key: string]: number | string | boolean;
      };
      seed: number | null;
    };
    /** RuleConclusion */
    RuleConclusion: {
      /** @description 满足条件的证据：card:<n>（本报告的卡）、alert:<n>（成员告警，按事件成员顺序）、change:<n>（事件的变更），按条件顺序，去重 */
      basis: components['schemas']['EvidenceRef'][];
      /** @description 规则的证据卡条件（告警与变更条件是已经发生的事实，不在这里）。阶段 B 的区分性检查在其中一个卡片定义上得出确定的结论、并且不满足这个条件时（实体在根因范围内，on 为 incident 时不限实体），规则判定被推翻；没有卡片条件的规则不会被检查推翻 */
      card_conditions: {
        /** @description <pack>/<chain>/<card> */
        card: string;
        observations: {
          name: string;
          /** @enum {string} */
          op: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne';
          value: number | string | boolean;
        }[];
        /** @enum {string} */
        on: 'self' | 'incident';
        /** @enum {string} */
        verdict: 'abnormal' | 'normal';
      }[];
      /**
       * @description 规则判定的档位，上限与 ADR 0122 只有成员告警支持时相同
       * @constant
       */
      level: 'likely';
      mechanism: components['schemas']['LocalizedText'];
      root_component: components['schemas']['ComponentKey'];
      /** @description <pack>/<规则 id> */
      rule_id: string;
      title: components['schemas']['LocalizedText'];
    };
    /** EvidenceSample */
    Sample: {
      at: components['schemas']['Timestamp'];
      /** @description 脱敏后的行超过 max_chars，已截断 */
      cut: boolean;
      /** @description 这一行的维度取值 */
      dimensions: {
        [key: string]: string | null;
      };
      /** @description 脱敏后截断的日志行 */
      text: string;
    };
    /**
     * EvidenceSamples
     * @description 按依赖与错误类别聚合的错误日志：维度组合的行数、首末时间与错误类别，每个类别少量脱敏、截断的原始样例。样例与维度值是不可信文本
     */
    Samples: {
      /** @description 错误类别，按行数从多到少；没有命中任何声明的类别的行为 other */
      classes: components['schemas']['SamplesClass'][];
      /** @description 没有取得日志行的原因码（contract/reason-codes.json 的 evidence_samples 分组）：samples_deadline 证据期限内没有执行完；samples_timeout 日志查询超时；samples_source_error 日志数据源报错；samples_capability_missing 没有日志能力。取得了日志行（包括零行）时为 null */
      code: null | ('samples_deadline' | 'samples_timeout' | 'samples_source_error' | 'samples_capability_missing');
      /** @description 维度名，按卡片声明的顺序 */
      dimensions: string[];
      /** @description 维度组合与错误类别的行数，按行数从多到少，最多为卡片的 max_groups */
      groups: components['schemas']['SamplesGroup'][];
      /** @description 超出 max_groups、没有列出的维度组合数 */
      groups_omitted: number;
      /** @description 参与聚合的日志行数 */
      lines: number;
      /** @description 样例与维度值中被脱敏规则替换的处数 */
      redactions: number;
      /** @description 卡片中提供日志行的引用名 */
      ref: string;
      /** @description 日志查询返回的行数达到引用的 limit：窗口内还有更早的行，计数与首次时间是下限 */
      truncated: boolean;
    };
    /** EvidenceSamplesClass */
    SamplesClass: {
      class: string;
      count: number;
      samples: components['schemas']['Sample'][];
      /** @description 卡片声明的类别标题；other 为 null */
      title: null | components['schemas']['LocalizedText'];
    };
    /** EvidenceSamplesGroup */
    SamplesGroup: {
      class: string;
      count: number;
      /** @description 维度名 → 取值（脱敏、最多 120 个字符）；标签不存在或正则不匹配时为 null */
      dimensions: {
        [key: string]: string | null;
      };
      first_at: components['schemas']['Timestamp'];
      last_at: components['schemas']['Timestamp'];
    };
    /**
     * KubeWarningScaleTarget
     * @description HPA 组件展开到的伸缩对象，以及确定这个关系的依据
     */
    ScaleTarget: {
      /**
       * @description in_window：拓扑历史在事件时间窗内有这条 scales 边；last_known：时间窗内没有这个 HPA 的 scales 边（例如拓扑来源开始上报 scales 之前的历史），取它最近一次已知的 scales 边，伸缩对象的 Pod 与节点仍按事件时间窗取
       * @enum {string}
       */
      basis: 'in_window' | 'last_known';
      hpa: components['schemas']['ComponentKey'];
      /** @description HPA 的 scales 边指向的工作负载（spec.scaleTargetRef） */
      target: components['schemas']['ComponentKey'];
    };
    scope: {
      clusters: string[];
      component_labels: components['schemas']['Labels'];
      namespaces: string[];
    };
    /**
     * RootScoreTerms
     * @description 根因得分的各项（DESIGN §5），每项在 [0,1] 内，乘以 rca-params 中的权重后求和
     */
    ScoreTerms: {
      chronic_penalty: number;
      coverage: number;
      precedence: number;
      recent_change: number;
      role_prior: number;
    };
    /**
     * ExportedSeries
     * @description 同一系列的事件的汇总：有系列键（ADR 0184）时按系列键，没有时按 告警名集合 + 根因组件
     */
    Series: {
      alertnames: string[];
      cluster_id: components['schemas']['ClusterId'];
      /** @description 最后一个事件恢复的时刻；有事件仍在触发时为 null */
      ended_at: null | components['schemas']['Timestamp'];
      firing_seconds: number;
      first_firing_at: components['schemas']['Timestamp'];
      /** @description 按 first_firing_at 从新到旧 */
      incident_ids: components['schemas']['Uuid'][];
      /** @description 按 repo 与 number 去重 */
      issues: components['schemas']['Issue'][];
      key: string;
      /**
       * @description series_key：事件的系列键；alertnames_root：事件没有系列键，按 <根因组件>|<告警名,…> 求出
       * @enum {string}
       */
      key_source: 'series_key' | 'alertnames_root';
      last_firing_at: components['schemas']['Timestamp'];
      /** @description 全部事件的成员告警触发区间合并后的段数 */
      occurrences: number;
      root_component: null | components['schemas']['ComponentKey'];
    };
    /**
     * ServiceId
     * @description 服务的 id（契约 2.53.0，ADR 0193）：业务领域里一个可以单独出问题的部分，在全部启用的领域包中唯一
     */
    ServiceId: string;
    /** @description 服务签名。签名输入为 ASCII "srenautix-approval-v1" 加一个换行符 0x0A，再接 JCS(statement) 的 UTF-8 字节；statement 为 {"assertion": assertion}，H 档时为 {"assertion": assertion, "reauth": reauth}。 */
    serviceProof: {
      /** @description 服务签名公钥的 ID，对应 approver-keys 中 use=service 的条目。 */
      key_id: string;
      reauth?: components['schemas']['reauth'];
      /** @description Ed25519 签名（64 字节）的 base64url。 */
      signature: components['schemas']['base64url'];
      /** @constant */
      type: 'service_ed25519';
    };
    /**
     * ServiceSource
     * @description 告警服务归属的来源（ADR 0193 §3），按优先级：label 取值为已声明服务的 srenautix_service 标签；catalog 命中的告警目录条目声明了 service；component 告警归属的组件命中服务成员；entity 告警实体命中服务成员；owner 告警实体的顶层属主命中服务成员；namespace 告警的命名空间是某个服务的默认命名空间（推定）；default 都没有，服务为 null
     * @enum {string}
     */
    ServiceSource: 'label' | 'catalog' | 'component' | 'entity' | 'owner' | 'namespace' | 'default';
    Session: {
      /** @description 最近一次认证或重新认证的时间；H 档审批要求在 5 分钟内 */
      auth_time: components['schemas']['Timestamp'];
      /** @description 本地管理员作为紧急入口登录；页面显示横幅 */
      break_glass: boolean;
      csrf_token: string;
      expires_at: components['schemas']['Timestamp'];
      local_admin: boolean;
      principal: components['schemas']['Principal'];
      profile: components['schemas']['Profile'];
      provider: string;
      /** @description 角色绑定与作用域 */
      roles: components['schemas']['RoleBinding'][];
    };
    Settings: {
      channels: {
        enabled: boolean;
        id: string;
        kind: components['schemas']['Channel'];
        rate_per_min: number;
        target: string;
      }[];
      /** @enum {string} */
      locale: 'zh-CN' | 'en';
      retention: {
        incidents_days: number;
        raw_prompt_days: number;
        research_days: number;
      };
      subscriptions: {
        channel_id: string;
        filter: {
          cluster_id: string | null;
          component: string | null;
          /** @enum {string|null} */
          severity: 'critical' | 'warning' | 'info' | null;
        };
        id: string;
      }[];
      time_zone: string;
    };
    /**
     * Severity
     * @enum {string}
     */
    Severity: 'critical' | 'warning' | 'info';
    sha256: string;
    /** Sha256 */
    Sha256: string;
    /**
     * SkillRun
     * @description 技能的一次运行（契约 2.45.0，ADR 0181 §7）：触发、输入、每个步骤的记录、预算用量、结果与原因码。每次外部访问另记一行 SkillCall
     */
    'skill-run.schema': {
      /** @description 参考时刻：步骤的窗口都以它为终点；为 null 时取开始运行的时刻 */
      at: null | components['schemas']['Timestamp'];
      cluster_id: components['schemas']['ClusterId'];
      created_at: components['schemas']['Timestamp'];
      /** @description 开始运行时技能目录的内容摘要 */
      digest: string | null;
      error: string | null;
      finding: null | {
        /**
         * @description open 开新 issue；comment 在打开的 issue 下评论；counted 关闭为 not planned、冷却期内只计数
         * @enum {string}
         */
        action: 'open' | 'comment' | 'counted';
        fingerprint: string;
        generation: number;
      };
      finished_at: null | components['schemas']['Timestamp'];
      inputs: Record<string, never>;
      not_before: components['schemas']['Timestamp'];
      reason: null | components['schemas']['SkillRunReason'];
      /** @description 手动运行的主体或调用方；触发产生的运行为 null */
      requested_by: string | null;
      run_id: components['schemas']['Uuid'];
      skill: string;
      started_at: null | components['schemas']['Timestamp'];
      state: components['schemas']['SkillRunState'];
      steps: components['schemas']['SkillStepRecord'][];
      subject: components['schemas']['SkillSubject'];
      triggers: components['schemas']['SkillTriggerHit'][];
      usage: components['schemas']['SkillUsage'];
      /** @description 开始运行时加载的版本；还没有开始时为 null */
      version: string | null;
      $defs: {
        /**
         * SkillRunState
         * @description pending 等待 settle、coalesce 或每小时上限；running 执行中；succeeded 完成；failed 失败（reason 写明原因）
         * @enum {string}
         */
        SkillRunState: 'pending' | 'running' | 'succeeded' | 'failed';
        /**
         * SkillRunReason
         * @description 运行的终态原因，登记在原因码表的 skill_run 分组（阶段 skill）
         * @enum {string}
         */
        SkillRunReason:
          | 'published'
          | 'commented'
          | 'counted'
          | 'no_occurrence'
          | 'budget_exhausted'
          | 'capability_denied'
          | 'datasource_error'
          | 'binding_missing'
          | 'unavailable'
          | 'interrupted'
          | 'step_failed';
        /** SkillSubject */
        SkillSubject: {
          /** @enum {string} */
          kind: 'Deployment' | 'StatefulSet' | 'DaemonSet';
          name: string;
          namespace: string;
        };
        /** SkillTriggerHit */
        SkillTriggerHit: {
          at: components['schemas']['Timestamp'];
          /**
           * @description kube 触发：oom_killed 或 evicted；指标触发：near_limit（触发的信号与 trigger.occurrences 的信号不同时）
           * @enum {string|null}
           */
          cause?: 'oom_killed' | 'evicted' | 'near_limit' | null;
          container?: string | null;
          /** @description 触发的对象与取值，例如 Pod 与容器、告警名 */
          detail: string;
          /** @enum {string} */
          kind: 'metric' | 'alert' | 'kube' | 'manual';
          pod?: string | null;
          /** @description 清单中的触发 id */
          trigger: string;
        };
        /** SkillStepRecord */
        SkillStepRecord: {
          duration_ms: number;
          error: string | null;
          id: string;
          started_at: components['schemas']['Timestamp'];
          /** @enum {string} */
          state: 'succeeded' | 'failed' | 'skipped';
          uses: string;
        };
        /** SkillUsage */
        SkillUsage: {
          code_bytes: number;
          code_files: number;
          github_requests: number;
          kube_reads: number;
          log_lines: number;
          logs_queries: number;
          metrics_queries: number;
        };
        /**
         * SkillCall
         * @description 一次外部访问：被拒绝的访问同样记录（outcome 为 denied，没有发出请求）
         */
        SkillCall: {
          at: components['schemas']['Timestamp'];
          capability: components['schemas']['SkillCapability'];
          duration_ms: number;
          error: string | null;
          operation: string;
          /** @enum {string} */
          outcome: 'ok' | 'denied' | 'budget' | 'error';
          /** @description 查询原文、时间窗、对象或路径 */
          request: Record<string, never>;
          result_bytes: number;
          seq: number;
          step: string | null;
          truncated: boolean;
        };
        /**
         * SkillState
         * @description active 运行中；paused 被暂停；not_enabled 不在 skills.enabled 中；missing_grant 清单要求的能力没有被授予；load_failed 没有可用的版本
         * @enum {string}
         */
        SkillState: 'active' | 'paused' | 'not_enabled' | 'missing_grant' | 'load_failed';
        /** SkillSummary */
        SkillSummary: {
          /** @description 有效能力：清单声明与授予的交集 */
          capabilities: {
            [key: string]: components['schemas']['SkillCapabilityParams'];
          };
          description: null | components['schemas']['LocalizedText'];
          digest: string | null;
          /** @description 最近一次加载失败的原因；旧版本继续运行 */
          load_error: string | null;
          loaded_at: null | components['schemas']['Timestamp'];
          /** @enum {string|null} */
          maturity: 'stable' | 'beta' | 'draft' | null;
          /** @description 清单要求、没有被授予的能力 */
          missing: components['schemas']['SkillCapability'][];
          name: string;
          paused_reason: string | null;
          /** @description builtin 或 dir:<目录> */
          source: string | null;
          state: components['schemas']['SkillState'];
          title: null | components['schemas']['LocalizedText'];
          version: string | null;
        };
        /** SkillFinding */
        SkillFinding: {
          cluster_id: components['schemas']['ClusterId'];
          cooldown_until: null | components['schemas']['Timestamp'];
          fingerprint: string;
          first_seen_at: components['schemas']['Timestamp'];
          generation: number;
          last_seen_at: components['schemas']['Timestamp'];
          number: number | null;
          /** @description 这个指纹出现过的运行数 */
          occurrences: number;
          /** @description 同一指纹上一代 issue 的编号 */
          previous_number: number | null;
          repo: string;
          skill: string;
          /**
           * @description pending 等待开出；unknown 创建结果未知、按标记找回；open 已开；completed 以 completed 关闭；not_planned 以 not planned 关闭；failed 重试用尽
           * @enum {string}
           */
          state: 'pending' | 'unknown' | 'open' | 'completed' | 'not_planned' | 'failed';
          subject: components['schemas']['SkillSubject'];
          url: string | null;
        };
        /** SkillRunCreate */
        SkillRunCreate: {
          /** @description 参考时刻（排查过去某个时段）；不填时为开始运行的时刻。不能晚于现在，不能早于 7 天前 */
          at?: components['schemas']['Timestamp'];
          cluster_id?: components['schemas']['ClusterId'];
          /** @description 按清单的 inputs 校验；不填时为空对象 */
          inputs?: Record<string, never>;
          subject: components['schemas']['SkillSubject'];
        };
        /** SkillPatch */
        SkillPatch: {
          paused: boolean;
          reason?: string;
        };
        /** SkillHost */
        SkillHost: {
          /** @constant */
          api_version: 'srenautix.io/skill/v1';
          capabilities: components['schemas']['SkillCapability'][];
          contract: string;
          step_kinds: {
            capabilities: components['schemas']['SkillCapability'][];
            params: string[];
            uses: string;
          }[];
        };
      };
    };
    /**
     * SkillCall
     * @description 一次外部访问：被拒绝的访问同样记录（outcome 为 denied，没有发出请求）
     */
    SkillCall: {
      at: components['schemas']['Timestamp'];
      capability: components['schemas']['SkillCapability'];
      duration_ms: number;
      error: string | null;
      operation: string;
      /** @enum {string} */
      outcome: 'ok' | 'denied' | 'budget' | 'error';
      /** @description 查询原文、时间窗、对象或路径 */
      request: Record<string, never>;
      result_bytes: number;
      seq: number;
      step: string | null;
      truncated: boolean;
    };
    /**
     * SkillCapability
     * @description 宿主提供的能力（ADR 0181 §7.1）。只有 issue.write 写入，范围是创建 issue、评论与读取 issue；没有写入集群、配置、Git 内容、PR、执行命令与读取 Secret 的能力
     * @enum {string}
     */
    SkillCapability: 'metrics.query_range' | 'logs.query' | 'kube.read' | 'code.read' | 'issue.write';
    /** SkillCapabilityParams */
    SkillCapabilityParams: {
      /** @description logs.query：每次查询最多返回的行数（不超过日志接口 LogsQueryRequest.limit 的上限 1000） */
      max_lines?: number;
      /** @description kube.read：可以读取的对象 */
      objects?: ('pod_status' | 'events' | 'pod_logs_previous')[];
      /**
       * @description code.read、issue.write：GitHub App 的仓库角色
       * @enum {string}
       */
      repo_role?: 'business' | 'ops';
    };
    /** SkillFinding */
    SkillFinding: {
      cluster_id: components['schemas']['ClusterId'];
      cooldown_until: null | components['schemas']['Timestamp'];
      fingerprint: string;
      first_seen_at: components['schemas']['Timestamp'];
      generation: number;
      last_seen_at: components['schemas']['Timestamp'];
      number: number | null;
      /** @description 这个指纹出现过的运行数 */
      occurrences: number;
      /** @description 同一指纹上一代 issue 的编号 */
      previous_number: number | null;
      repo: string;
      skill: string;
      /**
       * @description pending 等待开出；unknown 创建结果未知、按标记找回；open 已开；completed 以 completed 关闭；not_planned 以 not planned 关闭；failed 重试用尽
       * @enum {string}
       */
      state: 'pending' | 'unknown' | 'open' | 'completed' | 'not_planned' | 'failed';
      subject: components['schemas']['SkillSubject'];
      url: string | null;
    };
    /** SkillHost */
    SkillHost: {
      /** @constant */
      api_version: 'srenautix.io/skill/v1';
      capabilities: components['schemas']['SkillCapability'][];
      contract: string;
      step_kinds: {
        capabilities: components['schemas']['SkillCapability'][];
        params: string[];
        uses: string;
      }[];
    };
    /** SkillPatch */
    SkillPatch: {
      paused: boolean;
      reason?: string;
    };
    /** SkillRunCreate */
    SkillRunCreate: {
      /** @description 参考时刻（排查过去某个时段）；不填时为开始运行的时刻。不能晚于现在，不能早于 7 天前 */
      at?: components['schemas']['Timestamp'];
      cluster_id?: components['schemas']['ClusterId'];
      /** @description 按清单的 inputs 校验；不填时为空对象 */
      inputs?: Record<string, never>;
      subject: components['schemas']['SkillSubject'];
    };
    /**
     * SkillRunReason
     * @description 运行的终态原因，登记在原因码表的 skill_run 分组（阶段 skill）
     * @enum {string}
     */
    SkillRunReason:
      | 'published'
      | 'commented'
      | 'counted'
      | 'no_occurrence'
      | 'budget_exhausted'
      | 'capability_denied'
      | 'datasource_error'
      | 'binding_missing'
      | 'unavailable'
      | 'interrupted'
      | 'step_failed';
    /**
     * SkillRunState
     * @description pending 等待 settle、coalesce 或每小时上限；running 执行中；succeeded 完成；failed 失败（reason 写明原因）
     * @enum {string}
     */
    SkillRunState: 'pending' | 'running' | 'succeeded' | 'failed';
    /**
     * SkillState
     * @description active 运行中；paused 被暂停；not_enabled 不在 skills.enabled 中；missing_grant 清单要求的能力没有被授予；load_failed 没有可用的版本
     * @enum {string}
     */
    SkillState: 'active' | 'paused' | 'not_enabled' | 'missing_grant' | 'load_failed';
    /** SkillStepRecord */
    SkillStepRecord: {
      duration_ms: number;
      error: string | null;
      id: string;
      started_at: components['schemas']['Timestamp'];
      /** @enum {string} */
      state: 'succeeded' | 'failed' | 'skipped';
      uses: string;
    };
    /** SkillSubject */
    SkillSubject: {
      /** @enum {string} */
      kind: 'Deployment' | 'StatefulSet' | 'DaemonSet';
      name: string;
      namespace: string;
    };
    /** SkillSummary */
    SkillSummary: {
      /** @description 有效能力：清单声明与授予的交集 */
      capabilities: {
        [key: string]: components['schemas']['SkillCapabilityParams'];
      };
      description: null | components['schemas']['LocalizedText'];
      digest: string | null;
      /** @description 最近一次加载失败的原因；旧版本继续运行 */
      load_error: string | null;
      loaded_at: null | components['schemas']['Timestamp'];
      /** @enum {string|null} */
      maturity: 'stable' | 'beta' | 'draft' | null;
      /** @description 清单要求、没有被授予的能力 */
      missing: components['schemas']['SkillCapability'][];
      name: string;
      paused_reason: string | null;
      /** @description builtin 或 dir:<目录> */
      source: string | null;
      state: components['schemas']['SkillState'];
      title: null | components['schemas']['LocalizedText'];
      version: string | null;
    };
    /** SkillTriggerHit */
    SkillTriggerHit: {
      at: components['schemas']['Timestamp'];
      /**
       * @description kube 触发：oom_killed 或 evicted；指标触发：near_limit（触发的信号与 trigger.occurrences 的信号不同时）
       * @enum {string|null}
       */
      cause?: 'oom_killed' | 'evicted' | 'near_limit' | null;
      container?: string | null;
      /** @description 触发的对象与取值，例如 Pod 与容器、告警名 */
      detail: string;
      /** @enum {string} */
      kind: 'metric' | 'alert' | 'kube' | 'manual';
      pod?: string | null;
      /** @description 清单中的触发 id */
      trigger: string;
    };
    /** SkillUsage */
    SkillUsage: {
      code_bytes: number;
      code_files: number;
      github_requests: number;
      kube_reads: number;
      log_lines: number;
      logs_queries: number;
      metrics_queries: number;
    };
    /**
     * KubeWarningSource
     * @description 计数的来源：events 为 Loki 里采集的 Kubernetes 事件；kube_state_metrics 为 kube-state-metrics 指标
     * @enum {string}
     */
    Source: 'events' | 'kube_state_metrics';
    SpokeStatus: {
      /**
       * @description 只对 gateway 有意义
       * @enum {string|null}
       */
      admission_selfcheck: 'passed' | 'failed' | 'unknown' | null;
      connected: boolean;
      last_seen_at: null | components['schemas']['Timestamp'];
      version: string | null;
    };
    /**
     * ReasonStage
     * @description 原因码所属的阶段：notify 通知；stage_a 阶段 A；research 阶段 B 研判与入队；remediation 自愈 PR；issue 事件 issue；incident 事件状态；feedback 人工反馈与隐式反馈（ADR 0174）；skill 技能的运行（ADR 0181）
     * @enum {string}
     */
    Stage: 'notify' | 'stage_a' | 'research' | 'remediation' | 'issue' | 'incident' | 'feedback' | 'skill';
    /**
     * StageAReport
     * @description 阶段 A 的确定性报告（DESIGN §7.1）：不调用模型，不经过 worker。事件创建或版本变化后立即生成
     */
    'stage-a-report.schema': {
      ambiguous: boolean;
      candidates: components['schemas']['RootCandidate'][];
      /** @description 证据卡的判定向量；正常卡表示被排除嫌疑 */
      cards: components['schemas']['evidence-result.schema'][];
      /** @description 状态库降级：PG 不可用时在内存中生成，消息带降级横幅 */
      degraded: boolean;
      disposition: components['schemas']['Disposition'];
      /**
       * @description suppressed：命中抑制规则；pack_exclude：命中领域包的排除规则；planned_retirement：全部成员告警由带 planned_by 的退役解释，并且没有业务影响告警（契约 2.36.0）；forecast_or_chronic_only：只有 forecast 和长期告警；rule_action：有动作明确的规则提议；critical_ambiguous：critical 且根因有歧义；observability_blind：观测失明；release_regression：同一系列在不同版本上反复发生，疑似版本回归（契约 2.72.0，ADR 0217）；default：其余情况
       * @enum {string}
       */
      disposition_reason:
        | 'suppressed'
        | 'pack_exclude'
        | 'planned_retirement'
        | 'forecast_or_chronic_only'
        | 'rule_action'
        | 'critical_ambiguous'
        | 'observability_blind'
        | 'release_regression'
        | 'default';
      /** @description 判定向量的指纹（带迟滞，见 docs/core/convergence.md） */
      evidence_fingerprint: components['schemas']['Sha256'];
      incident_id: components['schemas']['Uuid'];
      incident_version: number;
      observability_blind: boolean;
      release_regression?: components['schemas']['ReleaseRegression'];
      rendered_at: components['schemas']['Timestamp'];
      report_id: components['schemas']['Uuid'];
      /** @description 成员告警的最低取证集合（契约 2.31.0，ADR 0153）：目录条目声明了 required_cards、能解析出实体的在场成员告警，每条一项。旧版本的报告没有这个字段 */
      required_evidence?: {
        alert_id: string;
        alertname: string;
        /** @description 最低取证集合中的卡（<pack>/<chain>/<card>） */
        cards: string[];
        /** @description <pack>/<条目 id> */
        catalog_entry: string;
        entity: components['schemas']['EntityRef'];
        /** @description 阶段 A 没有在告警实体上得出结论（没有执行，或无法判定）的卡 */
        missing: string[];
      }[];
      /** @description 领域包的确定性结论规则（conclusions.yaml，契约 2.43.0，ADR 0178）命中的结论，按根因候选的排名排列（候选之外的组件在后），同一规则在同一组件上只出一条，最多 3 条。研判可用时它们作为假设 h7–h9 进入账本；没有阶段 B 结论时，群消息与事件详情显示它们并标明“规则判定”。契约 2.43.0 之前的报告没有这个字段 */
      rule_conclusions?: components['schemas']['RuleConclusion'][];
      rule_proposals: components['schemas']['Uuid'][];
      runbooks: string[];
      timeline: {
        at: components['schemas']['Timestamp'];
        /** @enum {string} */
        kind: 'alert_firing' | 'alert_resolved' | 'change' | 'card_abnormal';
        ref: string | null;
        text: string;
      }[];
      $defs: {
        /**
         * ReleaseRegression
         * @description 疑似版本回归（契约 2.72.0，ADR 0217）：事件第一次发生后 24 小时内，开始前 20 分钟根因组件的版本没有变化的发生至少 3 次，并且经过了至少 2 个版本。不成立、根因组件没有版本标签、降级通道与契约 2.72.0 之前的报告没有这个字段
         */
        ReleaseRegression: {
          first_at: components['schemas']['Timestamp'];
          /** @description 第一次计入的发生所在的版本（根因组件版本标签的取值）：回归在这个版本或更早引入 */
          first_release: string;
          last_at: components['schemas']['Timestamp'];
          /** @description 计入的发生次数 */
          occurrences: number;
          /** @description 计入的发生经过的版本，按第一次出现的先后排列，至少两个 */
          releases: string[];
        };
        /** RuleConclusion */
        RuleConclusion: {
          /** @description 满足条件的证据：card:<n>（本报告的卡）、alert:<n>（成员告警，按事件成员顺序）、change:<n>（事件的变更），按条件顺序，去重 */
          basis: components['schemas']['EvidenceRef'][];
          /** @description 规则的证据卡条件（告警与变更条件是已经发生的事实，不在这里）。阶段 B 的区分性检查在其中一个卡片定义上得出确定的结论、并且不满足这个条件时（实体在根因范围内，on 为 incident 时不限实体），规则判定被推翻；没有卡片条件的规则不会被检查推翻 */
          card_conditions: {
            /** @description <pack>/<chain>/<card> */
            card: string;
            observations: {
              name: string;
              /** @enum {string} */
              op: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne';
              value: number | string | boolean;
            }[];
            /** @enum {string} */
            on: 'self' | 'incident';
            /** @enum {string} */
            verdict: 'abnormal' | 'normal';
          }[];
          /**
           * @description 规则判定的档位，上限与 ADR 0122 只有成员告警支持时相同
           * @constant
           */
          level: 'likely';
          mechanism: components['schemas']['LocalizedText'];
          root_component: components['schemas']['ComponentKey'];
          /** @description <pack>/<规则 id> */
          rule_id: string;
          title: components['schemas']['LocalizedText'];
        };
      };
    };
    /** StageAReportedEvent */
    StageAReported: {
      payload: {
        /** @description 状态库降级时在内存中生成 */
        degraded: boolean;
        disposition: components['schemas']['Disposition'];
        evidence_fingerprint: components['schemas']['Sha256'];
        incident_id: components['schemas']['Uuid'];
        incident_version: number;
        report_id: components['schemas']['Uuid'];
      };
      /** @constant */
      type: 'stage_a.reported';
    } & components['schemas']['Header'];
    /**
     * ProposalState
     * @description rejected_by_policy 策略拒绝；awaiting_approval 待审批；approved 已签发审批断言、等待 gateway 拉取；dispatched gateway 已拉取，后续进度见 execution；rejected 人工拒绝；expired TTL 或审批过期；stale 绑定字段变化；duplicate 与未结束的提议幂等键相同；held 被软暂停扣住
     * @enum {string}
     */
    State:
      | 'rejected_by_policy'
      | 'awaiting_approval'
      | 'approved'
      | 'held'
      | 'dispatched'
      | 'rejected'
      | 'expired'
      | 'stale'
      | 'duplicate';
    Subgraph: {
      edges: {
        confidence: number;
        from: components['schemas']['ComponentKey'];
        provenance: components['schemas']['Provenance'];
        relation: string;
        /** @enum {string} */
        scope: 'instance' | 'service';
        to: components['schemas']['ComponentKey'];
      }[];
      nodes: {
        /** @description 该组件上的成员告警 alert_id */
        alerts: string[];
        component: components['schemas']['ComponentKey'];
        hops: number;
        kind: string;
        name: string;
        namespace: string | null;
        /** @enum {string} */
        role: 'root' | 'candidate' | 'member' | 'neighbor';
      }[];
      root: null | components['schemas']['ComponentKey'];
      topology_version: number;
    };
    subject: {
      /** @enum {string} */
      kind: 'user' | 'group';
      name: string;
    };
    /**
     * Subject
     * @description 研判、提议、出境清单与消息的主体（契约 2.28.0，ADR 0146 §8）：incident 事件；goal 主动优化的目标。没有 subject 的旧数据都是事件。主体为 goal 时沿用的事件字段语义为：incident_id 取目标 id，incident_version 取目标的 revision
     */
    Subject: {
      id: components['schemas']['Uuid'];
      /** @enum {string} */
      type: 'incident' | 'goal';
    };
    /**
     * KubeWarningSummary
     * @description 一个事件时间窗内、事件组件的对象与组件所在节点上的 Warning 计数
     */
    Summary: {
      /** @description 与报告的 complete 相同；单独导出一条事件时也能看到计数是否完整 */
      complete: boolean;
      /** @description 计数所针对的组件（请求中给出的事件组件） */
      components: components['schemas']['ComponentKey'][];
      /** @description 组件自身以及拓扑中属于它的对象（Pod、ReplicaSet 等）上的计数，按 reason、source、unit 排序 */
      counts: components['schemas']['Count'][];
      incident_id: components['schemas']['Uuid'];
      /** @description 时间窗内组件所在的节点，以及每个节点上（节点对象与该节点上的全部 Pod）的计数，按节点名排序 */
      nodes: components['schemas']['Node'][];
      /** @description 组件对象的明细，按总计数从高到低，最多 20 个 */
      objects: components['schemas']['Object'][];
      objects_truncated: boolean;
      /** @description 组件中的 HorizontalPodAutoscaler 与它伸缩的工作负载（契约 2.50.0）：counts、nodes、objects 也包含从伸缩对象展开得到的对象与节点。按 hpa、target 排序；组件里没有 HPA 时为空 */
      scale_targets: components['schemas']['ScaleTarget'][];
      window: components['schemas']['TimeWindow'];
    };
    target: {
      group: string;
      kind: string;
      /** @description 目标可以是多种类型时列出全部（例如 Deployment 与 StatefulSet）。 */
      kinds?: {
        group: string;
        kind: string;
        resource: string;
        version: string;
      }[];
      namespaced: boolean;
      resource: string;
      version: string;
    };
    /**
     * ProposalTarget
     * @description 由机器从事件与动作的目标解析规则推导，模型给出的目标必须等于推导结果
     */
    Target: {
      cluster_id: components['schemas']['ClusterId'];
      /** @description H 档审批时要输入的目标名 */
      display: string;
      kind: string;
      name: string;
      namespace: string | null;
      uid: string | null;
    };
    /** @enum {string} */
    tier: 'L' | 'H';
    TimelineEntry: {
      at: components['schemas']['Timestamp'];
      /** @description kind 为 change 时：这个变更与事件的关联分级与依据（ADR 0169）；事件没有 change_links 时省略 */
      change_link?: components['schemas']['ChangeLink'];
      /** @description 原因码，取原因码登记表 contract/reason-codes.json 中所属阶段的值（契约 2.39.0，ADR 0172）；阶段由 kind 决定（stage_a_missing → stage_a，research_* → research，remediation_attempt → remediation，notify、issue、feedback → 同名阶段，incident_state → incident）。告警、变更、卡与提议等没有原因码的条目为 null，自愈 PR 提出提议（proposed）时为 null */
      code: string | null;
      /**
       * @description claim：认领与放下（ADR 0195），text 写认领人或"放下"，ref 为认领人的主体 id；
       *     remediation_attempt：自愈 PR 对一次研判的处理结果（ADR 0170），text 写模板、结果与原因，ref 为研判的 run_id；
       *     research_concluded：研判结束并给出结论，code 为检验循环的停止原因；
       *     research_ended：研判没有结论（失败或只出阶段 A，code 为失败类型）、入队时跳过、租约过期、被取代或不进入阶段 B，ref 为 run_id（不进入阶段 B 时为空）；
       *     stage_a_missing：阶段 A 执行失败（stage_a_failed，text 带错误摘要）与补跑后仍没有报告（stage_a_missing）；
       *     notify：消息送达、编辑次数用完后的最后一次编辑、放弃投递与不推送的决定，ref 为渠道与渠道目标（不推送时为空）；
       *     issue：事件 issue 开出、跳过与失败；
       *     incident_state：事件恢复、重开、被抑制（text 带抑制的原因）与写入失败；
       *     feedback：人工反馈与隐式反馈，code 为反馈的原因码（契约 2.40.0，ADR 0174），没有原因码时为 null
       * @enum {string}
       */
      kind:
        | 'alert_firing'
        | 'alert_resolved'
        | 'change'
        | 'card_abnormal'
        | 'incident_merged'
        | 'incident_split'
        | 'stage_a'
        | 'stage_a_missing'
        | 'research_concluded'
        | 'research_ended'
        | 'remediation_attempt'
        | 'notify'
        | 'issue'
        | 'incident_state'
        | 'proposal'
        | 'execution'
        | 'feedback'
        | 'claim';
      /** @description 原因码在登记表中的级别；code 为 null 时为 null */
      level: null | components['schemas']['Level'];
      /** @description 关联对象的 id（alert_id、change_id、run_id、proposal_id 等） */
      ref: string | null;
      text: string;
      /** @description text 含告警、日志或变更来源的原文，只作为文本显示 */
      untrusted: boolean;
    };
    timestamp: string;
    /**
     * Timestamp
     * Format: date-time
     * @description RFC 3339 UTC 时间
     */
    Timestamp: string;
    /** TimeWindow */
    TimeWindow: {
      from: components['schemas']['Timestamp'];
      to: components['schemas']['Timestamp'];
    };
    ToolCall: {
      arguments: {
        [key: string]: unknown;
      };
      /** @description 开始时间 */
      at: components['schemas']['Timestamp'];
      duration_ms: number;
      error: string | null;
      limit_applied: number | null;
      /** @description 工具结果判定成的卡 */
      result_ref: null | components['schemas']['EvidenceRef'];
      result_size: number;
      seq: number;
      tool: string;
      truncated: boolean;
      window: null | components['schemas']['TimeWindow'];
    };
    TopologyCoverage: {
      components: {
        chains: string[];
        component: components['schemas']['ComponentKey'];
        /** @enum {string} */
        discovered_by: 'informer' | 'ksm_history' | 'pack' | 'user' | 'runtime';
        mapped_alerts: string[];
        type: string | null;
      }[];
      components_without_chains: components['schemas']['ComponentKey'][];
      suggestions: string[];
      topology_version: number;
      /** @description 14 天内出现过、没有映射到组件的告警名 */
      unmapped_alerts: {
        alertname: string;
        confidence: number;
        count_14d: number;
        expr: string | null;
        suggested_component: null | components['schemas']['ComponentKey'];
        suggested_role: components['schemas']['AlertRole'];
      }[];
    };
    /** @description 拓扑覆盖规则的 gitops_pr 提议（PR 在提议批准后由 gateway 开出，地址见提议的执行与事件 issue） */
    TopologyOverrideProposal: {
      /** @description 控制台的审批页 */
      approval_url: string;
      /** @description 补丁基于的 base 分支提交（gateway 的 base_head 预检核对它） */
      base_sha: string;
      branch: string;
      incident_id: components['schemas']['Uuid'];
      /** @description 关联的事件 issue；没有开启事件 issue，或 issue 暂时没能开出时为 null */
      issue_url: string | null;
      proposal_id: components['schemas']['Uuid'];
      state: components['schemas']['State'];
    };
    /** ExportedUndetermined */
    Undetermined: {
      /** @description 登记表中的原因码：研判的停止原因、研判失败的类型、入队跳过的原因，以及事件最近一个有终态记录的版本上 research、stage_a 阶段的终态记录 */
      codes: components['schemas']['Reason'][];
      /** @description 阶段 B 研判给出的无法判定的原因（模型生成） */
      undetermined_reason: string | null;
    };
    /**
     * KubeWarningUnit
     * @description 计数的单位：occurrences 为发生次数（事件的记录次数、容器因 OOM 重启的次数）；pods 为处于该状态的不同 Pod 数；seconds 为节点处于该状态的累计秒数
     * @enum {string}
     */
    Unit: 'occurrences' | 'pods' | 'seconds';
    /**
     * ModelUsage
     * @description 计量依据服务方返回的 usage
     */
    Usage: {
      cached_input_tokens: number;
      input_tokens: number;
      output_tokens: number;
      reasoning_tokens: number;
    };
    /**
     * Uuid
     * Format: uuid
     */
    Uuid: string;
    /**
     * Verdict
     * @description 证据卡的三种结论
     * @enum {string}
     */
    Verdict: 'normal' | 'abnormal' | 'undeterminable';
    /**
     * VerifyPlan
     * @description 验证计划（ADR 0146 §2.6）：start 为 merged_synced 时等管理这个文件的 Argo 应用的同步版本包含合并提交且 Healthy（GUC 另外核对 pg_settings）；为 deployed 时等发布输入的版本对应的业务提交包含修复提交。窗口开始后与基线按“星期 × 小时”匹配的时段比较
     */
    VerifyPlan: {
      /** @description 应转为正常的卡片全局 id */
      cards: string[];
      guards: components['schemas']['IndicatorRef'][];
      indicator: components['schemas']['IndicatorRef'];
      params: {
        [key: string]: number | string | boolean;
      };
      /** @description GUC：应在 pg_settings 中生效的参数 → 新值 */
      settings: {
        [key: string]: string;
      };
      /** @enum {string} */
      start: 'merged_synced' | 'deployed';
      /** @description 验证窗口；开始之前为 null */
      window: null | components['schemas']['TimeWindow'];
      within: components['schemas']['Duration'];
    };
    /** @description 通行密钥签名（WebAuthn Level 3 断言）。clientDataJSON 的 type 为 webauthn.get，challenge 为 sha256(JCS(assertion)) 原始 32 字节的 base64url；签名覆盖 authenticatorData 与 sha256(clientDataJSON) 的拼接。签名算法由 approver-keys 中该凭据的 alg 决定：EdDSA 为 64 字节 Ed25519 签名，ES256 为 DER 编码的 ECDSA 签名。type 取 webauthn；webauthn_ed25519 只能用于 alg 为 EdDSA 的凭据，用于其他凭据时拒绝（webauthn_alg_mismatch）。 */
    webauthnProof: {
      authenticator_data: components['schemas']['base64url'];
      client_data_json: components['schemas']['base64url'];
      credential_id: components['schemas']['base64url'];
      /** @description EdDSA：64 字节（86 个字符）；ES256：DER 编码的 ECDSA-Sig-Value，至多 72 字节（96 个字符）。 */
      signature: components['schemas']['base64url'];
      /** @enum {string} */
      type: 'webauthn' | 'webauthn_ed25519';
    };
  };
  responses: {
    /** @description 错误 */
    Error: {
      headers: {
        [name: string]: unknown;
      };
      content: {
        'application/json': components['schemas']['Error'];
      };
    };
  };
  parameters: {
    Csrf: string;
    /** @description 会话认证时必填；Bearer 认证时不需要 */
    CsrfOptional: string;
    GoalId: components['schemas']['Uuid'];
    /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
    IncidentRef: string;
    /** @description 只用于 Grafana 插件 token：Grafana 用户的邮箱 */
    OnBehalfOf: string;
    ProposalId: components['schemas']['Uuid'];
    RecommendationId: components['schemas']['Uuid'];
    RunId: components['schemas']['Uuid'];
    SkillName: string;
  };
  requestBodies: never;
  headers: never;
  pathItems: never;
};
export type $defs = Record<string, never>;
export interface operations {
  getHealthz: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 进程存活 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  getReadyz: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 迁移完成，可以服务 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      503: components['responses']['Error'];
    };
  };
  getAgentCost: {
    parameters: {
      query: {
        from?: string;
        group_by: 'day' | 'incident' | 'model';
        to?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 成本 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            currency: string;
            daily_budget: number | null;
            items: {
              cost: number;
              input_tokens: number;
              key: string;
              label: string;
              output_tokens: number;
              runs: number;
            }[];
          };
        };
      };
    };
  };
  getAgentHealth: {
    parameters: {
      query?: {
        window?: components['schemas']['Duration'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 记分卡 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AgentHealth'];
        };
      };
    };
  };
  lookupAlert: {
    parameters: {
      query: {
        /** @description 只在这个集群的告警中查找；不填时取全部集群中开始时间最晚的一条 */
        cluster_id?: components['schemas']['ClusterId'];
        /**
         * @description 告警的标签，每个标签一个查询参数 `l.<标签名>=<标签值>`（例如 `l.alertname=KubePodCrashLooping&l.namespace=shop`），
         *     必须有 `l.alertname`；同一个标签出现两次时返回 400。除 `l.` 参数与 cluster_id 以外的参数返回 400
         */
        labels: {
          [key: string]: string;
        };
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 查找结果 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AlertLookup'];
        };
      };
      400: components['responses']['Error'];
      401: components['responses']['Error'];
    };
  };
  listApiTokens: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description API token（只有提议权限） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ApiToken'][];
        };
      };
    };
  };
  createApiToken: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          expires_at: null | components['schemas']['Timestamp'];
          name: string;
        };
      };
    };
    responses: {
      /** @description 明文 token 只在这里返回一次 */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            api_token: components['schemas']['ApiToken'];
            token: string;
          };
        };
      };
    };
  };
  deleteApiToken: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        token_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 已删除 */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      404: components['responses']['Error'];
    };
  };
  batchApprove: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          proposal_ids: components['schemas']['Uuid'][];
        };
      };
    };
    responses: {
      /** @description 逐项结果 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            results: components['schemas']['ApprovalOutcome'][];
          };
        };
      };
      400: components['responses']['Error'];
    };
  };
  listAuditChains: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 执行链（每个集群一条）与治理链 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            /** @enum {string} */
            chain: 'execution' | 'governance';
            cluster_id: null | components['schemas']['ClusterId'];
            export_lag_seconds: number | null;
            head_hash: string | null;
            head_seq: number;
            lag_threshold_seconds: number;
            sink: {
              /** @enum {string} */
              kind: 's3' | 'minio' | 'pg';
              location: string;
              retention_days: number | null;
              worm: boolean;
            };
            verified: {
              at: null | components['schemas']['Timestamp'];
              error: string | null;
              ok: boolean;
            };
          }[];
        };
      };
    };
  };
  listAuditRecords: {
    parameters: {
      query: {
        chain: 'execution' | 'governance';
        cluster_id?: components['schemas']['ClusterId'];
        cursor?: string;
        limit?: number;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 审计记录 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            items: {
              [key: string]: unknown;
            }[];
            next_cursor: string | null;
          };
        };
      };
    };
  };
  createLinkCode: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 绑定码 */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            code: string;
            expires_at: components['schemas']['Timestamp'];
          };
        };
      };
    };
  };
  loginLocal: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          password: string;
          /** @description 本地管理员要求 TOTP 时（默认，见 listAuthProviders 的 local_admin.totp_required）必填；关闭时可以省略，提交了也不校验 */
          totp?: string;
          username: string;
        };
      };
    };
    responses: {
      /** @description 已登录 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Session'];
        };
      };
      401: components['responses']['Error'];
      423: components['responses']['Error'];
    };
  };
  logout: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 已退出 */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  oidcCallback: {
    parameters: {
      query: {
        code: string;
        state: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 设置会话后跳回 */
      302: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      400: components['responses']['Error'];
    };
  };
  startOidc: {
    parameters: {
      query?: {
        /** @description 重新认证时传 0，用于 H 档审批（5 分钟内重新认证） */
        max_age?: number;
        return_to?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 跳转到身份提供方 */
      302: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  listAuthProviders: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 登录方式 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            local_admin: {
              /** @description SSO 已验证通过，本地管理员只作为紧急入口 */
              break_glass: boolean;
              enabled: boolean;
              /** @description 登录是否要求 TOTP（identity.local_admin.totp_required）。为 false 时只凭口令登录，控制台显示"TOTP 已关闭"； H 档审批的重新认证仍要求口令加 TOTP */
              totp_required: boolean;
            };
            oidc: null | {
              display_name: string;
            };
            profile: components['schemas']['Profile'];
          };
        };
      };
    };
  };
  reauthLocal: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          password: string;
          totp: string;
        };
      };
    };
    responses: {
      /** @description 已重新认证 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Session'];
        };
      };
      401: components['responses']['Error'];
      423: components['responses']['Error'];
    };
  };
  getSession: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 当前会话 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Session'];
        };
      };
      401: components['responses']['Error'];
    };
  };
  webauthnAssertionOptions: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          proposal_id: components['schemas']['Uuid'];
        };
      };
    };
    responses: {
      /** @description PublicKeyCredentialRequestOptionsJSON */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            [key: string]: unknown;
          };
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  listBusinessDomains: {
    parameters: {
      query?: {
        cluster_id?: components['schemas']['ClusterId'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 业务领域与服务 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            items: components['schemas']['BusinessDomainStatus'][];
            /** @description 没有主服务的正在触发的事件数 */
            unassigned_firing: number;
          };
        };
      };
    };
  };
  listCatalogActions: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 动作目录 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            catalog: components['schemas']['action-catalog.schema'];
            enabled: {
              action: string;
              auto: boolean;
              cluster_id: components['schemas']['ClusterId'];
              namespaces: string[];
            }[];
          };
        };
      };
    };
  };
  listChatLinks: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 绑定 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ChatLink'][];
        };
      };
    };
  };
  deleteChatLink: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        channel: components['schemas']['Channel'];
        channel_user_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 已解除 */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      403: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  listClusters: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 集群 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Cluster'][];
        };
      };
    };
  };
  getCluster: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        cluster_id: components['schemas']['ClusterId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 集群详情 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Cluster'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  listConditions: {
    parameters: {
      query?: {
        cluster_id?: components['schemas']['ClusterId'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 当前条件 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['condition.schema'][];
        };
      };
      401: components['responses']['Error'];
    };
  };
  getEgressLedger: {
    parameters: {
      query?: {
        from?: string;
        route_id?: string;
        to?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 出境账本 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            at: components['schemas']['Timestamp'];
            bytes: number;
            categories: string[];
            in_domain: boolean;
            incident_id: components['schemas']['Uuid'];
            redaction_hits: number;
            route_id: string;
            run_id: components['schemas']['Uuid'];
          }[];
        };
      };
    };
  };
  listEvalCandidates: {
    parameters: {
      query?: {
        limit?: number;
        state?: 'pending' | 'confirmed' | 'dropped' | 'all';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 候选 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['EvalCandidate'][];
        };
      };
      403: components['responses']['Error'];
    };
  };
  confirmEvalCandidate: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        candidate_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['EvalCandidateConfirm'];
      };
    };
    responses: {
      /** @description 已确认 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['EvalCandidate'];
        };
      };
      400: components['responses']['Error'];
      403: components['responses']['Error'];
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  dropEvalCandidate: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        candidate_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          reason: string | null;
        };
      };
    };
    responses: {
      /** @description 已放弃 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['EvalCandidate'];
        };
      };
      403: components['responses']['Error'];
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  listEvalCases: {
    parameters: {
      query?: {
        cursor?: string;
        limit?: number;
        mode?: 'snapshot' | 'reconstructed';
        suite?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 用例（含被排除的材料） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            items: components['schemas']['EvalCaseSummary'][];
            next_cursor: string | null;
          };
        };
      };
    };
  };
  estimateEval: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          routes: string[];
          runs_per_case: number;
          suite: string;
        };
      };
    };
    responses: {
      /** @description 估算 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            calls: number;
            cases: number;
            cost: number;
            currency: string;
            input_tokens: number;
          };
        };
      };
    };
  };
  listEvalReports: {
    parameters: {
      query?: {
        limit?: number;
        mode?: 'snapshot' | 'reconstructed';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 成绩单（新的在前） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['eval-report.schema'][];
        };
      };
    };
  };
  getEvalReport: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        report_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 成绩单 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['eval-report.schema'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  getEvalTrend: {
    parameters: {
      query?: {
        mode?: 'snapshot' | 'reconstructed';
        suite?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 按版本的成绩趋势 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            code_sha: string;
            created_at: components['schemas']['Timestamp'];
            gate_passed: boolean | null;
            rows: {
              model: string;
              route_id: string;
              top1: components['schemas']['Ratio'];
            }[];
            version: string;
          }[];
        };
      };
    };
  };
  listEvents: {
    parameters: {
      query?: {
        /** @description 游标，形如 server:<seq>,worker:<seq>；不填时从当前位置开始 */
        after?: string;
        limit?: number;
        types?: components['schemas']['EventType'][];
        wait?: number;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 事件批次 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            cursor: string;
            events: components['schemas']['events.schema'][];
          };
          'text/event-stream': string;
        };
      };
      400: components['responses']['Error'];
    };
  };
  listFindings: {
    parameters: {
      query?: {
        cluster_id?: components['schemas']['ClusterId'];
        component?: components['schemas']['ComponentKey'];
        cursor?: string;
        domain?: components['schemas']['DomainId'];
        goal_id?: components['schemas']['Uuid'];
        limit?: number;
        status?: components['schemas']['FindingStatus'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 发现 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            items: components['schemas']['finding.schema'][];
            next_cursor: string | null;
          };
        };
      };
      400: components['responses']['Error'];
    };
  };
  getFreeze: {
    parameters: {
      query: {
        cluster_id: components['schemas']['ClusterId'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 熔断开关 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            cluster_id: components['schemas']['ClusterId'];
            configmap: string;
            frozen: boolean;
            instructions: {
              gitops_path: string;
              kubectl: string;
            };
            observed_at: components['schemas']['Timestamp'];
          };
        };
      };
    };
  };
  listGoals: {
    parameters: {
      query?: {
        cluster_id?: components['schemas']['ClusterId'];
        cursor?: string;
        domain?: components['schemas']['DomainId'];
        limit?: number;
        /** @description 只返回未结束的目标 */
        open?: boolean;
        state?: components['schemas']['GoalState'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 目标 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            items: components['schemas']['goal.schema'][];
            next_cursor: string | null;
          };
        };
      };
      400: components['responses']['Error'];
    };
  };
  createGoal: {
    parameters: {
      query?: never;
      header?: {
        /** @description 会话认证时必填；Bearer 认证时不需要 */
        'X-CSRF-Token'?: components['parameters']['CsrfOptional'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['GoalCreate'];
      };
    };
    responses: {
      /** @description 已创建并入队 */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['goal.schema'];
        };
      };
      400: components['responses']['Error'];
      403: components['responses']['Error'];
      429: components['responses']['Error'];
    };
  };
  getGoal: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        goal_id: components['parameters']['GoalId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 目标 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['goal.schema'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  cancelGoal: {
    parameters: {
      query?: never;
      header?: {
        /** @description 会话认证时必填；Bearer 认证时不需要 */
        'X-CSRF-Token'?: components['parameters']['CsrfOptional'];
      };
      path: {
        goal_id: components['parameters']['GoalId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 取消后的目标 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['goal.schema'];
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  listGoalRuns: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        goal_id: components['parameters']['GoalId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 目标的全部运行（新的在前） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['GoalRunSummary'][];
        };
      };
      404: components['responses']['Error'];
    };
  };
  getGoalRun: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        goal_id: components['parameters']['GoalId'];
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 运行明细 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            /** @description 运行输出；未结束或在基线之前失败时为 null */
            output: null | components['schemas']['optimization-output.schema'];
            summary: components['schemas']['GoalRunSummary'];
          };
        };
      };
      404: components['responses']['Error'];
    };
  };
  listIncidents: {
    parameters: {
      query?: {
        /** @description 只返回主业务领域（Incident.business_domain）与任一取值相同的事件；可以重复（契约 2.54.0，ADR 0193） */
        business_domain?: components['schemas']['BusinessDomainId'][];
        /** @description 只返回类别与任一取值相同的事件；可以重复 */
        category?: components['schemas']['IncidentCategory'][];
        cluster_id?: components['schemas']['ClusterId'];
        component?: components['schemas']['ComponentKey'];
        cursor?: string;
        disposition?: components['schemas']['Disposition'];
        /** @description 去掉主业务领域落在这些取值中的事件；没有业务领域的事件不去掉。可以重复 */
        exclude_business_domain?: components['schemas']['BusinessDomainId'][];
        /** @description 去掉类别全部落在这些取值中的事件；可以重复。unclassified 不能被排除，给出时返回 400 */
        exclude_category?: components['schemas']['AlertCategory'][];
        /** @description 去掉组件全部落在这些组件中的事件；可以重复 */
        exclude_component?: components['schemas']['ComponentKey'][];
        feedback?: 'pending' | 'given' | 'all';
        from?: string;
        limit?: number;
        /** @description 按标签、根因组件与告警名搜索 */
        q?: string;
        /** @description 只返回服务（Incident.services）与任一取值相同的事件；可以重复 */
        service?: components['schemas']['ServiceId'][];
        severity?: components['schemas']['Severity'];
        state?: 'firing' | 'resolved' | 'all';
        suppressed?: boolean;
        to?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 事件摘要 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            blind_spans: {
              cluster_id: components['schemas']['ClusterId'];
              from: components['schemas']['Timestamp'];
              /** @enum {string} */
              kind: 'ingest_silent' | 'observability_blind' | 'state_store_degraded';
              reason: string;
              /** @description 仍在持续时为 null */
              to: null | components['schemas']['Timestamp'];
            }[];
            items: components['schemas']['IncidentSummary'][];
            next_cursor: string | null;
            suppressed_count: number;
            /** @description 符合全部筛选条件的事件数，不受 cursor 与 limit 影响（契约 2.57.0）；被抑制的事件只在 suppressed=true 时计入 */
            total: number;
            /** @description 状态库一次最多取 2000 个事件；为 true 时 total 只统计了这 2000 个，实际更多 */
            total_truncated: boolean;
          };
        };
      };
      400: components['responses']['Error'];
      401: components['responses']['Error'];
    };
  };
  getIncident: {
    parameters: {
      query?: {
        /** @description 取指定版本；不填为最新版本 */
        version?: number;
      };
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 事件全文 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['incident.schema'];
        };
      };
      401: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  askIncident: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['AskRequest'];
      };
    };
    responses: {
      /** @description 既有阶段 A 报告、阶段 B 结论与候选动作的受控解释 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AskResponse'];
        };
      };
      /** @description 没有任何既有诊断，已复用人工研判队列触发一次 */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AskAccepted'];
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
      429: components['responses']['Error'];
    };
  };
  claimIncident: {
    parameters: {
      query?: never;
      header?: {
        /** @description 会话认证时必填；Bearer 认证时不需要 */
        'X-CSRF-Token'?: components['parameters']['CsrfOptional'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 当前的处理人 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Claim'];
        };
      };
      403: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  releaseIncident: {
    parameters: {
      query?: never;
      header?: {
        /** @description 会话认证时必填；Bearer 认证时不需要 */
        'X-CSRF-Token'?: components['parameters']['CsrfOptional'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 已放下 */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      403: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  getEvidenceSnapshot: {
    parameters: {
      query?: {
        run_id?: components['schemas']['Uuid'];
      };
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 证据卡结果，按异常、无法判定、正常排序 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['evidence-result.schema'][];
        };
      };
      404: components['responses']['Error'];
    };
  };
  rerunEvidence: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          refs: components['schemas']['EvidenceRef'][];
          /** @description 取这次研判声明的卡；为 null 时取最新阶段 A 报告的卡 */
          run_id: null | components['schemas']['Uuid'];
          /** @description 窗口终点，不得晚于当前时间；窗口长度沿用卡片定义 */
          window_to: components['schemas']['Timestamp'];
        };
      };
    };
    responses: {
      /** @description 重跑结果 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['evidence-result.schema'][];
        };
      };
      400: components['responses']['Error'];
      403: components['responses']['Error'];
      404: components['responses']['Error'];
      429: components['responses']['Error'];
    };
  };
  listFeedback: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 反馈（新的在前） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['feedback.schema'][];
        };
      };
    };
  };
  createFeedback: {
    parameters: {
      query?: never;
      header?: {
        /** @description 会话认证时必填；Bearer 认证时不需要 */
        'X-CSRF-Token'?: components['parameters']['CsrfOptional'];
        /** @description 只用于 Grafana 插件 token：Grafana 用户的邮箱 */
        'X-SreNautix-On-Behalf-Of'?: components['parameters']['OnBehalfOf'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['FeedbackCreate'];
      };
    };
    responses: {
      /** @description 已记录 */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['feedback.schema'];
        };
      };
      400: components['responses']['Error'];
      403: components['responses']['Error'];
    };
  };
  promoteIncidentKnowledge: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: {
      content: {
        'application/json': components['schemas']['PromoteIncidentKnowledgeRequest'];
      };
    };
    responses: {
      /** @description 同一事件与种类的未归档知识案例已存在（幂等返回） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['LearnedKnowledgeItem'];
        };
      };
      /** @description 已沉淀知识案例 */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['LearnedKnowledgeItem'];
        };
      };
      400: components['responses']['Error'];
      403: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  listResearchRuns: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 该事件的全部研判（新的在前） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ResearchRunSummary'][];
        };
      };
      404: components['responses']['Error'];
    };
  };
  requestResearch: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 已入队或与已有触发合并 */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            /** @description 与同一 (incident_id */
            merged: boolean;
            run_id: components['schemas']['Uuid'];
          };
        };
      };
      404: components['responses']['Error'];
      429: components['responses']['Error'];
    };
  };
  getStageAReport: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 阶段 A 报告 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['stage-a-report.schema'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  recomputeStageA: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 新的阶段 A 报告 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['stage-a-report.schema'];
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  getIncidentSubgraph: {
    parameters: {
      query?: {
        hops?: number;
        version?: number;
      };
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 子图 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Subgraph'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  getIncidentTimeline: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description incident_id、稳定标签或别名；标签放进路径时按 RFC 3986 编码 */
        incident_ref: components['parameters']['IncidentRef'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 按时间排列 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['TimelineEntry'][];
        };
      };
      404: components['responses']['Error'];
    };
  };
  exportIncidents: {
    parameters: {
      query: {
        /** @description 只导出主业务领域（Incident.business_domain）与任一取值相同的事件；可以重复（契约 2.54.0，ADR 0193） */
        business_domain?: components['schemas']['BusinessDomainId'][];
        /** @description 只导出类别与任一取值相同的事件；可以重复 */
        category?: components['schemas']['IncidentCategory'][];
        cluster_id?: components['schemas']['ClusterId'];
        component?: components['schemas']['ComponentKey'];
        cursor?: string;
        /** @description 去掉主业务领域落在这些取值中的事件；没有业务领域的事件不去掉。可以重复 */
        exclude_business_domain?: components['schemas']['BusinessDomainId'][];
        /** @description 去掉类别全部落在这些取值中的事件；可以重复。unclassified 不能被排除，给出时返回 400 */
        exclude_category?: components['schemas']['AlertCategory'][];
        /** @description 去掉组件全部落在这些组件中的事件；可以重复 */
        exclude_component?: components['schemas']['ComponentKey'][];
        format?: 'json' | 'ndjson' | 'md';
        from: string;
        group?: components['schemas']['GroupBy'];
        /** @description 事件可以晚于信号时间段结束的时长，默认 30m，不超过 24h */
        group_after?: string;
        /** @description 事件可以早于信号时间段开始的时长，默认 30m，不超过 24h */
        group_before?: string;
        /** @description 疑似同一根因分组的 gap（同一节点相邻信号并为一段的最大间隔），默认 30m，不超过 24h */
        group_gap?: string;
        /** @description 成组需要的最少事件数，默认 2 */
        group_min_incidents?: number;
        limit?: number;
        /** @description 只导出服务（Incident.services）与任一取值相同的事件；可以重复 */
        service?: components['schemas']['ServiceId'][];
        severity?: components['schemas']['Severity'];
        suppressed?: boolean;
        /** @description 不早于 from，与 from 相隔不超过 31 天 */
        to: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 导出结果 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['incident-export.schema'];
          'application/x-ndjson': components['schemas']['Record'];
          'text/markdown': string;
        };
      };
      400: components['responses']['Error'];
      401: components['responses']['Error'];
    };
  };
  ingestAlerts: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        source_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          [key: string]: unknown;
        };
      };
    };
    responses: {
      /** @description 已接收 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['IngestResult'];
        };
      };
      /** @description 状态库降级，已在内存中处理 */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['IngestResult'];
        };
      };
      400: components['responses']['Error'];
      401: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  listIntegrations: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 集成实例 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['IntegrationInstance'][];
        };
      };
    };
  };
  testIntegration: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        instance_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 测试结果 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            ok: boolean;
            results: {
              capability: string;
              duration_ms: number;
              error: string | null;
              ok: boolean;
            }[];
          };
        };
      };
      404: components['responses']['Error'];
    };
  };
  listKnowledge: {
    parameters: {
      query?: {
        kind?: 'incident' | 'benign';
        limit?: number;
        origin?: 'all' | 'learned' | 'pack';
        q?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 知识条目列表 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            items: components['schemas']['KnowledgeCatalogItem'][];
          };
        };
      };
    };
  };
  archiveLearnedKnowledge: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        case_id: components['schemas']['Uuid'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 已归档 */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      403: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  listModelRoutes: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 模型路由、健康状况、故障域与出境类别 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ModelRouteStatus'][];
        };
      };
    };
  };
  getOntologyGlossary: {
    parameters: {
      query?: {
        lang?: 'zh-CN' | 'en';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 运维本体词汇表 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['OntologyGlossary'];
        };
      };
      /** @description ETag 未变化 */
      304: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  getOptimizationCatalog: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 指标与领域目录 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            domains: {
              id: components['schemas']['DomainId'];
              indicators: components['schemas']['IndicatorRef'][];
              packs: string[];
              title: components['schemas']['LocalizedText'];
            }[];
            indicators: {
              definition: components['schemas']['Indicator'];
              id: components['schemas']['IndicatorRef'];
            }[];
          };
        };
      };
    };
  };
  listPacks: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 领域包与 pack.lock */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            pack_lock: components['schemas']['PackLock'];
            packs: components['schemas']['PackStatus'][];
          };
        };
      };
    };
  };
  getPause: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 软暂停状态 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PauseState'];
        };
      };
    };
  };
  setPause: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          expires_at: null | components['schemas']['Timestamp'];
          paused: boolean;
          reason: string | null;
        };
      };
    };
    responses: {
      /** @description 新的软暂停状态 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PauseState'];
        };
      };
    };
  };
  explainPermission: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          permission: components['schemas']['Permission'];
          subject: null | {
            groups: string[];
            id: string;
          };
          target: null | components['schemas']['PermissionTarget'];
          /** @enum {string|null} */
          tier: 'L' | 'H' | null;
        };
      };
    };
    responses: {
      /** @description 授权解释 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            allowed: boolean;
            entries: {
              binding: components['schemas']['RoleBinding'];
              file: string;
              grants_permission: boolean;
              reason: string;
              scope_match: boolean;
              subject_match: boolean;
              tier_ok: boolean;
            }[];
            permission: components['schemas']['Permission'];
            revision: string;
            subject: {
              groups: string[];
              id: string;
            };
            target: null | components['schemas']['PermissionTarget'];
            /** @enum {string|null} */
            tier: 'L' | 'H' | null;
          };
        };
      };
      403: components['responses']['Error'];
    };
  };
  getPolicies: {
    parameters: {
      query: {
        cluster_id: components['schemas']['ClusterId'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 从 Git 渲染出的生效策略、仓库 SHA 与漂移 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            drift: components['schemas']['Drift'];
            rendered: components['schemas']['gateway-policy.schema'];
            repo: string;
            sha: string;
          };
        };
      };
    };
  };
  simulatePolicy: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          action: string;
          cluster_id: components['schemas']['ClusterId'];
          params: {
            [key: string]: unknown;
          };
          target: {
            kind: string;
            name: string;
            namespace: string | null;
          };
        };
      };
    };
    responses: {
      /** @description 模拟结果 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            allowed: boolean;
            approvers: {
              role: string;
              subject: string;
            }[];
            auto: boolean;
            /** @enum {string|null} */
            level: 'reversible' | 'reversible_recreatable' | 'compensable' | 'irreversible' | null;
            reasons: string[];
            rules: string[];
            /** @enum {string|null} */
            tier: 'L' | 'H' | null;
          };
        };
      };
    };
  };
  listProposals: {
    parameters: {
      query?: {
        incident_id?: components['schemas']['Uuid'];
        limit?: number;
        state?: components['schemas']['State'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 提议（新的在前） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['proposal.schema'][];
        };
      };
    };
  };
  createProposal: {
    parameters: {
      query?: never;
      header?: {
        /** @description 会话认证时必填；Bearer 认证时不需要 */
        'X-CSRF-Token'?: components['parameters']['CsrfOptional'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['ProposalCreate'];
      };
    };
    responses: {
      /** @description 幂等命中，返回已有提议 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['proposal.schema'];
        };
      };
      /** @description 已创建。策略拒绝时同样返回 201，state=rejected_by_policy */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['proposal.schema'];
        };
      };
      400: components['responses']['Error'];
      403: components['responses']['Error'];
      409: components['responses']['Error'];
      429: components['responses']['Error'];
    };
  };
  getProposal: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 提议详情 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ProposalDetail'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  approveProposal: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          /** @description H 档必须等于 target.display */
          confirm_target: string | null;
          /**
           * @description 合规配置下 H 档的通行密钥断言（navigator.credentials.get 的 PublicKeyCredential JSON），
           *     挑战来自 POST /v1/auth/webauthn/assertion-options；其余情况为 null
           */
          webauthn: null | {
            [key: string]: unknown;
          };
        };
      };
    };
    responses: {
      /** @description 已签发 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            envelope: components['schemas']['approval-envelope.schema'];
            proposal: components['schemas']['proposal.schema'];
          };
        };
      };
      403: components['responses']['Error'];
      404: components['responses']['Error'];
      409: components['responses']['Error'];
      422: components['responses']['Error'];
    };
  };
  rejectProposal: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          reason: string;
        };
      };
    };
    responses: {
      /** @description 已拒绝 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['proposal.schema'];
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  undoProposal: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        proposal_id: components['parameters']['ProposalId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 撤销已排队 */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['proposal.schema'];
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  listRecommendations: {
    parameters: {
      query?: {
        cursor?: string;
        finding?: components['schemas']['Sha256'];
        goal_id?: components['schemas']['Uuid'];
        kind?: components['schemas']['RecommendationKind'];
        limit?: number;
        state?: components['schemas']['RecommendationState'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 建议 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            items: components['schemas']['recommendation.schema'][];
            next_cursor: string | null;
          };
        };
      };
      400: components['responses']['Error'];
    };
  };
  rejectRecommendation: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        recommendation_id: components['parameters']['RecommendationId'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          reason: string | null;
        };
      };
    };
    responses: {
      /** @description 更新后的建议 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['recommendation.schema'];
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  listRoleBindings: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 角色绑定 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            /** @description RoleBinding 的全部字段，加上它所在的文件 */
            bindings: {
              file: string;
              /** @enum {string} */
              max_risk_tier?: 'L' | 'H';
              role: components['schemas']['role'];
              scope: components['schemas']['scope'];
              subject: components['schemas']['subject'];
            }[];
            revision: string;
          };
        };
      };
    };
  };
  getResearchRun: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 研判全文 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ResearchRun'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  promoteEvalCase: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          /** @enum {string} */
          case_type: 'incident' | 'benign' | 'abstain';
          suite: string;
        };
      };
    };
    responses: {
      /** @description 已创建用例 */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            case_id: string;
            /** @enum {string} */
            snapshot_status: 'queued' | 'frozen';
          };
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  getResearchManifest: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 研判清单与出境清单 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['research-manifest.schema'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  getRawPrompts: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 每次模型调用的原始提示词 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            messages: {
              content: string;
              /** @enum {string} */
              role: 'system' | 'developer' | 'user' | 'assistant' | 'tool';
            }[];
            phase: string;
            seq: number;
          }[];
        };
      };
      403: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  getRedactedPrompts: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 每次模型调用的脱敏后提示词 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            messages: {
              content: string;
              /** @enum {string} */
              role: 'system' | 'developer' | 'user' | 'assistant' | 'tool';
            }[];
            phase: string;
            redaction_hits: number;
            seq: number;
          }[];
        };
      };
      404: components['responses']['Error'];
    };
  };
  search: {
    parameters: {
      query: {
        limit?: number;
        q: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 事件、组件、提议的匹配项 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            cluster_id: components['schemas']['ClusterId'];
            id: string;
            /** @enum {string} */
            kind: 'incident' | 'component' | 'proposal';
            title: string;
          }[];
        };
      };
    };
  };
  getSettings: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 设置 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Settings'];
        };
      };
    };
  };
  putSettings: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['Settings'];
      };
    };
    responses: {
      /** @description 新的设置 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Settings'];
        };
      };
      400: components['responses']['Error'];
    };
  };
  getSkillHost: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 宿主 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SkillHost'];
        };
      };
    };
  };
  getSkillRun: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: components['parameters']['RunId'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 运行明细 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            calls: components['schemas']['SkillCall'][];
            finding: null | components['schemas']['SkillFinding'];
            run: components['schemas']['skill-run.schema'];
          };
        };
      };
      404: components['responses']['Error'];
    };
  };
  listSkills: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 技能 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SkillSummary'][];
        };
      };
    };
  };
  getSkill: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        name: components['parameters']['SkillName'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 技能 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SkillSummary'];
        };
      };
      404: components['responses']['Error'];
    };
  };
  patchSkill: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        name: components['parameters']['SkillName'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['SkillPatch'];
      };
    };
    responses: {
      /** @description 修改后的技能 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SkillSummary'];
        };
      };
      400: components['responses']['Error'];
      404: components['responses']['Error'];
    };
  };
  listSkillRuns: {
    parameters: {
      query?: {
        limit?: number;
      };
      header?: never;
      path: {
        name: components['parameters']['SkillName'];
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 运行 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['skill-run.schema'][];
        };
      };
      404: components['responses']['Error'];
    };
  };
  createSkillRun: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path: {
        name: components['parameters']['SkillName'];
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['SkillRunCreate'];
      };
    };
    responses: {
      /** @description 等待中的运行 */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['skill-run.schema'];
        };
      };
      400: components['responses']['Error'];
      403: components['responses']['Error'];
      404: components['responses']['Error'];
      409: components['responses']['Error'];
    };
  };
  getTopologyCoverage: {
    parameters: {
      query: {
        cluster_id: components['schemas']['ClusterId'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 覆盖表 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['TopologyCoverage'];
        };
      };
    };
  };
  getTopologyDiff: {
    parameters: {
      query: {
        cluster_id: components['schemas']['ClusterId'];
        /** @description 拓扑版本 */
        from: number;
        to: number;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 两个版本之间的差异 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            added_edges: components['schemas']['Edge'][];
            added_nodes: components['schemas']['$defs-Node'][];
            removed_edges: components['schemas']['Edge'][];
            removed_nodes: components['schemas']['$defs-Node'][];
          };
        };
      };
    };
  };
  getClusterMap: {
    parameters: {
      query: {
        /** @description 不写时为现在 */
        at?: string;
        cluster_id: components['schemas']['ClusterId'];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 集群地图 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ClusterMap'];
        };
      };
    };
  };
  getClusterMapTimeline: {
    parameters: {
      query: {
        cluster_id: components['schemas']['ClusterId'];
        from: string;
        /** @description 不写时为现在 */
        to?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 时间轴 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ClusterMapTimeline'];
        };
      };
    };
  };
  getTopologyNeighborhood: {
    parameters: {
      query: {
        at?: string;
        cluster_id: components['schemas']['ClusterId'];
        component: components['schemas']['ComponentKey'];
        hops?: number;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 邻域图，每条边标注来源 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['Subgraph'];
        };
      };
    };
  };
  createTopologyOverridePr: {
    parameters: {
      query?: never;
      header: {
        'X-CSRF-Token': components['parameters']['Csrf'];
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': {
          alertname: string;
          cluster_id: components['schemas']['ClusterId'];
          component: components['schemas']['ComponentKey'];
          /** @description 提议绑定的事件；省略时取包含这条告警的最近一个事件 */
          incident_id?: components['schemas']['Uuid'];
          role: components['schemas']['AlertRole'];
        };
      };
    };
    responses: {
      /** @description 同一条规则的提议已经存在 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['TopologyOverrideProposal'];
        };
      };
      /** @description 已提交 gitops_pr 提议 */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['TopologyOverrideProposal'];
        };
      };
      404: components['responses']['Error'];
      409: components['responses']['Error'];
      503: components['responses']['Error'];
    };
  };
  listUsers: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 登录过的用户（最近登录在前） */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': {
            chat_links: components['schemas']['ChatLink'][];
            display_name: string;
            first_login_at: components['schemas']['Timestamp'];
            groups: string[];
            last_login_at: components['schemas']['Timestamp'];
            principal_id: string;
            provider: string;
            roles: components['schemas']['RoleBinding'][];
          }[];
        };
      };
    };
  };
}
