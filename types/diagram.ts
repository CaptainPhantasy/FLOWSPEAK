import { Node, Edge } from 'reactflow';

export type NodeColorKey = 'slate' | 'cobalt' | 'emerald' | 'amber' | 'rose' | 'indigo';

export type NodeRole = 'process' | 'trigger' | 'decision' | 'service' | 'data';

export type LayoutDirection = 'TB' | 'LR' | 'BT' | 'RL';

export type LayoutDensity = 'compact' | 'balanced' | 'spacious';

export type WorkspaceMode = 'interactive' | 'code';

export interface CustomNodeData {
  label: string;
  subtitle?: string;
  color?: NodeColorKey;
  role?: NodeRole;
  onExpand?: (nodeId: string) => void;
  onInlineLabelChange?: (nodeId: string, label: string) => void;
}

export interface NodeColorConfig {
  key: NodeColorKey;
  name: string;
  swatch: string;
  bg: string;
  border: string;
  selectedBorder: string;
  selectedRing: string;
  text: string;
  subtext: string;
  accentDot: string;
  minimapFill: string;
  minimapStroke: string;
}

export const NODE_COLORS: Record<NodeColorKey, NodeColorConfig> = {
  slate: {
    key: 'slate',
    name: 'Graphite',
    swatch: '#475569',
    bg: '#FFFFFF',
    border: '#CBD5E1',
    selectedBorder: '#2563EB',
    selectedRing: 'rgba(37, 99, 235, 0.18)',
    text: '#0F172A',
    subtext: '#64748B',
    accentDot: '#64748B',
    minimapFill: '#F1F5F9',
    minimapStroke: '#94A3B8',
  },
  cobalt: {
    key: 'cobalt',
    name: 'Cobalt',
    swatch: '#2563EB',
    bg: '#EFF6FF',
    border: '#93C5FD',
    selectedBorder: '#1D4ED8',
    selectedRing: 'rgba(37, 99, 235, 0.22)',
    text: '#1E3A8A',
    subtext: '#3B82F6',
    accentDot: '#2563EB',
    minimapFill: '#DBEAFE',
    minimapStroke: '#3B82F6',
  },
  emerald: {
    key: 'emerald',
    name: 'Emerald',
    swatch: '#059669',
    bg: '#ECFDF5',
    border: '#6EE7B7',
    selectedBorder: '#047857',
    selectedRing: 'rgba(5, 150, 105, 0.22)',
    text: '#064E3B',
    subtext: '#059669',
    accentDot: '#10B981',
    minimapFill: '#D1FAE5',
    minimapStroke: '#10B981',
  },
  amber: {
    key: 'amber',
    name: 'Amber',
    swatch: '#D97706',
    bg: '#FFFBEB',
    border: '#FCD34D',
    selectedBorder: '#B45309',
    selectedRing: 'rgba(217, 119, 6, 0.22)',
    text: '#78350F',
    subtext: '#B45309',
    accentDot: '#F59E0B',
    minimapFill: '#FEF3C7',
    minimapStroke: '#F59E0B',
  },
  rose: {
    key: 'rose',
    name: 'Crimson',
    swatch: '#E11D48',
    bg: '#FFF1F2',
    border: '#FDA4AF',
    selectedBorder: '#BE123C',
    selectedRing: 'rgba(225, 29, 72, 0.22)',
    text: '#881337',
    subtext: '#E11D48',
    accentDot: '#F43F5E',
    minimapFill: '#FFE4E6',
    minimapStroke: '#F43F5E',
  },
  indigo: {
    key: 'indigo',
    name: 'Indigo',
    swatch: '#4F46E5',
    bg: '#EEF2FF',
    border: '#A5B4FC',
    selectedBorder: '#4338CA',
    selectedRing: 'rgba(79, 70, 229, 0.22)',
    text: '#312E81',
    subtext: '#4F46E5',
    accentDot: '#6366F1',
    minimapFill: '#E0E7FF',
    minimapStroke: '#6366F1',
  },
};

export const NODE_COLOR_LIST: NodeColorConfig[] = Object.values(NODE_COLORS);

export const NODE_ROLE_LABELS: Record<NodeRole, string> = {
  process: 'Step',
  trigger: 'Entry',
  decision: 'Branch',
  service: 'Service',
  data: 'Store',
};

export interface SerializedNode {
  id: string;
  label: string;
  subtitle?: string;
  color?: NodeColorKey;
  role?: NodeRole;
  position?: { x: number; y: number };
}

export interface SerializedEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface DiagramProject {
  id: string;
  title: string;
  updatedAt: number;
  direction: LayoutDirection;
  prompt: string;
  mermaidCode: string;
  nodes: SerializedNode[];
  edges: SerializedEdge[];
}

