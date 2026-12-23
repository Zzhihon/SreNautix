import type { MetricsQueryRequest, MetricsQueryRangeRequest, MetricsQueryResult } from '@srenautix/contract';
import type { EvidenceDataSource } from '@srenautix/packs-sdk';

// 每个执行计划单独创建。瞬时和区间查询分别按完整请求合并，不跨数据源、窗口或权限复用。
export function sharePendingMetrics(source: EvidenceDataSource, signal: AbortSignal): EvidenceDataSource {
  function share<T extends MetricsQueryRequest | MetricsQueryRangeRequest>(
    read: (req: T) => Promise<MetricsQueryResult>,
  ) {
    const pending = new Map<string, Promise<MetricsQueryResult>>();
    return async (req: T): Promise<MetricsQueryResult> => {
      const key = JSON.stringify(req);
      const hit = pending.get(key);
      if (hit) {
        const start = performance.now();
        return hit.then(
          (result) => structuredClone(result),
          (err: unknown) => {
            // 共享读取失败不污染其他卡；只在等待方剩余的超时预算内独立读取。
            const remaining = req.timeout_ms - Math.ceil(performance.now() - start);
            if (signal.aborted || remaining <= 0) {
              throw err;
            }
            return read({ ...req, timeout_ms: remaining });
          },
        );
      }
      const result = read(req);
      pending.set(key, result);
      try {
        return await result;
      } finally {
        pending.delete(key);
      }
    };
  }
  return {
    ids: source.ids,
    capabilities: source.capabilities,
    metricsDialects: source.metricsDialects,
    labelProfile: source.labelProfile,
    logsProfile: source.logsProfile,
    query: share(source.query.bind(source)),
    queryRange: share(source.queryRange.bind(source)),
    metricExists: source.metricExists.bind(source),
    logsMatch: source.logsMatch.bind(source),
    logsQuery: source.logsQuery.bind(source),
    tracesSearch: source.tracesSearch.bind(source),
    ...(source.dbstats ? { dbstats: source.dbstats.bind(source) } : {}),
  };
}
