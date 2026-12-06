import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
  useImperativeHandle,
  forwardRef,
} from 'react';
import dagre from 'dagre';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { Node, Edge, Position, MarkerType } from 'reactflow';
import {
  Sparkles,
  AlertCircle,
  Wand2,
  RefreshCw,
  Settings,
  Plus,
  Undo2,
  Redo2,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowDownUp,
  ArrowLeftRight,
  Maximize2,
  Copy,
  Trash2,
  FileImage,
  FileJson,
  LayoutTemplate,
  X,
  Check,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import MermaidRenderer from './MermaidRenderer';
import AudioRecorder from './AudioRecorder';
import {
  InteractiveGraph,
  InteractiveGraphHandle,
  GraphSyncPayload,
} from './InteractiveGraph';
import CommandPalette from './CommandPalette';
import AiProviderSettings from './AiProviderSettings';
import {
  generateGraphData,
  generateDiagramCode,
  expandNode,
} from '../services/aiService';
import {
  CustomNodeData,
  DiagramProject,
  DiagramTemplate,
  LayoutDensity,
  LayoutDirection,
  NODE_COLOR_LIST,
  NODE_ROLE_LABELS,
  NodeColorKey,
  NodeRole,
  STARTER_TEMPLATES,
  WorkspaceMode,
  SerializedEdge,
  SerializedNode,
  serializeEdges,
  serializeNodes,
} from '../types/diagram';

const PROJECTS_STORAGE_KEY = 'flowspeak_workspace_v2';
const LEGACY_STORAGE_KEY = 'flowspeak_project_v1';
const SETTINGS_STORAGE_KEY = 'flowspeak_instructions_v2';

export interface DiagramEditorHandle {
  openTemplates: () => void;
  openCommandPalette: () => void;
  exportDiagram: (format: 'png' | 'pdf', scale?: number) => Promise<void>;
  exportJSON: () => void;
  setMode: (mode: WorkspaceMode) => void;
}

interface DiagramEditorProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  onExportStateChange?: (isExporting: boolean) => void;
  onProjectTitleChange?: (title: string) => void;
}

// --- Dagre Hierarchical Layout Engine (Integrated in DiagramEditor) ---
const DENSITY_SPACING: Record<
  LayoutDensity,
  { ranksep: number; nodesep: number; edgesep: number }
> = {
  compact: { ranksep: 64, nodesep: 42, edgesep: 28 },
  balanced: { ranksep: 92, nodesep: 64, edgesep: 40 },
  spacious: { ranksep: 128, nodesep: 92, edgesep: 56 },
};

export function computeDagreHierarchicalLayout(
  nodes: Node<CustomNodeData>[],
  edges: Edge[],
  direction: LayoutDirection = 'TB',
  density: LayoutDensity = 'balanced'
): { nodes: Node<CustomNodeData>[]; edges: Edge[] } {
  if (nodes.length === 0) return { nodes: [], edges: [] };

  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  const spacing = DENSITY_SPACING[density];
  dagreGraph.setGraph({
    rankdir: direction,
    ranksep: spacing.ranksep,
    nodesep: spacing.nodesep,
    edgesep: spacing.edgesep,
    marginx: 32,
    marginy: 32,
  });

  const isHorizontal = direction === 'LR' || direction === 'RL';
  const isReversed = direction === 'BT' || direction === 'RL';

  const targetPosition = isHorizontal
    ? isReversed
      ? Position.Right
      : Position.Left
    : isReversed
    ? Position.Bottom
    : Position.Top;

  const sourcePosition = isHorizontal
    ? isReversed
      ? Position.Left
      : Position.Right
    : isReversed
    ? Position.Top
    : Position.Bottom;

  nodes.forEach((node) => {
    const label = node.data?.label || '';
    const subtitle = node.data?.subtitle || '';
    const maxChars = Math.max(label.length, subtitle.length * 0.85);
    const width = Math.min(268, Math.max(204, Math.round(maxChars * 7.8 + 40)));
    const labelLines = Math.max(1, Math.ceil(label.length / 24));
    const subtitleLines = subtitle ? Math.max(1, Math.ceil(subtitle.length / 28)) : 0;
    const height = Math.max(76, 36 + labelLines * 20 + subtitleLines * 17);

    dagreGraph.setNode(node.id, { width, height });
  });

  edges.forEach((edge) => {
    if (dagreGraph.hasNode(edge.source) && dagreGraph.hasNode(edge.target)) {
      dagreGraph.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(dagreGraph);

  const layoutedNodes: Node<CustomNodeData>[] = nodes.map((node) => {
    const pos = dagreGraph.node(node.id);
    return {
      ...node,
      type: 'custom',
      targetPosition,
      sourcePosition,
      position: {
        x: Math.round(pos.x - pos.width / 2),
        y: Math.round(pos.y - pos.height / 2),
      },
    };
  });

  const layoutedEdges: Edge[] = edges.map((edge) => ({
    ...edge,
    type: 'smoothstep',
    animated: false,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
      color: '#94a3b8',
    },
  }));

  return { nodes: layoutedNodes, edges: layoutedEdges };
}

function hydrateNodesFromSerialized(items: SerializedNode[]): Node<CustomNodeData>[] {
  return items.map((item) => ({
    id: item.id,
    type: 'custom',
    position: item.position || { x: 0, y: 0 },
    data: {
      label: item.label,
      subtitle: item.subtitle,
      color: item.color || 'slate',
      role: item.role || 'process',
    },
  }));
}

function hydrateEdgesFromSerialized(items: SerializedEdge[]): Edge[] {
  return items.map((item) => ({
    id: item.id,
    source: item.source,
    target: item.target,
    label: item.label,
    type: 'smoothstep',
    animated: false,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
      color: '#94a3b8',
    },
  }));
}

function createProjectFromTemplate(tpl: DiagramTemplate): DiagramProject {
  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: tpl.title,
    updatedAt: Date.now(),
    direction: tpl.direction,
    prompt: '',
    mermaidCode: tpl.mermaidCode,
    nodes: tpl.nodes,
    edges: tpl.edges,
  };
}