export interface DiagramTemplate {
  id: string;
  title: string;
  category: string;
  summary: string;
  direction: LayoutDirection;
  nodes: SerializedNode[];
  edges: SerializedEdge[];
  mermaidCode: string;
}

export const STARTER_TEMPLATES: DiagramTemplate[] = [
  {
    id: 'tpl-saas-auth',
    title: 'Zero-Trust Auth & Billing Pipeline',
    category: 'Platform Architecture',
    summary: 'End-to-end session verification, SSO federation, subscription entitlement checks, and audit logging.',
    direction: 'TB',
    nodes: [
      { id: 'n1', label: 'Client Sign-In Request', subtitle: 'Web / Mobile SDK', role: 'trigger', color: 'cobalt' },
      { id: 'n2', label: 'Edge Rate Limiter & WAF', subtitle: 'Cloudflare Worker', role: 'service', color: 'slate' },
      { id: 'n3', label: 'Verify Identity Provider', subtitle: 'OAuth 2.1 / Passkey', role: 'decision', color: 'amber' },
      { id: 'n4', label: 'Issue Short-Lived JWT', subtitle: '15m Access + Refresh', role: 'process', color: 'emerald' },
      { id: 'n5', label: 'Challenge MFA Step-Up', subtitle: 'TOTP / Hardware Key', role: 'process', color: 'rose' },
      { id: 'n6', label: 'Entitlement & Plan Gate', subtitle: 'Stripe Webhook Sync', role: 'service', color: 'indigo' },
      { id: 'n7', label: 'Audit Trail Ledger', subtitle: 'Append-Only Postgres', role: 'data', color: 'slate' },
    ],
    edges: [
      { id: 'e1-2', source: 'n1', target: 'n2', label: 'HTTPS' },
      { id: 'e2-3', source: 'n2', target: 'n3', label: 'Allowed' },
      { id: 'e3-4', source: 'n3', target: 'n4', label: 'Trusted' },
      { id: 'e3-5', source: 'n3', target: 'n5', label: 'New Device' },
      { id: 'e5-4', source: 'n5', target: 'n4', label: 'Verified' },
      { id: 'e4-6', source: 'n4', target: 'n6', label: 'Session' },
      { id: 'e4-7', source: 'n4', target: 'n7', label: 'Log Event' },
    ],
    mermaidCode: `graph TD
    A[Client Sign-In Request] -->|HTTPS| B[Edge Rate Limiter & WAF]
    B -->|Allowed| C{Verify Identity Provider}
    C -->|Trusted| D[Issue Short-Lived JWT]
    C -->|New Device| E[Challenge MFA Step-Up]
    E -->|Verified| D
    D -->|Session| F[Entitlement & Plan Gate]
    D -->|Log Event| G[(Audit Trail Ledger)]`,
  },
  {
    id: 'tpl-chrome-native',
    title: 'Chrome NativeMessagingHosts Architecture',
    category: 'Systems Engineering',
    summary: 'Five Chrome extensions routing stdio payloads through JSON manifests to native hosts and local backends.',
    direction: 'LR',
    nodes: [
      { id: 'ext_claude', label: 'Claude Browser Extension', subtitle: 'Chrome Runtime', role: 'trigger', color: 'cobalt' },
      { id: 'ext_code', label: 'Claude Code Extension', subtitle: 'Chrome Runtime', role: 'trigger', color: 'cobalt' },
      { id: 'ext_floyd', label: 'Floyd Chrome Extension', subtitle: 'Chrome Runtime', role: 'trigger', color: 'cobalt' },
      { id: 'ext_tty', label: 'Floyd TTY Bridge Ext', subtitle: 'Chrome Runtime', role: 'trigger', color: 'cobalt' },
      { id: 'ext_legacy', label: 'Legacy Bridge Extension', subtitle: 'Chrome Runtime', role: 'trigger', color: 'cobalt' },

      { id: 'man_claude', label: 'Claude Manifest JSON', subtitle: 'NativeMessagingHosts', role: 'data', color: 'amber' },
      { id: 'man_code', label: 'Claude Code Manifest JSON', subtitle: 'NativeMessagingHosts', role: 'data', color: 'amber' },
      { id: 'man_floyd', label: 'Floyd Manifest JSON', subtitle: 'NativeMessagingHosts', role: 'data', color: 'amber' },
      { id: 'man_tty', label: 'Floyd TTY Manifest JSON', subtitle: 'NativeMessagingHosts', role: 'data', color: 'amber' },
      { id: 'man_legacy', label: 'Legacy Manifest JSON', subtitle: 'NativeMessagingHosts', role: 'data', color: 'amber' },

      { id: 'host_claude', label: 'chrome-native-host', subtitle: 'Claude.app bundle', role: 'service', color: 'emerald' },
      { id: 'host_code', label: 'chrome-native-host', subtitle: '.claude/chrome/', role: 'service', color: 'emerald' },
      { id: 'host_floyd', label: 'floyd-chrome-host.js', subtitle: 'External storage', role: 'service', color: 'emerald' },
      { id: 'host_tty', label: 'floyd_native_wrapper.sh', subtitle: 'Wraps native_host.py', role: 'service', color: 'emerald' },
      { id: 'host_legacy', label: 'debug-wrapper.sh', subtitle: 'External storage', role: 'service', color: 'emerald' },

      { id: 'back_claude', label: 'Claude Desktop App', subtitle: 'Local IPC', role: 'process', color: 'indigo' },
      { id: 'back_code', label: 'Claude Code CLI', subtitle: 'Terminal Daemon', role: 'process', color: 'indigo' },
      { id: 'back_floyd', label: 'Floyd CLI', subtitle: 'Node Runtime', role: 'process', color: 'indigo' },
      { id: 'back_tty', label: 'Floyd TTY Bridge', subtitle: 'PTY Session Host', role: 'process', color: 'indigo' },
      { id: 'back_legacy', label: 'Legacy MCP Bridge', subtitle: 'JSON-RPC Server', role: 'process', color: 'indigo' },

      { id: 'infra_db', label: '.floyd/floyd.db', subtitle: 'SQLite State Store', role: 'data', color: 'slate' },
      { id: 'infra_log', label: '.floyd/floyd.log', subtitle: 'Structured Logs', role: 'data', color: 'slate' },
    ],
    edges: [
      { id: 'e_c1', source: 'ext_claude', target: 'man_claude', label: 'stdio' },
      { id: 'e_c2', source: 'man_claude', target: 'host_claude', label: 'path' },
      { id: 'e_c3', source: 'host_claude', target: 'back_claude' },

      { id: 'e_cc1', source: 'ext_code', target: 'man_code', label: 'stdio' },
      { id: 'e_cc2', source: 'man_code', target: 'host_code', label: 'path' },
      { id: 'e_cc3', source: 'host_code', target: 'back_code' },

      { id: 'e_f1', source: 'ext_floyd', target: 'man_floyd', label: 'stdio' },
      { id: 'e_f2', source: 'man_floyd', target: 'host_floyd', label: 'path' },
      { id: 'e_f3', source: 'host_floyd', target: 'back_floyd' },

      { id: 'e_t1', source: 'ext_tty', target: 'man_tty', label: 'stdio' },
      { id: 'e_t2', source: 'man_tty', target: 'host_tty', label: 'path' },
      { id: 'e_t3', source: 'host_tty', target: 'back_tty' },
      { id: 'e_t4', source: 'host_tty', target: 'infra_db', label: 'state' },
      { id: 'e_t5', source: 'host_tty', target: 'infra_log', label: 'logs' },

      { id: 'e_l1', source: 'ext_legacy', target: 'man_legacy', label: 'stdio' },
      { id: 'e_l2', source: 'man_legacy', target: 'host_legacy', label: 'path' },
      { id: 'e_l3', source: 'host_legacy', target: 'back_legacy' },
    ],
    mermaidCode: `graph LR
    CBE[Claude Browser Extension] -->|stdio| M_CBE[Claude Manifest] --> H_CBE[chrome-native-host in Claude.app] --> B_CBE[Claude Desktop App]
    CCBE[Claude Code Extension] -->|stdio| M_CCBE[Claude Code Manifest] --> H_CCBE[chrome-native-host in .claude/chrome/] --> B_CCBE[Claude Code CLI]
    FCE[Floyd Chrome Extension] -->|stdio| M_FCE[Floyd Manifest] --> H_FCE[floyd-chrome-host.js] --> B_FCE[Floyd CLI]
    FTBE[Floyd TTY Bridge Ext] -->|stdio| M_FTBE[Floyd TTY Manifest] --> H_FTBE[floyd_native_wrapper.sh / native_host.py] --> B_FTBE[Floyd TTY Bridge]
    H_FTBE --> DB[(.floyd/floyd.db)]
    H_FTBE --> LOG[.floyd/floyd.log]
    LBE[Legacy Bridge Extension] -->|stdio| M_LBE[Legacy Manifest] --> H_LBE[debug-wrapper.sh] --> B_LBE[Legacy MCP Bridge]`,
  },
  {
    id: 'tpl-event-mesh',
    title: 'Real-Time Event Ingestion Mesh',
    category: 'Data Infrastructure',
    summary: 'High-throughput webhook intake with schema validation, Kafka partitioning, and dead-letter recovery.',
    direction: 'LR',
    nodes: [
      { id: 'ev1', label: 'Webhook Gateway', subtitle: 'Signature Verify', role: 'trigger', color: 'cobalt' },
      { id: 'ev2', label: 'Schema Validator', subtitle: 'Protobuf / JSON', role: 'decision', color: 'amber' },
      { id: 'ev3', label: 'Kafka Event Bus', subtitle: '12 Partitions', role: 'service', color: 'indigo' },
      { id: 'ev4', label: 'Dead-Letter Queue', subtitle: 'Retry w/ Backoff', role: 'data', color: 'rose' },
      { id: 'ev5', label: 'Stream Aggregator', subtitle: 'Flink Windowing', role: 'process', color: 'emerald' },
      { id: 'ev6', label: 'ClickHouse Warehouse', subtitle: 'Analytics OLAP', role: 'data', color: 'slate' },
    ],
    edges: [
      { id: 'ee1', source: 'ev1', target: 'ev2', label: 'POST' },
      { id: 'ee2', source: 'ev2', target: 'ev3', label: 'Valid' },
      { id: 'ee3', source: 'ev2', target: 'ev4', label: 'Malformed' },
      { id: 'ee4', source: 'ev3', target: 'ev5', label: 'Stream' },
      { id: 'ee5', source: 'ev5', target: 'ev6', label: 'Batch Write' },
    ],
    mermaidCode: `graph LR
    A[Webhook Gateway] -->|POST| B{Schema Validator}
    B -->|Valid| C[Kafka Event Bus]
    B -->|Malformed| D[Dead-Letter Queue]
    C -->|Stream| E[Stream Aggregator]
    E -->|Batch Write| F[(ClickHouse Warehouse)]`,
  },
  {
    id: 'tpl-incident',
    title: 'Production Incident Response',
    category: 'Site Reliability',
    summary: 'Automated paging, severity triage, mitigation runbook execution, and blameless postmortem workflow.',
    direction: 'TB',
    nodes: [
      { id: 'ir1', label: 'SLO Burn Alert Triggered', subtitle: 'Datadog / Prometheus', role: 'trigger', color: 'rose' },
      { id: 'ir2', label: 'Page On-Call Commander', subtitle: 'PagerDuty Escalation', role: 'service', color: 'amber' },
      { id: 'ir3', label: 'Customer Impact Confirmed?', subtitle: 'Triage < 5 min', role: 'decision', color: 'amber' },
      { id: 'ir4', label: 'Declare SEV-1 War Room', subtitle: 'Status Page + Bridge', role: 'process', color: 'rose' },
      { id: 'ir5', label: 'Auto-Rollback Canary', subtitle: 'ArgoCD Sync Prev', role: 'service', color: 'cobalt' },
      { id: 'ir6', label: 'Verify Metrics Stabilized', subtitle: 'Error Rate < 0.1%', role: 'process', color: 'emerald' },
      { id: 'ir7', label: 'Publish Postmortem RCA', subtitle: 'Action Items Tracked', role: 'data', color: 'indigo' },
    ],
    edges: [
      { id: 'ie1', source: 'ir1', target: 'ir2' },
      { id: 'ie2', source: 'ir2', target: 'ir3' },
      { id: 'ie3', source: 'ir3', target: 'ir4', label: 'Yes (SEV-1)' },
      { id: 'ie4', source: 'ir3', target: 'ir5', label: 'Isolated' },
      { id: 'ie5', source: 'ir4', target: 'ir5', label: 'Mitigate' },
      { id: 'ie6', source: 'ir5', target: 'ir6' },
      { id: 'ie7', source: 'ir6', target: 'ir7', label: 'Resolved' },
    ],
    mermaidCode: `graph TD
    A[SLO Burn Alert Triggered] --> B[Page On-Call Commander]
    B --> C{Customer Impact Confirmed?}
    C -->|Yes SEV-1| D[Declare SEV-1 War Room]
    C -->|Isolated| E[Auto-Rollback Canary]
    D -->|Mitigate| E
    E --> F[Verify Metrics Stabilized]
    F -->|Resolved| G[Publish Postmortem RCA]`,
  },
];

export const serializeNodes = (nodes: Node<CustomNodeData>[]): SerializedNode[] =>
  nodes.map((n) => ({
    id: n.id,
    label: n.data?.label || 'Untitled',
    subtitle: n.data?.subtitle,
    color: n.data?.color || 'slate',
    role: n.data?.role || 'process',
    position: n.position,
  }));

export const serializeEdges = (edges: Edge[]): SerializedEdge[] =>
  edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: typeof e.label === 'string' ? e.label : undefined,
  }));
