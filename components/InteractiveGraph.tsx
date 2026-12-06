import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  forwardRef,
  useMemo,
  useRef,
  useState,
  useReducer,
} from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  ReactFlowProvider,
  useReactFlow,
  Handle,
  Position,
  MarkerType,
  NodeProps,
} from 'reactflow';
import html2canvas from 'html2canvas';
import {
  Sparkles,
  Zap,
  GitBranch,
  Server,
  Database,
  Layers,
} from 'lucide-react';
import {
  CustomNodeData,
  LayoutDirection,
  NODE_COLORS,
  NODE_ROLE_LABELS,
  NodeColorKey,
  NodeRole,
} from '../types/diagram';
import NodeContextMenu, { ContextMenuState } from './NodeContextMenu';

export interface GraphSyncPayload {
  version: number;
  nodes: Node<CustomNodeData>[];
  edges: Edge[];
  direction: LayoutDirection;
  shouldFitView?: boolean;
  recordHistory?: boolean;
}

export interface InteractiveGraphHandle {
  captureCanvas: (scale?: number) => Promise<HTMLCanvasElement | null>;
  addNode: (partial?: { label?: string; subtitle?: string; color?: NodeColorKey; role?: NodeRole }) => void;
  updateNodeData: (nodeId: string, patch: Partial<CustomNodeData>) => void;
  deleteNodes: (nodeIds: string[]) => void;
  duplicateNodes: (nodeIds: string[]) => void;
  changeNodesColor: (nodeIds: string[], color: NodeColorKey) => void;
  focusNode: (nodeId: string) => void;
  fitGraphView: () => void;
  undo: () => void;
  redo: () => void;
  getNodes: () => Node<CustomNodeData>[];
  getEdges: () => Edge[];
}

interface InteractiveGraphProps {
  graphPayload: GraphSyncPayload | null;
  layoutDirection: LayoutDirection;
  onNodeSelect?: (node: Node<CustomNodeData> | null) => void;
  onGraphChange?: (nodes: Node<CustomNodeData>[], edges: Edge[]) => void;
  onHistoryChange?: (canUndo: boolean, canRedo: boolean) => void;
  onExpandRequest?: (node: Node<CustomNodeData>) => void;
  onNotify?: (message: string) => void;
}

// Role micro-icon helper
const RoleIcon: React.FC<{ role?: NodeRole; color: string }> = ({ role = 'process', color }) => {
  const props = { size: 12, style: { color }, strokeWidth: 2 };
  switch (role) {
    case 'trigger':
      return <Zap {...props} />;
    case 'decision':
      return <GitBranch {...props} />;
    case 'service':
      return <Server {...props} />;
    case 'data':
      return <Database {...props} />;
    default:
      return <Layers {...props} />;
  }
};

// --- Custom Studio Node Component ---
interface ExtendedNodeData extends CustomNodeData {
  direction?: LayoutDirection;
  isInlineEditing?: boolean;
  onStartInlineEdit?: (id: string) => void;
  onCommitInlineEdit?: (id: string, nextLabel: string) => void;
  onCancelInlineEdit?: () => void;
}