function slugifyFilename(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'flowspeak-diagram'
  );
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

const DiagramEditor = forwardRef<DiagramEditorHandle, DiagramEditorProps>(
  ({ mode, onModeChange, onExportStateChange, onProjectTitleChange }, ref) => {
    // Workspace & Multi-Project State
    const [projects, setProjects] = useState<DiagramProject[]>([]);
    const [activeProjectId, setActiveProjectId] = useState<string>('');
    const [projectTitle, setProjectTitle] = useState<string>('Zero-Trust Auth & Billing Pipeline');
    const [lastSavedAt, setLastSavedAt] = useState<number>(Date.now());

    // Studio UI Panels & Modals
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [sidebarTab, setSidebarTab] = useState<'studio' | 'boards'>('studio');
    const [showSettings, setShowSettings] = useState(false);
    const [showTemplates, setShowTemplates] = useState(false);
    const [showCommandPalette, setShowCommandPalette] = useState(false);

    // Layout & AI Inputs
    const [layoutDirection, setLayoutDirection] = useState<LayoutDirection>('TB');
    const [layoutDensity, setLayoutDensity] = useState<LayoutDensity>('balanced');
    const [prompt, setPrompt] = useState<string>('');
    const [customInstructions, setCustomInstructions] = useState<string>('');
    const [mermaidCode, setMermaidCode] = useState<string>(STARTER_TEMPLATES[0].mermaidCode);

    // Async Status & Feedback
    const [isGenerating, setIsGenerating] = useState(false);
    const [isExpanding, setIsExpanding] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [error, setError] = useState<string>('');
    const [toast, setToast] = useState<string | null>(null);

    // Live Graph Mirror
    const [selectedNode, setSelectedNode] = useState<Node<CustomNodeData> | null>(null);
    const [currentNodes, setCurrentNodes] = useState<Node<CustomNodeData>[]>([]);
    const [currentEdges, setCurrentEdges] = useState<Edge[]>([]);
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);

    // Versioned Graph Sync Payload pushed to InteractiveGraph
    const [graphPayload, setGraphPayload] = useState<GraphSyncPayload | null>(null);
    const payloadVersionRef = useRef(0);

    const graphRef = useRef<InteractiveGraphHandle>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const toastTimerRef = useRef<number | null>(null);

    const showToast = useCallback((message: string) => {
      setToast(message);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
    }, []);

    // Propagate title & export state to App top bar
    useEffect(() => {
      onProjectTitleChange?.(projectTitle);
    }, [projectTitle, onProjectTitleChange]);

    useEffect(() => {
      onExportStateChange?.(isExporting);
    }, [isExporting, onExportStateChange]);

    // Helper: push freshly layouted graph via Dagre into InteractiveGraph
    const pushLayoutedGraph = useCallback(
      (
        rawNodes: Node<CustomNodeData>[],
        rawEdges: Edge[],
        direction: LayoutDirection,
        density: LayoutDensity,
        options?: { shouldFitView?: boolean; recordHistory?: boolean; skipLayout?: boolean }
      ) => {
        const result = options?.skipLayout
          ? { nodes: rawNodes, edges: rawEdges }
          : computeDagreHierarchicalLayout(rawNodes, rawEdges, direction, density);

        payloadVersionRef.current += 1;
        setGraphPayload({
          version: payloadVersionRef.current,
          nodes: result.nodes,
          edges: result.edges,
          direction,
          shouldFitView: options?.shouldFitView ?? true,
          recordHistory: options?.recordHistory ?? false,
        });
      },
      []
    );

    // Initial Workspace Load (Migrates legacy storage or loads crisp default blueprint)
    useEffect(() => {
      try {
        const savedInstructions = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (savedInstructions) setCustomInstructions(savedInstructions);

        const rawWorkspace = localStorage.getItem(PROJECTS_STORAGE_KEY);
        if (rawWorkspace) {
          const parsed = JSON.parse(rawWorkspace) as {
            projects: DiagramProject[];
            activeId: string;
          };
          if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
            setProjects(parsed.projects);
            const active =
              parsed.projects.find((p) => p.id === parsed.activeId) || parsed.projects[0];
            setActiveProjectId(active.id);
            setProjectTitle(active.title);
            setLayoutDirection(active.direction || 'TB');
            setPrompt(active.prompt || '');
            setMermaidCode(active.mermaidCode || STARTER_TEMPLATES[0].mermaidCode);

            const hydratedNodes = hydrateNodesFromSerialized(active.nodes || []);
            const hydratedEdges = hydrateEdgesFromSerialized(active.edges || []);
            const hasSavedPositions = active.nodes?.some(
              (n) => n.position && (n.position.x !== 0 || n.position.y !== 0)
            );
            pushLayoutedGraph(hydratedNodes, hydratedEdges, active.direction || 'TB', 'balanced', {
              skipLayout: hasSavedPositions,
              shouldFitView: true,
              recordHistory: false,
            });
            return;
          }
        }

        // Check legacy single-project storage
        const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) {
          const parsed = JSON.parse(legacy);
          if (Array.isArray(parsed.nodes) && parsed.nodes.length > 0) {
            const migratedNodes: SerializedNode[] = parsed.nodes.map((n: any) => ({
              id: n.id,
              label: n.data?.label || n.label || 'Step',
              color: n.data?.color || 'slate',
              role: n.data?.role || 'process',
              position: n.position,
            }));
            const migratedEdges: SerializedEdge[] = (parsed.edges || []).map((e: any) => ({
              id: e.id,
              source: e.source,
              target: e.target,
              label: e.label,
            }));
            const migrated: DiagramProject = {
              id: `proj_${Date.now()}`,
              title: 'Recovered Workflow',
              updatedAt: Date.now(),
              direction: 'TB',
              prompt: parsed.prompt || '',
              mermaidCode: STARTER_TEMPLATES[0].mermaidCode,
              nodes: migratedNodes,
              edges: migratedEdges,
            };
            setProjects([migrated]);
            setActiveProjectId(migrated.id);
            setProjectTitle(migrated.title);
            setPrompt(migrated.prompt);
            pushLayoutedGraph(
              hydrateNodesFromSerialized(migratedNodes),
              hydrateEdgesFromSerialized(migratedEdges),
              'TB',
              'balanced',
              { shouldFitView: true, recordHistory: false }
            );
            return;
          }
        }
      } catch (err) {
        console.error('Failed to restore workspace:', err);
      }

      // First-time visit: load rich starter architecture immediately
      const starter = createProjectFromTemplate(STARTER_TEMPLATES[0]);
      setProjects([starter]);
      setActiveProjectId(starter.id);
      setProjectTitle(starter.title);
      setLayoutDirection(starter.direction);
      setMermaidCode(starter.mermaidCode);
      pushLayoutedGraph(
        hydrateNodesFromSerialized(starter.nodes),
        hydrateEdgesFromSerialized(starter.edges),
        starter.direction,
        'balanced',
        { shouldFitView: true, recordHistory: false }
      );
    }, [pushLayoutedGraph]);

    // Debounced Local-First Auto-Save
    useEffect(() => {
      if (!activeProjectId) return;
      const timer = window.setTimeout(() => {
        const now = Date.now();
        setProjects((prev) => {
          const updated = prev.map((p) =>
            p.id === activeProjectId
              ? {
                  ...p,
                  title: projectTitle,
                  direction: layoutDirection,
                  prompt,
                  mermaidCode,
                  nodes: serializeNodes(currentNodes),
                  edges: serializeEdges(currentEdges),
                  updatedAt: now,
                }
              : p
          );
          try {
            localStorage.setItem(
              PROJECTS_STORAGE_KEY,
              JSON.stringify({ projects: updated, activeId: activeProjectId })
            );
          } catch (e) {
            console.error('Auto-save failed:', e);
          }
          return updated;
        });
        setLastSavedAt(now);
      }, 650);

      return () => window.clearTimeout(timer);
    }, [
      activeProjectId,
      projectTitle,
      layoutDirection,
      prompt,
      mermaidCode,
      currentNodes,
      currentEdges,
    ]);

    // Persist global AI instructions
    useEffect(() => {
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, customInstructions);
      } catch {
        // Ignore quota issues
      }
    }, [customInstructions]);

    // Global Command Palette Shortcut (Cmd/Ctrl + K)
    useEffect(() => {
      const handleGlobalKey = (e: KeyboardEvent) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          setShowCommandPalette((prev) => !prev);
        }
      };
      window.addEventListener('keydown', handleGlobalKey);
      return () => window.removeEventListener('keydown', handleGlobalKey);
    }, []);

    // --- Hierarchical Auto-Layout Trigger (Dagre) ---
    const handleAutoLayout = useCallback(
      (nextDirection?: LayoutDirection, nextDensity?: LayoutDensity) => {
        const dir = nextDirection || layoutDirection;
        const dens = nextDensity || layoutDensity;
        setLayoutDirection(dir);
        setLayoutDensity(dens);

        const latestNodes = graphRef.current?.getNodes() || currentNodes;
        const latestEdges = graphRef.current?.getEdges() || currentEdges;
        if (latestNodes.length === 0) return;

        pushLayoutedGraph(latestNodes, latestEdges, dir, dens, {
          shouldFitView: true,
          recordHistory: true,
        });

        const dirLabel =
          dir === 'TB'
            ? 'Top-to-Bottom'
            : dir === 'LR'
            ? 'Left-to-Right'
            : dir === 'BT'
            ? 'Bottom-to-Top'
            : 'Right-to-Left';
        showToast(`Aligned hierarchy (${dirLabel})`);
      },
      [layoutDirection, layoutDensity, currentNodes, currentEdges, pushLayoutedGraph, showToast]
    );

    // --- High-Resolution PNG & PDF Export (html2canvas + jsPDF) ---
    const exportDiagram = useCallback(
      async (format: 'png' | 'pdf', scale = 3) => {
        if (isExporting) return;
        setIsExporting(true);
        setError('');

        try {
          let canvas: HTMLCanvasElement | null = null;

          if (mode === 'interactive') {
            if (!graphRef.current) throw new Error('Canvas is not ready');
            canvas = await graphRef.current.captureCanvas(scale);
          } else {
            const element = document.querySelector(
              '.mermaid-svg-container'
            ) as HTMLElement | null;
            if (!element) throw new Error('No rendered Mermaid diagram to export');
            canvas = await html2canvas(element, {
              backgroundColor: '#FFFFFF',
              scale,
              logging: false,
              useCORS: true,
            });
          }

          if (!canvas) throw new Error('Failed to capture diagram canvas');

          const slug = slugifyFilename(projectTitle);
          const imgData = canvas.toDataURL('image/png', 1.0);

          if (format === 'png') {
            const link = document.createElement('a');
            link.href = imgData;
            link.download = `${slug}-${scale}x.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast(`Exported high-res PNG (${scale}x)`);
          } else {
            const imgWidth = canvas.width;
            const imgHeight = canvas.height;
            const orientation = imgWidth >= imgHeight ? 'landscape' : 'portrait';
            const pdf = new jsPDF({
              orientation,
              unit: 'px',
              format: [imgWidth, imgHeight],
              hotfixes: ['px_scaling'],
            });
            pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight, undefined, 'FAST');
            pdf.save(`${slug}.pdf`);
            showToast(`Exported high-res PDF (${scale}x)`);
          }
        } catch (err) {
          console.error('Export failed:', err);
          setError(`Could not export ${format.toUpperCase()}. Try fitting the diagram in view.`);
          showToast(`Export to ${format.toUpperCase()} failed`);
        } finally {
          setIsExporting(false);
        }
      },
      [isExporting, mode, projectTitle, showToast]
    );

    const handleExportJSON = useCallback(() => {
      const payload = {
        title: projectTitle,
        direction: layoutDirection,
        nodes: serializeNodes(currentNodes),
        edges: serializeEdges(currentEdges),
        mermaidCode,
        prompt,
        exportedAt: new Date().toISOString(),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slugifyFilename(projectTitle)}.flowspeak.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Project backup saved as JSON');
    }, [projectTitle, layoutDirection, currentNodes, currentEdges, mermaidCode, prompt, showToast]);

    const handleImportJSON = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result));
            if (!Array.isArray(parsed.nodes)) throw new Error('Invalid project file');
            const newProj: DiagramProject = {
              id: `proj_${Date.now()}`,
              title: parsed.title || file.name.replace(/\.json$/i, ''),
              updatedAt: Date.now(),
              direction: parsed.direction || 'TB',
              prompt: parsed.prompt || '',
              mermaidCode: parsed.mermaidCode || STARTER_TEMPLATES[0].mermaidCode,
              nodes: parsed.nodes.map((n: any) => ({
                id: n.id,
                label: n.label || n.data?.label || 'Step',
                subtitle: n.subtitle || n.data?.subtitle,
                color: n.color || n.data?.color || 'slate',
                role: n.role || n.data?.role || 'process',
                position: n.position,
              })),
              edges: parsed.edges || [],
            };
            setProjects((prev) => [newProj, ...prev]);
            setActiveProjectId(newProj.id);
            setProjectTitle(newProj.title);
            setLayoutDirection(newProj.direction);
            setPrompt(newProj.prompt);
            setMermaidCode(newProj.mermaidCode);
            onModeChange('interactive');
            pushLayoutedGraph(
              hydrateNodesFromSerialized(newProj.nodes),
              hydrateEdgesFromSerialized(newProj.edges),
              newProj.direction,
              layoutDensity,
              { shouldFitView: true, recordHistory: false }
            );
            showToast(`Imported "${newProj.title}"`);
          } catch {
            showToast('Invalid JSON project file');
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      },
      [layoutDensity, onModeChange, pushLayoutedGraph, showToast]
    );

    // Expose actions to App.tsx Top Bar
    useImperativeHandle(ref, () => ({
      openTemplates: () => setShowTemplates(true),
      openCommandPalette: () => setShowCommandPalette(true),
      exportDiagram,
      exportJSON: handleExportJSON,
      setMode: onModeChange,
    }));

    // --- AI Generation & Expansion ---
    const handleGenerate = async () => {
      if (!prompt.trim() || isGenerating) return;
      setIsGenerating(true);
      setError('');

      try {
        if (mode === 'interactive') {
          const data = await generateGraphData(prompt, customInstructions);
          if (!data.nodes || data.nodes.length === 0) {
            throw new Error('No nodes returned');
          }
          const colorCycle: NodeColorKey[] = ['cobalt', 'slate', 'indigo', 'emerald', 'amber'];
          const rawNodes: Node<CustomNodeData>[] = data.nodes.map((n, i) => ({
            id: n.id,
            type: 'custom',
            position: { x: 0, y: 0 },
            data: {
              label: n.label,
              color:
                n.type === 'input'
                  ? 'cobalt'
                  : n.type === 'output'
                  ? 'emerald'
                  : colorCycle[i % colorCycle.length],
              role:
                n.type === 'input'
                  ? 'trigger'
                  : n.type === 'output'
                  ? 'data'
                  : 'process',
            },
          }));
          const rawEdges: Edge[] = data.edges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            label: e.label,
            type: 'smoothstep',
          }));

          setSelectedNode(null);
          pushLayoutedGraph(rawNodes, rawEdges, layoutDirection, layoutDensity, {
            shouldFitView: true,
            recordHistory: true,
          });
          showToast(`Generated ${rawNodes.length} nodes & aligned with Dagre`);
        } else {
          const response = await generateDiagramCode(
            prompt + (customInstructions ? `\nInstructions: ${customInstructions}` : ''),
            true
          );
          setMermaidCode(response.mermaidCode);
          showToast('Mermaid syntax generated');
        }
      } catch (err) {
        console.error(err);
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Could not generate diagram. Check your prompt and try again.'
        );
      } finally {
        setIsGenerating(false);
      }
    };

    const handleExpandRequest = useCallback(
      async (node: Node<CustomNodeData>) => {
        if (isExpanding) return;
        setIsExpanding(true);
        setError('');

        try {
          const latestNodes = graphRef.current?.getNodes() || currentNodes;
          const latestEdges = graphRef.current?.getEdges() || currentEdges;
          const context = latestNodes.map((n) => `[${n.id}] ${n.data.label}`).join('\n');
          const data = await expandNode(node.data.label, context);

          if (data.nodes.length > 0) {
            const stamp = Date.now();
            const idMap = new Map<string, string>();
            const newNodes: Node<CustomNodeData>[] = data.nodes.map((n, idx) => {
              const uniqueId = `${n.id}_${stamp}_${idx}`;
              idMap.set(n.id, uniqueId);
              return {
                id: uniqueId,
                type: 'custom',
                position: { x: 0, y: 0 },
                data: {
                  label: n.label,
                  color: node.data.color || 'cobalt',
                  role: 'process',
                },
              };
            });

            const newEdges: Edge[] = data.edges.map((e, idx) => ({
              id: `exp_e_${stamp}_${idx}`,
              source: e.source === 'source_node' ? node.id : idMap.get(e.source) || e.source,
              target: e.target === 'source_node' ? node.id : idMap.get(e.target) || e.target,
              label: e.label,
              type: 'smoothstep',
            }));

            pushLayoutedGraph(
              [...latestNodes, ...newNodes],
              [...latestEdges, ...newEdges],
              layoutDirection,
              layoutDensity,
              { shouldFitView: true, recordHistory: true }
            );
            showToast(`Expanded "${node.data.label}" (+${newNodes.length} steps)`);
          }
        } catch (err) {
          console.error(err);
          setError(
            err instanceof Error && err.message
              ? err.message
              : 'Failed to expand node. Please try again.'
          );
        } finally {
          setIsExpanding(false);
        }
      },
      [isExpanding, currentNodes, currentEdges, layoutDirection, layoutDensity, pushLayoutedGraph, showToast]
    );

    // --- Workspace Board Management ---
    const handleSelectProject = (project: DiagramProject) => {
      setActiveProjectId(project.id);
      setProjectTitle(project.title);
      setLayoutDirection(project.direction || 'TB');
      setPrompt(project.prompt || '');
      setMermaidCode(project.mermaidCode || STARTER_TEMPLATES[0].mermaidCode);
      setSelectedNode(null);

      const hydratedNodes = hydrateNodesFromSerialized(project.nodes || []);
      const hydratedEdges = hydrateEdgesFromSerialized(project.edges || []);
      const hasPositions = project.nodes?.some(
        (n) => n.position && (n.position.x !== 0 || n.position.y !== 0)
      );
      pushLayoutedGraph(
        hydratedNodes,
        hydratedEdges,
        project.direction || 'TB',
        layoutDensity,
        { skipLayout: hasPositions, shouldFitView: true, recordHistory: false }
      );
      showToast(`Opened "${project.title}"`);
    };

    const handleCreateBlankBoard = () => {
      const fresh: DiagramProject = {
        id: `proj_${Date.now()}`,
        title: `Untitled Board ${projects.length + 1}`,
        updatedAt: Date.now(),
        direction: 'TB',
        prompt: '',
        mermaidCode: 'graph TD\n    A[Start] --> B[Next Step]',
        nodes: [
          {
            id: `n_${Date.now()}_1`,
            label: 'Entry Point',
            subtitle: 'Double-click or right-click to edit',
            role: 'trigger',
            color: 'cobalt',
          },
          {
            id: `n_${Date.now()}_2`,
            label: 'Core Process',
            subtitle: 'Drag handle to connect',
            role: 'process',
            color: 'slate',
          },
        ],
        edges: [],
      };
      fresh.edges = [
        {
          id: `e_${Date.now()}`,
          source: fresh.nodes[0].id,
          target: fresh.nodes[1].id,
        },
      ];
      setProjects((prev) => [fresh, ...prev]);
      handleSelectProject(fresh);
      setSidebarTab('studio');
      onModeChange('interactive');
    };

    const handleDeleteBoard = (id: string) => {
      if (projects.length <= 1) {
        showToast('Keep at least one board in your workspace');
        return;
      }
      const remaining = projects.filter((p) => p.id !== id);
      setProjects(remaining);
      if (id === activeProjectId && remaining[0]) {
        handleSelectProject(remaining[0]);
      }
      showToast('Board removed');
    };

    const handleApplyTemplate = (tpl: DiagramTemplate) => {
      const created = createProjectFromTemplate(tpl);
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setProjectTitle(created.title);
      setLayoutDirection(created.direction);
      setPrompt('');
      setMermaidCode(created.mermaidCode);
      setSelectedNode(null);
      setShowTemplates(false);
      onModeChange('interactive');
      pushLayoutedGraph(
        hydrateNodesFromSerialized(created.nodes),
        hydrateEdgesFromSerialized(created.edges),
        created.direction,
        layoutDensity,
        { shouldFitView: true, recordHistory: false }
      );
      showToast(`Loaded "${tpl.title}" blueprint`);
    };

    const handleTranscription = useCallback((text: string) => {
      setPrompt((prev) => (prev ? `${prev} ${text}` : text));
    }, []);

    return (
      <div className="relative h-full w-full bg-[#F8FAFC] overflow-hidden flex">
        {/* Hidden JSON Import Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportJSON}
          className="hidden"
        />

        {/* LEFT STUDIO SIDEBAR */}
        <aside
          className={`relative z-20 h-full bg-white border-r border-slate-200 flex flex-col shrink-0 transition-[width] duration-200 ease-out ${
            isSidebarOpen ? 'w-[328px]' : 'w-0 overflow-hidden border-r-0'
          }`}
        >
          {/* Board Title & Segmented Panel Switch */}
          <div className="p-4 border-b border-slate-100 space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                aria-label="Board title"
                className="font-display font-semibold text-[15px] text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-slate-50 rounded-md px-1.5 py-1 -ml-1.5 outline-none focus:ring-1 focus:ring-blue-500 w-full truncate transition-colors"
              />
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose size={16} />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg w-full">
                <button
                  type="button"
                  onClick={() => setSidebarTab('studio')}
                  className={`flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                    sidebarTab === 'studio'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Studio
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('boards')}
                  className={`flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                    sidebarTab === 'boards'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Boards ({projects.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                title="Layout & AI rules"
                aria-label="Open layout and AI rules"
              >
                <SlidersHorizontal size={15} />
              </button>
            </div>
          </div>

          {/* SIDEBAR CONTENT */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {sidebarTab === 'studio' ? (
              <>
                {/* AI Workflow Composer */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="workflow-prompt"
                      className="text-xs font-semibold text-slate-700"
                    >
                      {mode === 'interactive'
                        ? 'Generate with AI or Voice'
                        : 'Describe Mermaid Diagram'}
                    </label>
                    <span className="text-[11px] text-slate-400 font-mono">⌘↵</span>
                  </div>

                  <div className="relative">
                    <textarea
                      id="workflow-prompt"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          handleGenerate();
                        }
                      }}
                      placeholder={
                        mode === 'interactive'
                          ? 'Describe a system or workflow (e.g., "API Gateway authenticates JWT, routes to Billing or Orders, writes events to Kafka")...'
                          : 'Describe a flowchart, sequence, or architecture to generate Mermaid syntax...'
                      }
                      className="w-full h-28 bg-slate-50 text-slate-900 placeholder:text-slate-400 p-3 pr-12 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:bg-white outline-none resize-none text-[13px] leading-relaxed transition-all"
                    />
                    <div className="absolute bottom-2.5 right-2.5">
                      <AudioRecorder
                        onTranscription={handleTranscription}
                        onError={(msg) => showToast(msg)}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={isGenerating || !prompt.trim()}
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-100 disabled:text-slate-400 text-white rounded-xl font-medium text-[13px] flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    {isGenerating ? (
                      <RefreshCw size={15} className="animate-spin" />
                    ) : (
                      <Wand2 size={15} />
                    )}
                    <span>
                      {isGenerating ? 'Synthesizing workflow...' : 'Generate Diagram'}
                    </span>
                  </button>

                  {error && (
                    <div className="text-rose-700 text-xs flex items-start gap-2 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                      <AlertCircle size={14} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}
                </section>

                {/* Contextual Node Inspector (Interactive Mode) */}
                {mode === 'interactive' && (
                  <section className="pt-4 border-t border-slate-100 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-slate-700">
                        {selectedNode ? 'Node Inspector' : 'Quick Actions'}
                      </h3>
                      {selectedNode && (
                        <span className="text-[11px] font-mono text-slate-400">
                          {selectedNode.id.slice(0, 10)}
                        </span>
                      )}
                    </div>

                    {selectedNode ? (
                      <div className="space-y-3.5">
                        {/* Label */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-500">
                            Label
                          </label>
                          <input
                            type="text"
                            value={selectedNode.data.label || ''}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setSelectedNode((prev) =>
                                prev
                                  ? { ...prev, data: { ...prev.data, label: nextVal } }
                                  : null
                              );
                              graphRef.current?.updateNodeData(selectedNode.id, {
                                label: nextVal,
                              });
                            }}
                            className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-lg px-3 py-2 text-[13px] text-slate-900 outline-none transition-all"
                          />
                        </div>

                        {/* Subtitle */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-500">
                            Subtitle / Spec
                          </label>
                          <input
                            type="text"
                            value={selectedNode.data.subtitle || ''}
                            placeholder="e.g. REST API, Postgres, <50ms"
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setSelectedNode((prev) =>
                                prev
                                  ? { ...prev, data: { ...prev.data, subtitle: nextVal } }
                                  : null
                              );
                              graphRef.current?.updateNodeData(selectedNode.id, {
                                subtitle: nextVal,
                              });
                            }}
                            className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-lg px-3 py-2 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                          />
                        </div>

                        {/* Color Swatches */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-medium text-slate-500">
                            Color Accent
                          </div>
                          <div className="flex items-center justify-between gap-1.5">
                            {NODE_COLOR_LIST.map((c) => {
                              const isActive =
                                (selectedNode.data.color || 'slate') === c.key;
                              return (
                                <button
                                  key={c.key}
                                  type="button"
                                  onClick={() =>
                                    graphRef.current?.changeNodesColor(
                                      [selectedNode.id],
                                      c.key
                                    )
                                  }
                                  title={c.name}
                                  aria-label={`Color ${c.name}`}
                                  className={`h-8 flex-1 rounded-lg flex items-center justify-center transition-transform hover:scale-105 ${
                                    isActive
                                      ? 'ring-2 ring-slate-900 ring-offset-1'
                                      : 'border border-black/10'
                                  }`}
                                  style={{ backgroundColor: c.swatch }}
                                >
                                  {isActive && (
                                    <Check size={14} className="text-white stroke-[2.5]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Node Role */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-medium text-slate-500">
                            Node Role
                          </div>
                          <div className="grid grid-cols-5 gap-1 bg-slate-100 p-0.5 rounded-lg">
                            {(Object.keys(NODE_ROLE_LABELS) as NodeRole[]).map((r) => {
                              const active = (selectedNode.data.role || 'process') === r;
                              return (
                                <button
                                  key={r}
                                  type="button"
                                  onClick={() => {
                                    setSelectedNode((prev) =>
                                      prev
                                        ? { ...prev, data: { ...prev.data, role: r } }
                                        : null
                                    );
                                    graphRef.current?.updateNodeData(selectedNode.id, {
                                      role: r,
                                    });
                                  }}
                                  className={`py-1.5 text-[11px] font-medium rounded-md transition-all whitespace-nowrap ${
                                    active
                                      ? 'bg-white text-slate-900 shadow-sm'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  {NODE_ROLE_LABELS[r]}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Node Quick Actions */}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleExpandRequest(selectedNode)}
                            disabled={isExpanding}
                            className="col-span-2 py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            {isExpanding ? (
                              <RefreshCw size={13} className="animate-spin" />
                            ) : (
                              <Sparkles size={13} />
                            )}
                            <span>
                              {isExpanding ? 'Expanding sub-steps...' : 'Expand Sub-Steps with AI'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              graphRef.current?.duplicateNodes([selectedNode.id])
                            }
                            className="py-2 px-3 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Copy size={13} />
                            <span>Duplicate</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              graphRef.current?.deleteNodes([selectedNode.id])
                            }
                            className="py-2 px-3 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Trash2 size={13} />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 text-xs text-slate-500 leading-relaxed">
                        <p>
                          Click any node to customize its label, subtitle, role, and color.
                          <strong className="font-medium text-slate-700"> Right-click</strong>{' '}
                          any node for instant color, duplicate, and delete controls.
                        </p>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => graphRef.current?.addNode()}
                            className="py-2 px-3 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Plus size={14} />
                            <span>Add Node</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowTemplates(true)}
                            className="py-2 px-3 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <LayoutTemplate size={14} />
                            <span>Templates</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* Mermaid Syntax Editor (Code Mode) */}
                {mode === 'code' && (
                  <section className="pt-4 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">
                        Mermaid Syntax
                      </label>
                      <span className="text-[11px] font-mono text-slate-400">Live preview</span>
                    </div>
                    <textarea
                      value={mermaidCode}
                      onChange={(e) => setMermaidCode(e.target.value)}
                      className="w-full h-64 bg-slate-50 font-mono text-xs text-slate-800 p-3 rounded-xl border border-slate-200 focus:border-blue-500 focus:bg-white outline-none resize-y leading-relaxed"
                      spellCheck={false}
                    />
                  </section>
                )}
              </>
            ) : (
              /* BOARDS TAB */
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateBlankBoard}
                    className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus size={14} />
                    <span>New Board</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
                    title="Import JSON backup"
                  >
                    <Upload size={13} />
                    <span>Import</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {projects.map((proj) => {
                    const isActive = proj.id === activeProjectId;
                    return (
                      <div
                        key={proj.id}
                        className={`py-2.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                          isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectProject(proj)}
                          className="text-left min-w-0 flex-1"
                        >
                          <div
                            className={`text-[13px] font-medium truncate ${
                              isActive ? 'text-blue-700' : 'text-slate-800'
                            }`}
                          >
                            {proj.title}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                            {proj.nodes?.length || 0} nodes · {formatRelativeTime(proj.updatedAt)}
                          </div>
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteBoard(proj.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors shrink-0"
                            title="Delete board"
                            aria-label={`Delete ${proj.title}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Quiet Auto-Save Footer (Unboxed Metadata) */}
          <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 shrink-0 tabular-nums">
            <span>Saved {formatRelativeTime(lastSavedAt)}</span>
            <button
              type="button"
              onClick={handleExportJSON}
              className="hover:text-slate-700 transition-colors flex items-center gap-1"
            >
              <FileJson size={12} />
              <span>Backup JSON</span>
            </button>
          </div>
        </aside>

        {/* MAIN CANVAS VIEWPORT */}
        <div className="flex-1 h-full relative overflow-hidden">
          {/* Expand Sidebar Floating Button (Only when collapsed) */}
          {!isSidebarOpen && (
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="absolute top-4 left-4 z-20 h-10 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl shadow-md flex items-center gap-2 text-xs font-medium transition-colors"
              title="Open Studio Sidebar"
            >
              <PanelLeftOpen size={15} />
              <span>Studio</span>
            </button>
          )}

          {/* Canvas / Mermaid Renderer */}
          {mode === 'interactive' ? (
            <InteractiveGraph
              ref={graphRef}
              graphPayload={graphPayload}
              layoutDirection={layoutDirection}
              onNodeSelect={setSelectedNode}
              onGraphChange={(n, e) => {
                setCurrentNodes(n);
                setCurrentEdges(e);
              }}
              onHistoryChange={(u, r) => {
                setCanUndo(u);
                setCanRedo(r);
              }}
              onExpandRequest={handleExpandRequest}
              onNotify={showToast}
            />
          ) : (
            <MermaidRenderer chart={mermaidCode} onError={setError} />
          )}

          {/* BOTTOM FLOATING STUDIO DOCK (Interactive Mode) */}
          {mode === 'interactive' && (
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-lg shadow-slate-900/8 px-2.5 py-1.5 max-w-[95%]">
              {/* Add Node */}
              <button
                type="button"
                onClick={() => graphRef.current?.addNode()}
                className="h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Add node to canvas"
              >
                <Plus size={14} />
                <span>Add Node</span>
              </button>

              <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

              {/* Dagre Hierarchical Auto-Layout Controls */}
              <div
                className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-xl shrink-0"
                role="group"
                aria-label="Hierarchical Auto-Layout Direction"
              >
                <button
                  type="button"
                  onClick={() => handleAutoLayout('TB')}
                  className={`h-7 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    layoutDirection === 'TB'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Auto-layout Top to Bottom (Dagre)"
                >
                  <ArrowDownUp size={13} />
                  <span>Vertical</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAutoLayout('LR')}
                  className={`h-7 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    layoutDirection === 'LR'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Auto-layout Left to Right (Dagre)"
                >
                  <ArrowLeftRight size={13} />
                  <span>Horizontal</span>
                </button>
              </div>

              <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

              {/* Undo / Redo */}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => graphRef.current?.undo()}
                  disabled={!canUndo}
                  className="h-8 w-8 rounded-xl text-slate-600 hover:text-slate-950 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent flex items-center justify-center transition-colors"
                  title="Undo (⌘Z)"
                  aria-label="Undo"
                >
                  <Undo2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => graphRef.current?.redo()}
                  disabled={!canRedo}
                  className="h-8 w-8 rounded-xl text-slate-600 hover:text-slate-950 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent flex items-center justify-center transition-colors"
                  title="Redo (⇧⌘Z)"
                  aria-label="Redo"
                >
                  <Redo2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => graphRef.current?.fitGraphView()}
                  className="h-8 w-8 rounded-xl text-slate-600 hover:text-slate-950 hover:bg-slate-100 flex items-center justify-center transition-colors"
                  title="Fit diagram to screen"
                  aria-label="Fit view"
                >
                  <Maximize2 size={14} />
                </button>
              </div>

              <div className="hidden lg:block w-px h-5 bg-slate-200 mx-0.5 shrink-0" />

              {/* Quiet Unboxed Tabular Metrics */}
              <div className="hidden lg:flex items-center gap-1.5 px-2 text-[11px] text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                <span>{currentNodes.length} nodes</span>
                <span aria-hidden="true">·</span>
                <span>{currentEdges.length} edges</span>
              </div>
            </div>
          )}

          {/* Subtle Toast Notification */}
          {toast && (
            <div
              role="status"
              className="fixed top-16 right-6 z-50 bg-slate-900 text-white text-xs font-medium px-3.5 py-2.5 rounded-xl shadow-xl shadow-slate-900/20 flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <Check size={14} className="text-emerald-400 shrink-0" />
              <span>{toast}</span>
            </div>
          )}
        </div>

        {/* TEMPLATES GALLERY MODAL */}
        {showTemplates && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-6"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowTemplates(false);
            }}
          >
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    Architecture Blueprints
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Start from a production workflow template laid out automatically with Dagre.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTemplates(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  aria-label="Close templates"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
                {STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="group text-left p-4 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/30 transition-all flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="text-[11px] font-medium text-blue-600 mb-1">
                        {tpl.category}
                      </div>
                      <h3 className="font-display font-semibold text-sm text-slate-900 group-hover:text-blue-700 transition-colors">
                        {tpl.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                        {tpl.summary}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400 font-mono tabular-nums">
                      <span>
                        {tpl.nodes.length} nodes · {tpl.direction === 'LR' ? 'Horizontal' : 'Vertical'}
                      </span>
                      <span className="text-blue-600 font-sans font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                        Use blueprint →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* LAYOUT & AI SETTINGS MODAL */}
        {showSettings && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowSettings(false);
            }}
          >
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                  <Settings size={17} className="text-slate-500" />
                  <span>Studio Preferences</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Dagre Spacing Density */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Hierarchical Spacing (Dagre)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    {(['compact', 'balanced', 'spacious'] as LayoutDensity[]).map((dens) => (
                      <button
                        key={dens}
                        type="button"
                        onClick={() => handleAutoLayout(layoutDirection, dens)}
                        className={`py-2 text-xs font-medium capitalize rounded-lg transition-all ${
                          layoutDensity === dens
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {dens}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AI Provider */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      AI Provider (OpenAI-compatible)
                    </label>
                    <p className="text-xs text-slate-500 mt-0.5">
                      The endpoint used for generation, expansion, and transcription.
                    </p>
                  </div>
                  <AiProviderSettings />
                </div>

                {/* Global AI Rules */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Global AI Architecture Rules
                  </label>
                  <p className="text-xs text-slate-500">
                    Applied automatically whenever you generate or expand nodes.
                  </p>
                  <textarea
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    className="w-full h-28 bg-slate-50 text-slate-900 p-3 rounded-xl border border-slate-200 focus:border-blue-500 focus:bg-white outline-none resize-none text-xs leading-relaxed"
                    placeholder="e.g., Use concise 3-word node labels, include error fallback branches, prefer AWS naming..."
                  />
                </div>

                {/* Quick Export Shortcuts */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettings(false);
                      exportDiagram('png', 4);
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-blue-600 flex items-center gap-1.5 transition-colors"
                  >
                    <FileImage size={14} />
                    <span>Export 4x Ultra HD PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-medium transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* REAL COMMAND PALETTE (Cmd/Ctrl + K) */}
        <CommandPalette
          isOpen={showCommandPalette}
          onClose={() => setShowCommandPalette(false)}
          nodes={currentNodes}
          mode={mode}
          onAddNode={() => graphRef.current?.addNode()}
          onAutoLayout={(dir) => handleAutoLayout(dir)}
          onExportPNG={() => exportDiagram('png', 3)}
          onExportPDF={() => exportDiagram('pdf', 3)}
          onSwitchMode={onModeChange}
          onOpenTemplates={() => setShowTemplates(true)}
          onFocusNode={(nodeId) => graphRef.current?.focusNode(nodeId)}
          onFitView={() => graphRef.current?.fitGraphView()}
          onUndo={() => graphRef.current?.undo()}
          onRedo={() => graphRef.current?.redo()}
        />
      </div>
    );
  }
);

export default DiagramEditor;