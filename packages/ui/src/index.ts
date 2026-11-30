export { DEFAULT_TOKENS, SERIES_SLOTS, TOKEN_NAMES, cssVariables, tokenVar } from './theme/tokens';
export type { ColorScheme, DesignTokens, Token } from './theme/tokens';
export { ThemeRoot, usePortalContainer } from './theme/ThemeRoot';

export { I18nProvider, LOCALES, UI_MESSAGES, createI18n, setMissingMessageReporter, useI18n } from './i18n';
export type { Formatters, I18n, Locale, MessageValues, Messages, MissingMessage } from './i18n';

export { ApiError } from './port';
export { createHubClientFor, createHubPort, unwrapHub, unwrapHubVoid } from './hubPort';
export type { HubOutcome, HubPortOptions } from './hubPort';
export { DEFAULT_REQUEST_GUARD, RequestGuard, type RequestGuardOptions } from './requestGuard';
export type { ActionPort, DataPort, IncidentQuery, ProposalQuery, WebAuthnAssertion } from './port';
export * from './contract';
export {
  AppLink,
  UiEnvProvider,
  invalidationKeys,
  qk,
  useConditions,
  useCreateFeedback,
  useFeedback,
  useIncident,
  useIncidents,
  useOntologyGlossary,
  usePromoteIncidentKnowledge,
  createInvalidator,
  retryDelay,
  shouldRetry,
  useManifest,
  useProposal,
  useProposals,
  useRerunEvidence,
  useRun,
  useRuns,
  useStageA,
  useEvidence,
  useTimeline,
  useSubgraph,
  useUiEnv,
} from './data';
export type { Capabilities, IncidentTab, LinkProps, Links, UiEnv } from './data';

export { STATUS, Status, StatusIcon, StatusPill } from './primitives/Status';
export type { StatusDef, StatusDomain, StatusValue, Tone } from './primitives/Status';
export { Button, ErrorBox, KeyValue, Loading, Mono, PageHeader, Panel, Stat, Toolbar } from './primitives/basic';
export type { ButtonVariant } from './primitives/basic';
export { EmptyState } from './primitives/EmptyState';
export type { EmptyKind } from './primitives/EmptyState';
export { Collapsible, Sheet, Tabs, Tip, Truncate } from './primitives/overlays';
export type { TabDef } from './primitives/overlays';
export { Segmented, SelectField, TextAreaField, TextField } from './primitives/form';
export { DataTable } from './primitives/DataTable';
export { ErrorBoundary, setRenderErrorReporter } from './primitives/ErrorBoundary';
export type { RenderError } from './primitives/ErrorBoundary';
export type { ColumnDef } from './primitives/DataTable';
export { Chart, gaps } from './primitives/Chart';
export type { ChartBand, ChartMark, Series } from './primitives/Chart';

export * from './domain/model';
export { ConditionStrip, CONDITION_SEVERITY, PROPOSE_ONLY, activeConditions } from './domain/ConditionStrip';
export { IncidentRow } from './domain/IncidentRow';
export { EvidenceCard, EvidenceList } from './domain/EvidenceCard';
export * from './domain/evidence-chain';
export { EvidenceNavProvider, EvidenceRefChip, evidenceAnchor, evidenceTitle } from './domain/evidence-nav';
export type { EvidenceNav } from './domain/evidence-nav';
export { HypothesisList } from './domain/HypothesisList';
export { TimelineLane } from './domain/TimelineLane';
export { FeedbackControl } from './domain/FeedbackControl';
export { PromoteCaseButton, defaultKnowledgeDraft } from './domain/PromoteCaseButton';
export { lookupConcept, lookupEvidenceOntology, lookupNodeOntology } from './domain/ontology';
export type { ConceptMatch, EvidenceOntologyInfo, NodeOntologyInfo, SwimlaneLayer } from './domain/ontology';
export { VerdictHeader, affectingConditions } from './domain/VerdictHeader';
export { ApprovalSheet } from './domain/ApprovalSheet';
export type { PasskeyHook, ReauthHook } from './domain/ApprovalSheet';
export { RunTrace, waterfall } from './domain/RunTrace';
export type { Bar, BarKind } from './domain/RunTrace';
export { Subgraph, layoutSubgraph } from './domain/Subgraph';
export {
  SUBGRAPH_EDGE_LEVELS,
  SWIMLANE_METRICS,
  SWIMLANE_ORDER,
  classifySwimlane,
  computeCriticalCausalPath,
  criticalEdgeKey,
  defaultSubgraphLevel,
  filterSubgraph,
  layoutSwimlanes,
  subgraphEdgeKind,
  subgraphEdgeLevel,
} from './domain/subgraph-model';
export type {
  CriticalCausalPath,
  FilteredSubgraph,
  SubgraphEdgeKind,
  SubgraphEdgeLevel,
  SubgraphLayoutMode,
  SwimlaneBand,
  SwimlaneId,
  SwimlaneLayoutItem,
  SwimlaneLayoutResult,
} from './domain/subgraph-model';
export { ClusterMap } from './domain/ClusterMap';
export { MapReplay, REPLAY_STEP_MS, replayStepMs } from './domain/MapReplay';

export { InboxView, DEFAULT_INBOX_FILTERS, BAND_MS } from './views/InboxView';
export type { InboxFilters } from './views/InboxView';
export { IncidentView } from './views/IncidentView';
export { RunView } from './views/RunView';
export { ApprovalView } from './views/ApprovalView';