const CustomNode: React.FC<NodeProps<ExtendedNodeData>> = ({ id, data, selected }) => {
  const palette = NODE_COLORS[data.color || 'slate'] || NODE_COLORS.slate;
  const role: NodeRole = data.role || 'process';
  const isHorizontal = data.direction === 'LR' || data.direction === 'RL';
  const isReversed = data.direction === 'BT' || data.direction === 'RL';

  const targetPos = isHorizontal
    ? isReversed
      ? Position.Right
      : Position.Left
    : isReversed
    ? Position.Bottom
    : Position.Top;

  const sourcePos = isHorizontal
    ? isReversed
      ? Position.Left
      : Position.Right
    : isReversed
    ? Position.Top
    : Position.Bottom;

  const [draftLabel, setDraftLabel] = useState(data.label);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftLabel(data.label);
  }, [data.label]);

  useEffect(() => {
    if (data.isInlineEditing) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 15);
    }
  }, [data.isInlineEditing]);

  const commit = () => {
    const trimmed = draftLabel.trim();
    if (data.onCommitInlineEdit) {
      data.onCommitInlineEdit(id, trimmed || data.label);
    }
  };

  return (
    <div
      onDoubleClick={(e) => {
        e.stopPropagation();
        data.onStartInlineEdit?.(id);
      }}
      style={{
        backgroundColor: palette.bg,
        borderColor: selected ? palette.selectedBorder : palette.border,
        boxShadow: selected
          ? `0 0 0 3px ${palette.selectedRing}, 0 8px 20px -6px rgba(15, 23, 42, 0.14)`
          : '0 2px 8px -2px rgba(15, 23, 42, 0.06), 0 1px 2px 0 rgba(15, 23, 42, 0.04)',
      }}
      className="group relative min-w-[196px] max-w-[268px] rounded-xl border-[1.5px] px-3.5 py-2.5 transition-shadow duration-150 select-none"
    >
      <Handle type="target" position={targetPos} />

      {/* Subtle Role Header */}
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <RoleIcon role={role} color={palette.accentDot} />
          <span
            className="text-[11px] font-medium tracking-tight truncate"
            style={{ color: palette.subtext }}
          >
            {NODE_ROLE_LABELS[role]}
          </span>
        </div>
        <span
          className="w-2 h-2 rounded-full shrink-0 opacity-75"
          style={{ backgroundColor: palette.accentDot }}
        />
      </div>

      {/* Main Label or Inline Input */}
      {data.isInlineEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={draftLabel}
          onChange={(e) => setDraftLabel(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setDraftLabel(data.label);
              data.onCancelInlineEdit?.();
            }
          }}
          onMouseDown={(e) => e.stopPropagation()}
          className="w-full text-[13.5px] font-display font-semibold bg-white text-slate-900 rounded-md px-1.5 py-0.5 border border-blue-500 outline-none shadow-sm"
        />
      ) : (
        <div
          className="text-[13.5px] font-display font-semibold leading-snug break-words"
          style={{ color: palette.text }}
        >
          {data.label}
        </div>
      )}

      {/* Optional Subtitle */}
      {data.subtitle && !data.isInlineEditing && (
        <div
          className="mt-1 text-[11.5px] leading-snug break-words opacity-85"
          style={{ color: palette.subtext }}
        >
          {data.subtitle}
        </div>
      )}

      {/* Hover AI Expand Button */}
      {data.onExpand && !data.isInlineEditing && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            data.onExpand?.(id);
          }}
          title="Expand sub-steps with AI"
          aria-label="Expand node with AI"
          className="nodrag absolute -bottom-3 -right-3 h-7 w-7 rounded-lg bg-white hover:bg-blue-600 text-blue-600 hover:text-white border border-slate-200 hover:border-blue-600 shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all duration-150 z-10"
        >
          <Sparkles size={13} />
        </button>
      )}

      <Handle type="source" position={sourcePos} />
    </div>
  );
};

// --- Deterministic Undo/Redo History Reducer ---
interface Snapshot {
  nodes: Node<CustomNodeData>[];
  edges: Edge[];
}

interface HistoryState {
  past: Snapshot[];
  present: Snapshot;
  future: Snapshot[];
}

type HistoryAction =
  | { type: 'RESET'; snapshot: Snapshot }
  | { type: 'PUSH'; snapshot: Snapshot }
  | { type: 'UNDO' }
  | { type: 'REDO' };

const MAX_HISTORY = 60;

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'RESET':
      return { past: [], present: action.snapshot, future: [] };
    case 'PUSH': {
      const nextPast = [...state.past, state.present];
      if (nextPast.length > MAX_HISTORY) nextPast.shift();
      return {
        past: nextPast,
        present: action.snapshot,
        future: [],
      };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        past: [...state.past, state.present],
        present: next,
        future: state.future.slice(1),
      };
    }
    default:
      return state;
  }
}

const stripTransientData = (nodes: Node<CustomNodeData>[]): Node<CustomNodeData>[] =>
  nodes.map((n) => ({
    ...n,
    data: {
      label: n.data.label,
      subtitle: n.data.subtitle,
      color: n.data.color || 'slate',
      role: n.data.role || 'process',
    },
  }));

