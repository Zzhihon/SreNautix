import { AppLink, useUiEnv } from '../data';
import { useI18n } from '../i18n';
import { Mono } from '../primitives/basic';
import { canvasStyles, SidePanel } from './GraphCanvas';
import { componentLabel } from './model';
import { useComponentNames } from './names';
import styles from './Subgraph.module.css';
import type { FoldGroup } from './subgraph-fold';
import type { SubData, SubNode } from './SubgraphNodes';

/** 组件侧栏：显示名与键、泳道层级、本体说明、角色、上下游、成员告警，以及打开邻域、搜索事件的链接 */
export function ComponentPanel({
  data,
  clusterId,
  alertLabel,
  onClose,
}: {
  data: Extract<SubData, { n: SubNode }>;
  clusterId?: string;
  alertLabel?: (alertId: string) => string;
  onClose: () => void;
}) {
  const { n } = data;
  const { t } = useI18n();
  const { links } = useUiEnv();
  const names = useComponentNames();
  const l = componentLabel(n.component, names);
  const topologyHref = clusterId && links.topology ? links.topology(clusterId, n.component) : null;
  const searchHref = clusterId && links.search ? links.search(n.component, clusterId) : null;
  return (
    <SidePanel title={l.name} onClose={onClose}>
      <Mono className={canvasStyles.key}>{n.component}</Mono>
      <p className={styles.panelOntology}>{data.ontologyDesc}</p>
      <dl className={canvasStyles.facts}>
        <dt>{t('subgraph.panel.layer')}</dt>
        <dd>
          {data.laneCode} · {data.laneTitle}
        </dd>
        <dt>{t('subgraph.panel.role')}</dt>
        <dd data-role={n.role}>{t(`subgraph.role.${n.role}`)}</dd>
        <dt>{t('subgraph.panel.kind')}</dt>
        <dd>{l.sub}</dd>
        <dt>{t('subgraph.panel.hops')}</dt>
        <dd>{t('subgraph.panel.hops_n', { n: n.hops })}</dd>
        {data.neighbors.upstream.length > 0 && (
          <>
            <dt>{t('subgraph.tooltip.upstream')}</dt>
            <dd>{data.neighbors.upstream.join('、')}</dd>
          </>
        )}
        {data.neighbors.downstream.length > 0 && (
          <>
            <dt>{t('subgraph.tooltip.downstream')}</dt>
            <dd>{data.neighbors.downstream.join('、')}</dd>
          </>
        )}
      </dl>
      <h4 className={canvasStyles.panelSub}>{t('subgraph.alerts', { n: n.alerts.length })}</h4>
      {n.alerts.length ? (
        <ul className={canvasStyles.alerts}>
          {n.alerts.map((a) => (
            <li key={a} title={a}>
              {alertLabel ? alertLabel(a) : a}
            </li>
          ))}
        </ul>
      ) : (
        <p className={canvasStyles.none}>{t('subgraph.panel.no_alerts')}</p>
      )}
      {(topologyHref || searchHref) && (
        <nav className={canvasStyles.panelLinks} aria-label={t('subgraph.panel.links')}>
          {topologyHref && (
            <AppLink href={topologyHref} className={canvasStyles.link}>
              {t('subgraph.panel.open_neighborhood')}
            </AppLink>
          )}
          {searchHref && (
            <AppLink href={searchHref} className={canvasStyles.link}>
              {t('subgraph.panel.search_incidents')}
            </AppLink>
          )}
        </nav>
      )}
    </SidePanel>
  );
}

/** 合并组的侧栏：成员列表（宿主有拓扑页时每个成员链接到它的邻域）与展开按钮 */
export function GroupPanel({
  group,
  clusterId,
  onExpand,
  onClose,
}: {
  group: FoldGroup;
  clusterId?: string;
  onExpand: (groupId: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { links } = useUiEnv();
  const names = useComponentNames();
  const { topology } = links;
  return (
    <SidePanel title={`${group.kind} × ${group.members.length}`} onClose={onClose}>
      <p className={canvasStyles.none}>{t('subgraph.fold_because')}</p>
      <dl className={canvasStyles.facts}>
        {group.namespace && (
          <>
            <dt>{t('subgraph.panel.namespace')}</dt>
            <dd>{group.namespace}</dd>
          </>
        )}
        <dt>{t('subgraph.panel.hops')}</dt>
        <dd>{t('subgraph.panel.hops_n', { n: group.hops })}</dd>
      </dl>
      <button type="button" className={canvasStyles.tool} onClick={() => onExpand(group.id)}>
        {t('subgraph.fold_expand')}
      </button>
      <ul className={canvasStyles.alerts}>
        {group.members.map((m) => {
          const name = componentLabel(m.component, names).name;
          return (
            <li key={m.component} title={m.component}>
              {topology && clusterId ? (
                <AppLink href={topology(clusterId, m.component)} className={canvasStyles.link}>
                  {name}
                </AppLink>
              ) : (
                name
              )}
            </li>
          );
        })}
      </ul>
    </SidePanel>
  );
}
