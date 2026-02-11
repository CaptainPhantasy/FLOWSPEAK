import React, { useCallback, useEffect, useImperativeHandle, forwardRef } from 'react';
import ReactFlow, {
  Background,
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
  Panel
} from 'reactflow';
import dagre from 'dagre';
import html2canvas from 'html2canvas';

interface GraphData {
  nodes: { id: string; label: string; type?: string }[];
  edges: { id: string; source: string; target: string; label?: string }[];
}

export interface InteractiveGraphHandle {
    exportToImage: () => Promise<string | null>;
}

interface InteractiveGraphProps {
  data: GraphData | null;
  onNodeSelect?: (node: Node | null) => void;
  onUpdateGraph?: (nodes: Node[], edges: Edge[]) => void;
  editingNode?: Node | null;
}

const getLayoutedElements = (nodes: Node[], edges: Edge[], direction = 'TB') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  // OPTIMIZED SPACING
  dagreGraph.setGraph({ rankdir: direction, ranksep: 60, nodesep: 40 });

  nodes.forEach((node) => {
    // Dynamic sizing heuristic
    const labelLength = typeof node.data.label === 'string' ? node.data.label.length : 10;
    const width = Math.min(280, Math.max(140, labelLength * 8)); 
    
    // Estimate lines
    const lines = Math.ceil(labelLength / 25);
    const height = Math.max(50, lines * 18 + 32); 

    dagreGraph.setNode(node.id, { width, height });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWithPosition.width / 2,
        y: nodeWithPosition.y - nodeWithPosition.height / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
};

const InteractiveGraphInternal = forwardRef<InteractiveGraphHandle, InteractiveGraphProps>(({ 
  data, 
  onNodeSelect, 
  onUpdateGraph,
  editingNode 
}, ref) => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const { fitView } = useReactFlow();

  // Expose export functionality
  useImperativeHandle(ref, () => ({
    exportToImage: async () => {
        await fitView({ padding: 0.1, duration: 0 });
        await new Promise(resolve => setTimeout(resolve, 200));
        
        const element = document.querySelector('.react-flow') as HTMLElement;
        if (!element) return null;

        const canvas = await html2canvas(element, {
            backgroundColor: '#f8fafc', // Export as Slate-50 for readability on paper/pdf
            scale: 3,
            logging: false,
            useCORS: true,
            ignoreElements: (node) => {
                const classList = (node as Element).classList;
                return classList?.contains('react-flow__controls') || 
                       classList?.contains('react-flow__minimap') || 
                       classList?.contains('react-flow__panel');
            }
        });
        
        return canvas.toDataURL('image/png');
    }
  }));

  // 1. Handle New Graph Data
  useEffect(() => {
    if (data && data.nodes.length > 0) {
      const initialNodes: Node[] = data.nodes.map((n) => ({
        id: n.id,
        data: { label: n.label },
        position: { x: 0, y: 0 },
        type: n.type || 'default',
        className: '' 
      }));

      const initialEdges: Edge[] = data.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        type: 'smoothstep',
        animated: true,
      }));

      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
        initialNodes,
        initialEdges
      );

      setNodes(layoutedNodes);
      setEdges(layoutedEdges);

      setTimeout(() => {
        fitView({ padding: 0.2 });
      }, 50);
    }
  }, [data, fitView, setNodes, setEdges]);

  // 2. Handle Live Edits
  useEffect(() => {
    if (editingNode) {
      setNodes((nds) => 
        nds.map((node) => {
          if (node.id === editingNode.id) {
            return {
              ...node,
              data: { ...node.data, label: editingNode.data.label }
            };
          }
          return node;
        })
      );
    }
  }, [editingNode, setNodes]);

  // 3. Sync State
  useEffect(() => {
    if (onUpdateGraph) {
       onUpdateGraph(nodes, edges);
    }
  }, [nodes, edges, onUpdateGraph]);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const onNodeClick = (_: React.MouseEvent, node: Node) => {
    if (onNodeSelect) onNodeSelect(node);
  };

  const onPaneClick = () => {
    if (onNodeSelect) onNodeSelect(null);
  };

  return (
    <div className="w-full h-full text-slate-800">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        fitView
        className="react-flow"
      >
        {/* Background matches bg-slate-200 (#e2e8f0) */}
        <Background color="#94a3b8" gap={20} size={1} />
        <Controls className="text-slate-600 bg-slate-100 border-slate-300" />
        <MiniMap 
            nodeStrokeColor="#94a3b8" 
            nodeColor="#e2e8f0" 
            maskColor="rgba(226, 232, 240, 0.7)" 
            className="border border-slate-300 shadow-sm"
        />
        <Panel position="top-right" className="bg-slate-100/90 p-2 rounded text-xs text-slate-500 border border-slate-300 shadow-sm pointer-events-none select-none backdrop-blur-sm">
           Drag to move • Select to edit
        </Panel>
      </ReactFlow>
    </div>
  );
});

export const InteractiveGraph = forwardRef<InteractiveGraphHandle, InteractiveGraphProps>((props, ref) => (
  <ReactFlowProvider>
    <InteractiveGraphInternal {...props} ref={ref} />
  </ReactFlowProvider>
));