// --- Internal Interactive Graph ---
const InteractiveGraphInternal = forwardRef<InteractiveGraphHandle, InteractiveGraphProps>(
  (
    {
      graphPayload,
      layoutDirection,
      onNodeSelect,
      onGraphChange,
      onHistoryChange,
      onExpandRequest,
      onNotify,
    },
    ref
  ) => {
    const [nodes, setNodes, onNodesChange] = useNodesState<CustomNodeData>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);

    const { fitView, setCenter, getViewport } = useReactFlow();

    const [history, dispatchHistory] = useReducer(historyReducer, {
      past: [],
      present: { nodes: [], edges: [] },
      future: [],
    });

    // Latest refs to prevent stale closures & avoid infinite effect loops
    const nodesRef = useRef<Node<CustomNodeData>[]>(nodes);
    const edgesRef = useRef<Edge[]>(edges);
    useEffect(() => {
      nodesRef.current = nodes;
    }, [nodes]);
    useEffect(() => {
      edgesRef.current = edges;
    }, [edges]);

    const onNodeSelectRef = useRef(onNodeSelect);
    const onGraphChangeRef = useRef(onGraphChange);
    const onHistoryChangeRef = useRef(onHistoryChange);
    const onExpandRequestRef = useRef(onExpandRequest);
    const onNotifyRef = useRef(onNotify);

    useEffect(() => {
      onNodeSelectRef.current = onNodeSelect;
      onGraphChangeRef.current = onGraphChange;
      onHistoryChangeRef.current = onHistoryChange;
      onExpandRequestRef.current = onExpandRequest;
      onNotifyRef.current = onNotify;
    });

    // Notify parent of undo/redo availability
    useEffect(() => {
      onHistoryChangeRef.current?.(history.past.length > 0, history.future.length > 0);
    }, [history.past.length, history.future.length]);

    // Sync nodes/edges upwards cleanly
    useEffect(() => {
      onGraphChangeRef.current?.(nodes, edges);
    }, [nodes, edges]);

    const handleExpandById = useCallback((nodeId: string) => {
      const target = nodesRef.current.find((n) => n.id === nodeId);
      if (target) {
        onExpandRequestRef.current?.(target);
      }
    }, []);

    const commitSnapshot = useCallback(
      (nextNodes: Node<CustomNodeData>[], nextEdges: Edge[]) => {
        setNodes(nextNodes);
        setEdges(nextEdges);
        dispatchHistory({
          type: 'PUSH',
          snapshot: {
            nodes: stripTransientData(nextNodes),
            edges: nextEdges,
          },
        });
      },
      [setNodes, setEdges]
    );

    const handleCommitInlineEdit = useCallback(
      (nodeId: string, nextLabel: string) => {
        setInlineEditingId(null);
        const existing = nodesRef.current.find((n) => n.id === nodeId);
        if (!existing || existing.data.label === nextLabel) return;
        const nextNodes = nodesRef.current.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, label: nextLabel } } : n
        );
        commitSnapshot(nextNodes, edgesRef.current);
        const updated = nextNodes.find((n) => n.id === nodeId) || null;
        if (updated?.selected) {
          onNodeSelectRef.current?.(updated);
        }
      },
      [commitSnapshot]
    );

    // Apply incoming layouted payload from DiagramEditor (Dagre)
    const lastAppliedVersionRef = useRef<number>(-1);
    useEffect(() => {
      if (!graphPayload || graphPayload.version === lastAppliedVersionRef.current) return;
      lastAppliedVersionRef.current = graphPayload.version;

      const hydratedNodes = graphPayload.nodes.map((n) => ({
        ...n,
        type: 'custom',
      }));
      const hydratedEdges = graphPayload.edges.map((e) => ({
        ...e,
        type: 'smoothstep',
        animated: false,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color: '#94a3b8',
        },
      }));

      setNodes(hydratedNodes);
      setEdges(hydratedEdges);
      setContextMenu(null);
      setInlineEditingId(null);

      if (graphPayload.recordHistory) {
        dispatchHistory({
          type: 'PUSH',
          snapshot: {
            nodes: stripTransientData(hydratedNodes),
            edges: hydratedEdges,
          },
        });
      } else {
        dispatchHistory({
          type: 'RESET',
          snapshot: {
            nodes: stripTransientData(hydratedNodes),
            edges: hydratedEdges,
          },
        });
      }

      if (graphPayload.shouldFitView !== false) {
        setTimeout(() => {
          fitView({ padding: 0.18, duration: 420 });
        }, 40);
      }
    }, [graphPayload, setNodes, setEdges, fitView]);

    // --- Core Node Mutations (Context Menu, Inspector, Keyboard Shortcuts) ---
    const deleteNodes = useCallback(
      (nodeIds: string[]) => {
        if (nodeIds.length === 0) return;
        const idSet = new Set(nodeIds);
        const nextNodes = nodesRef.current.filter((n) => !idSet.has(n.id));
        const nextEdges = edgesRef.current.filter(
          (e) => !idSet.has(e.source) && !idSet.has(e.target)
        );
        commitSnapshot(nextNodes, nextEdges);
        onNodeSelectRef.current?.(null);
        onNotifyRef.current?.(
          nodeIds.length === 1 ? 'Node deleted' : `${nodeIds.length} nodes deleted`
        );
      },
      [commitSnapshot]
    );

    const duplicateNodes = useCallback(
      (nodeIds: string[]) => {
        if (nodeIds.length === 0) return;
        const idSet = new Set(nodeIds);
        const originals = nodesRef.current.filter((n) => idSet.has(n.id));
        if (originals.length === 0) return;

        const stamp = Date.now();
        const clones: Node<CustomNodeData>[] = originals.map((orig, idx) => ({
          ...orig,
          id: `node_${stamp}_${idx}`,
          selected: true,
          position: {
            x: orig.position.x + 48,
            y: orig.position.y + 48,
          },
          data: {
            ...orig.data,
            label: `${orig.data.label} (Copy)`,
          },
        }));

        const deselectedOriginals = nodesRef.current.map((n) => ({
          ...n,
          selected: false,
        }));

        const nextNodes = [...deselectedOriginals, ...clones];
        commitSnapshot(nextNodes, edgesRef.current);
        onNodeSelectRef.current?.(clones[0]);
        onNotifyRef.current?.(
          clones.length === 1 ? 'Node duplicated' : `${clones.length} nodes duplicated`
        );
      },
      [commitSnapshot]
    );

    const changeNodesColor = useCallback(
      (nodeIds: string[], color: NodeColorKey) => {
        if (nodeIds.length === 0) return;
        const idSet = new Set(nodeIds);
        const nextNodes = nodesRef.current.map((n) =>
          idSet.has(n.id) ? { ...n, data: { ...n.data, color } } : n
        );
        commitSnapshot(nextNodes, edgesRef.current);
        const updatedPrimary = nextNodes.find((n) => n.id === nodeIds[0]);
        if (updatedPrimary) {
          onNodeSelectRef.current?.(updatedPrimary);
        }
        onNotifyRef.current?.(`Node color set to ${NODE_COLORS[color].name}`);
      },
      [commitSnapshot]
    );

    const updateNodeData = useCallback(
      (nodeId: string, patch: Partial<CustomNodeData>) => {
        const nextNodes = nodesRef.current.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
        );
        setNodes(nextNodes);
        const updated = nextNodes.find((n) => n.id === nodeId) || null;
        if (updated) {
          onNodeSelectRef.current?.(updated);
        }
      },
      [setNodes]
    );

    const addNode = useCallback(
      (partial?: { label?: string; subtitle?: string; color?: NodeColorKey; role?: NodeRole }) => {
        const vp = getViewport();
        const canvasEl = document.querySelector('.react-flow') as HTMLElement | null;
        const width = canvasEl?.clientWidth || 960;
        const height = canvasEl?.clientHeight || 640;

        // Place near center of current viewport with slight stagger
        const stagger = (nodesRef.current.length % 5) * 24;
        const centerX = (-vp.x + width / 2) / vp.zoom - 105 + stagger;
        const centerY = (-vp.y + height / 2) / vp.zoom - 36 + stagger;

        const isHorizontal = layoutDirection === 'LR' || layoutDirection === 'RL';
        const newNode: Node<CustomNodeData> = {
          id: `node_${Date.now()}`,
          type: 'custom',
          selected: true,
          position: { x: centerX, y: centerY },
          targetPosition: isHorizontal ? Position.Left : Position.Top,
          sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
          data: {
            label: partial?.label || 'New Workflow Step',
            subtitle: partial?.subtitle || 'Double-click to rename',
            color: partial?.color || 'cobalt',
            role: partial?.role || 'process',
          },
        };

        const nextNodes = [
          ...nodesRef.current.map((n) => ({ ...n, selected: false })),
          newNode,
        ];
        commitSnapshot(nextNodes, edgesRef.current);
        onNodeSelectRef.current?.(newNode);
        onNotifyRef.current?.('Added new node to canvas');
      },
      [getViewport, layoutDirection, commitSnapshot]
    );

    const undo = useCallback(() => {
      if (history.past.length === 0) return;
      const target = history.past[history.past.length - 1];
      dispatchHistory({ type: 'UNDO' });
      setNodes(target.nodes);
      setEdges(target.edges);
      setContextMenu(null);
      onNodeSelectRef.current?.(null);
    }, [history.past, setNodes, setEdges]);

    const redo = useCallback(() => {
      if (history.future.length === 0) return;
      const target = history.future[0];
      dispatchHistory({ type: 'REDO' });
      setNodes(target.nodes);
      setEdges(target.edges);
      setContextMenu(null);
      onNodeSelectRef.current?.(null);
    }, [history.future, setNodes, setEdges]);

    const focusNode = useCallback(
      (nodeId: string) => {
        const target = nodesRef.current.find((n) => n.id === nodeId);
        if (!target) return;
        setNodes((prev) =>
          prev.map((n) => ({ ...n, selected: n.id === nodeId }))
        );
        onNodeSelectRef.current?.(target);
        setCenter(target.position.x + 110, target.position.y + 40, {
          zoom: 1.15,
          duration: 450,
        });
      },
      [setNodes, setCenter]
    );

    const fitGraphView = useCallback(() => {
      fitView({ padding: 0.18, duration: 380 });
    }, [fitView]);

    // Keyboard shortcuts when canvas is active
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        const isTyping =
          target?.tagName === 'INPUT' ||
          target?.tagName === 'TEXTAREA' ||
          target?.isContentEditable;

        if (isTyping) return;

        const isMeta = e.metaKey || e.ctrlKey;

        if (isMeta && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            redo();
          } else {
            undo();
          }
          return;
        }

        if (isMeta && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          redo();
          return;
        }

        if (isMeta && e.key.toLowerCase() === 'd') {
          const selectedIds = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
          if (selectedIds.length > 0) {
            e.preventDefault();
            duplicateNodes(selectedIds);
          }
          return;
        }

        if (e.key === 'Delete' || e.key === 'Backspace') {
          const selectedNodeIds = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
          const selectedEdgeIds = edgesRef.current.filter((ed) => ed.selected).map((ed) => ed.id);

          if (selectedNodeIds.length > 0) {
            e.preventDefault();
            deleteNodes(selectedNodeIds);
          } else if (selectedEdgeIds.length > 0) {
            e.preventDefault();
            const edgeSet = new Set(selectedEdgeIds);
            const nextEdges = edgesRef.current.filter((ed) => !edgeSet.has(ed.id));
            commitSnapshot(nodesRef.current, nextEdges);
            onNotifyRef.current?.('Connection removed');
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [undo, redo, duplicateNodes, deleteNodes, commitSnapshot]);

    // Expose imperative methods to DiagramEditor
    useImperativeHandle(ref, () => ({
      captureCanvas: async (scale = 3) => {
        setContextMenu(null);
        setInlineEditingId(null);
        await fitView({ padding: 0.14, duration: 0 });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 140)))
        );

        const element = document.querySelector('.react-flow') as HTMLElement | null;
        if (!element) return null;

        return html2canvas(element, {
          backgroundColor: '#F8FAFC',
          scale,
          logging: false,
          useCORS: true,
          ignoreElements: (el) => {
            const classList = (el as Element).classList;
            return Boolean(
              classList?.contains('react-flow__controls') ||
                classList?.contains('react-flow__minimap') ||
                classList?.contains('react-flow__panel')
            );
          },
        });
      },
      addNode,
      updateNodeData,
      deleteNodes,
      duplicateNodes,
      changeNodesColor,
      focusNode,
      fitGraphView,
      undo,
      redo,
      getNodes: () => nodesRef.current,
      getEdges: () => edgesRef.current,
    }));

    const nodeTypes = useMemo(() => ({ custom: CustomNode }), []);

    // Inject runtime callbacks & layout direction into rendered nodes without polluting state
    const renderedNodes = useMemo(
      () =>
        nodes.map((node) => ({
          ...node,
          data: {
            ...node.data,
            direction: layoutDirection,
            isInlineEditing: inlineEditingId === node.id,
            onExpand: handleExpandById,
            onStartInlineEdit: (id: string) => setInlineEditingId(id),
            onCommitInlineEdit: handleCommitInlineEdit,
            onCancelInlineEdit: () => setInlineEditingId(null),
          },
        })),
      [nodes, layoutDirection, inlineEditingId, handleExpandById, handleCommitInlineEdit]
    );

    const onConnect = useCallback(
      (params: Connection) => {
        const nextEdges = addEdge(
          {
            ...params,
            type: 'smoothstep',
            animated: false,
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 16,
              height: 16,
              color: '#94a3b8',
            },
          },
          edgesRef.current
        );
        commitSnapshot(nodesRef.current, nextEdges);
      },
      [commitSnapshot]
    );

    const onNodeDragStop = useCallback(() => {
      dispatchHistory({
        type: 'PUSH',
        snapshot: {
          nodes: stripTransientData(nodesRef.current),
          edges: edgesRef.current,
        },
      });
    }, []);

    const onNodeClick = useCallback((_: React.MouseEvent, node: Node<CustomNodeData>) => {
      setContextMenu(null);
      onNodeSelectRef.current?.(node);
    }, []);

    const onPaneClick = useCallback(() => {
      setContextMenu(null);
      setInlineEditingId(null);
      onNodeSelectRef.current?.(null);
    }, []);

    const onNodeContextMenu = useCallback(
      (event: React.MouseEvent, node: Node<CustomNodeData>) => {
        event.preventDefault();
        event.stopPropagation();

        // Ensure clicked node is selected (preserving multi-selection if already part of it)
        const currentlySelectedIds = nodesRef.current
          .filter((n) => n.selected)
          .map((n) => n.id);

        const selectedIds = currentlySelectedIds.includes(node.id)
          ? currentlySelectedIds
          : [node.id];

        if (!currentlySelectedIds.includes(node.id)) {
          setNodes((prev) =>
            prev.map((n) => ({ ...n, selected: n.id === node.id }))
          );
          onNodeSelectRef.current?.(node);
        }

        setContextMenu({
          nodeId: node.id,
          selectedNodeIds: selectedIds,
          nodeLabel: node.data.label || 'Untitled Node',
          currentColor: node.data.color || 'slate',
          x: event.clientX,
          y: event.clientY,
        });
      },
      [setNodes]
    );

    return (
      <div className="w-full h-full relative bg-[#F8FAFC]">
        <ReactFlow
          nodes={renderedNodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          onMoveStart={() => setContextMenu(null)}
          onNodeDragStop={onNodeDragStop}
          onNodeContextMenu={onNodeContextMenu}
          fitView
          minZoom={0.2}
          maxZoom={2.2}
          deleteKeyCode={null}
          className="react-flow"
          defaultEdgeOptions={{
            type: 'smoothstep',
            animated: false,
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 16,
              height: 16,
              color: '#94a3b8',
            },
          }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            color="#CBD5E1"
            gap={22}
            size={1.25}
          />
          <Controls position="bottom-left" showInteractive={false} />
          <MiniMap
            position="bottom-right"
            nodeColor={(n) => {
              const colorKey = (n.data as CustomNodeData)?.color || 'slate';
              return NODE_COLORS[colorKey]?.minimapFill || '#F1F5F9';
            }}
            nodeStrokeColor={(n) => {
              const colorKey = (n.data as CustomNodeData)?.color || 'slate';
              return NODE_COLORS[colorKey]?.minimapStroke || '#94A3B8';
            }}
            maskColor="rgba(241, 245, 249, 0.72)"
            zoomable
            pannable
          />
        </ReactFlow>

        {/* Custom Right-Click Context Menu */}
        <NodeContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onDuplicate={duplicateNodes}
          onDelete={deleteNodes}
          onChangeColor={changeNodesColor}
          onEditLabel={(nodeId) => setInlineEditingId(nodeId)}
          onExpandWithAI={handleExpandById}
        />
      </div>
    );
  }
);

export const InteractiveGraph = forwardRef<InteractiveGraphHandle, InteractiveGraphProps>(
  (props, ref) => (
    <ReactFlowProvider>
      <InteractiveGraphInternal {...props} ref={ref} />
    </ReactFlowProvider>
  )
);