import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Tooltip } from 'radix-ui';
import type { IncidentSubgraph } from '../contract';
import { useI18n } from '../i18n';
import { usePortalContainer } from '../theme/ThemeRoot';
import { useCanvasView, viewAttrs } from './GraphCanvas';
import { componentLabel, displayComponent } from './model';
import { useComponentNames } from './names';
import styles from './Subgraph.module.css';
import type { FoldGroup } from './subgraph-fold';
import type { SwimlaneId } from './subgraph-model';

export type SubNode = IncidentSubgraph['nodes'][number];

export interface NeighborSummary {
  upstream: string[];
  downstream: string[];
}

export type LaneNodeData = {
  lane: SwimlaneId;
  code: string;
  title: string;
  count: number;
};

export type SubData =
  | {
      n: SubNode;
      group?: undefined;
      lane: SwimlaneId;
      laneCode: string;
      laneTitle: string;
      roleText: string;
      alertsText: string;
      onCriticalPath: boolean;
      hasCriticalPath: boolean;
      changed: boolean;
      ontologyTitle: string;
      ontologyDesc: string;
      neighbors: NeighborSummary;
    }
  | {
      group: FoldGroup;
      n?: undefined;
      lane: SwimlaneId;
      laneCode: string;
      laneTitle: string;
      countText: string;
      onCriticalPath: boolean;
      hasCriticalPath: boolean;
      changed: boolean;
      ontologyTitle: string;
      ontologyDesc: string;
      neighbors: NeighborSummary;
    };

export type SubgraphFlowNode = Node<SubData, 'component'> | Node<LaneNodeData, 'lane'>;

export const LANE_CODE: Record<SwimlaneId, string> = {
  L0: 'L0',
  L1: 'L1',
  L2: 'L2',
  L3: 'L3',
  external: 'EXT',
};

const SIDES = [Position.Top, Position.Bottom, Position.Left, Position.Right] as const;

export function LaneBandNode({ data }: NodeProps<Node<LaneNodeData, 'lane'>>) {
  return (
    <div className={styles.lane} data-lane={data.lane} aria-hidden="true">
      <div className={styles.laneHeader}>
        <div className={styles.laneCode}>
          <span>{data.code}</span>
          <span className={styles.laneCount}>{data.count}</span>
        </div>
        <div className={styles.laneTitle}>{data.title}</div>
      </div>
    </div>
  );
}

function summarizeList(items: readonly string[]): string {
  if (items.length <= 3) {
    return items.join('、');
  }
  return `${items.slice(0, 3).join('、')} +${items.length - 3}`;
}

export function ComponentNode({ id, data }: NodeProps<Node<SubData, 'component'>>) {
  const { t } = useI18n();
  const names = useComponentNames();
  const view = useCanvasView();
  const container = usePortalContainer();
  const l = data.group
    ? { name: data.group.kind, sub: [data.countText, data.group.namespace].filter(Boolean).join(' · '), title: '' }
    : { ...componentLabel(data.n.component, names), title: displayComponent(data.n.component) };

  const pathDim = data.hasCriticalPath && !data.onCriticalPath && view.lit === null;
  const roleTone = data.group
    ? undefined
    : data.n.role === 'root'
      ? 'bad'
      : data.n.role === 'candidate'
        ? 'warn'
        : data.n.role === 'member'
          ? 'info'
          : data.n.alerts.length === 0
            ? 'ok'
            : 'bad';

  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <div
          className={styles.node}
          data-role={data.group ? 'neighbor' : data.n.role}
          data-lane={data.lane}
          data-substrate={!data.group && data.n.kind === 'Node' ? '' : undefined}
          data-fold={data.group ? '' : undefined}
          data-critical-path={data.onCriticalPath ? '' : undefined}
          data-path-dim={pathDim ? '' : undefined}
          {...viewAttrs(view, id)}
        >
          {SIDES.map((side) => (
            <Handle key={`t${side}`} id={`t${side}`} type="target" position={side} className={styles.handle} />
          ))}
          <div className={styles.headRow}>
            <div className={styles.name} title={l.title || undefined}>
              {l.name}
            </div>
            <span className={styles.layerTag}>{data.laneCode}</span>
          </div>
          <div className={styles.capsules}>
            {data.group ? (
              <span className={styles.capsule}>{data.countText}</span>
            ) : (
              <>
                <span className={styles.capsule} data-tone={roleTone}>
                  {data.n.role === 'neighbor' && data.n.alerts.length === 0
                    ? t('subgraph.capsule.healthy')
                    : data.roleText}
                </span>
                {data.n.alerts.length > 0 && (
                  <span className={styles.capsule} data-tone="bad">
                    {data.alertsText}
                  </span>
                )}
                {data.changed && (
                  <span className={styles.capsule} data-tone="warn">
                    ◆ {t('subgraph.capsule.changed')}
                  </span>
                )}
              </>
            )}
          </div>
          <div className={styles.sub}>{l.sub}</div>
          {SIDES.map((side) => (
            <Handle key={`s${side}`} id={`s${side}`} type="source" position={side} className={styles.handle} />
          ))}
        </div>
      </Tooltip.Trigger>
      <Tooltip.Portal container={container}>
        <Tooltip.Content className={styles.ontologyTip} side="right" sideOffset={10} collisionPadding={12}>
          <div className={styles.tipHead}>
            <span className={styles.tipTitle}>{data.ontologyTitle}</span>
            <span className={styles.tipBadge}>
              {data.laneCode} · {data.laneTitle}
            </span>
            {!data.group && <span className={styles.tipBadge}>{data.roleText}</span>}
          </div>
          <p className={styles.tipDesc}>{data.ontologyDesc}</p>
          {(data.neighbors.upstream.length > 0 || data.neighbors.downstream.length > 0) && (
            <div className={styles.tipRel}>
              {data.neighbors.upstream.length > 0 && (
                <span>
                  {t('subgraph.tooltip.upstream')}: {summarizeList(data.neighbors.upstream)}
                </span>
              )}
              {data.neighbors.downstream.length > 0 && (
                <span>
                  {t('subgraph.tooltip.downstream')}: {summarizeList(data.neighbors.downstream)}
                </span>
              )}
            </div>
          )}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export const subgraphNodeTypes = { component: ComponentNode, lane: LaneBandNode };
