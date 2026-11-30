import { createHash } from 'node:crypto';
import { HttpError } from '../kernel/errors.js';
import { filePatch } from '../kernel/patch.js';
import { addOverride, type TopologyOverride } from './overrides.js';

/** 只读访问 GitHub REST API 的最小客户端接口（由 GitHubApp 满足）。 */
export interface OverrideGitHubClient {
  api<T>(method: string, path: string, body: unknown, op: string): Promise<T>;
}

/** 覆盖规则 PR 的仓库：每个集群一个文件 <dir>/<cluster_id>.yaml */
export interface OverrideRepo {
  /** owner/name */
  repo: string;
  baseBranch: string;
  dir: string;
}

/** gitops_pr 提议的参数与基准提交（ADR 0025、0108：server 只读仓库，PR 由 gateway 的 gitops_pr 开出） */
export interface OverridePlan {
  path: string;
  branch: string;
  title: string;
  body: string;
  patch: string;
  /** 补丁基于的 base 分支提交 */
  base: string;
}

const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');

function isGitHubError(e: unknown): e is Error & { status: number; op: string } {
  return (
    e instanceof Error &&
    e.name === 'GitHubError' &&
    typeof (e as { status?: unknown }).status === 'number' &&
    typeof (e as { op?: unknown }).op === 'string'
  );
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'x'
  );
}

async function readBaseAndFile(
  gh: OverrideGitHubClient,
  repo: string,
  branch: string,
  path: string,
): Promise<{ base: string; existing: string | null }> {
  const ref = await gh.api<{ object: { sha: string } }>(
    'GET',
    `/repos/${repo}/git/ref/heads/${enc(branch)}`,
    undefined,
    'get_base_ref',
  );
  const base = ref.object.sha;
  try {
    const r = await gh.api<{ type: string; content?: string; encoding?: string } | unknown[]>(
      'GET',
      `/repos/${repo}/contents/${enc(path)}?ref=${encodeURIComponent(base)}`,
      undefined,
      'get_file',
    );
    if (Array.isArray(r) || r.type !== 'file' || typeof r.content !== 'string') {
      return { base, existing: null };
    }
    return { base, existing: Buffer.from(r.content, (r.encoding ?? 'base64') as BufferEncoding).toString('utf8') };
  } catch (e) {
    if (isGitHubError(e) && e.status === 404) {
      return { base, existing: null };
    }
    throw e;
  }
}

/**
 * 为未映射的告警计划覆盖规则的 PR（DESIGN §12）：只读地取 base 分支上的 <dir>/<cluster_id>.yaml，追加规则，生成补丁。
 * - 基础分支上已有同一集群、同一告警名的规则：409；
 * - GitHub 拒绝 App 身份（未安装、私钥或 App id 不对）或不可达：503，带原因。
 * 分支名由集群、告警名与规则内容决定：同一条规则的提议幂等（ProposalService 的幂等键）。
 */
export async function planOverridePr(
  gh: OverrideGitHubClient,
  s: OverrideRepo,
  o: TopologyOverride,
  requestedBy: string,
): Promise<OverridePlan> {
  const path = `${s.dir.replace(/\/+$/, '')}/${o.cluster_id}.yaml`;
  const digest = createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 8);
  const branch = `srenautix/topology-override-${slug(o.cluster_id)}-${slug(o.alertname)}-${digest}`;
  try {
    const { base, existing } = await readBaseAndFile(gh, s.repo, s.baseBranch, path);
    const next = addOverride(existing, path, o);
    if (next === null) {
      throw new HttpError(409, 'conflict', `${path} 中已有集群 ${o.cluster_id} 告警 ${o.alertname} 的覆盖规则`);
    }
    return {
      path,
      branch,
      base,
      title: `topology: map ${o.alertname} (${o.cluster_id}) to ${o.component}`,
      body: [
        `由 SreNautix 控制台为未映射的告警生成，发起人 ${requestedBy}。`,
        '',
        `- 集群：${o.cluster_id}`,
        `- 告警：${o.alertname}`,
        `- 组件：${o.component}`,
        `- 角色：${o.role}`,
        '',
        '合并后 server 在下一次重新加载拓扑覆盖目录时生效。',
      ].join('\n'),
      patch: filePatch(path, existing, next),
    };
  } catch (e) {
    if (isGitHubError(e)) {
      const why =
        e.status === 0
          ? 'GitHub 不可达'
          : e.status === 401 || e.op === 'installation_token'
            ? 'GitHub App 身份无效或没有安装到仓库'
            : e.status === 403 || e.status === 404
              ? `GitHub App 没有仓库 ${s.repo} 的权限，或仓库、分支 ${s.baseBranch} 不存在`
              : 'GitHub 请求失败';
      throw new HttpError(503, 'unavailable', `${why}：${e.message}`);
    }
    throw e;
  }
}
