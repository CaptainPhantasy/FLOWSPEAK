import React, { useState, useCallback, useRef } from 'react';
import MermaidRenderer from './MermaidRenderer';
import { generateGraphData, generateDiagramCode } from '../services/geminiService';
import AudioRecorder from './AudioRecorder';
import { InteractiveGraph, InteractiveGraphHandle } from './InteractiveGraph';
import { 
  Download, Sparkles, AlertCircle, Wand2, RefreshCw, 
  Settings, FileJson, MousePointer2, Code, MessageSquarePlus,
  PanelLeftClose, PanelLeftOpen
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { Node, Edge } from 'reactflow';

const DEFAULT_CHART = `graph TD;
    A[Start] --> B{Decision};
    B -- Yes --> C[Process];
    B -- No --> D[Review];
    D --> B;`;

const DiagramEditor: React.FC = () => {
  // Mode: 'interactive' (React Flow) or 'code' (Mermaid)
  const [mode, setMode] = useState<'interactive' | 'code'>('interactive');
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  
  // Inputs
  const [prompt, setPrompt] = useState<string>('');
  const [customInstructions, setCustomInstructions] = useState<string>('');
  const [showSettings, setShowSettings] = useState(false);
  
  // State
  const [mermaidCode, setMermaidCode] = useState<string>(DEFAULT_CHART);
  const [graphData, setGraphData] = useState<any>({ nodes: [], edges: [] });
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string>('');
  
  // Interactive State
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [currentNodes, setCurrentNodes] = useState<Node[]>([]);
  const [currentEdges, setCurrentEdges] = useState<Edge[]>([]);

  // Refs
  const graphRef = useRef<InteractiveGraphHandle>(null);
  const interactiveWrapperRef = useRef<HTMLDivElement>(null);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    setError('');
    
    try {
      if (mode === 'interactive') {
        const data = await generateGraphData(prompt, customInstructions);
        setGraphData(data);
        // Clear selection on new gen
        setSelectedNode(null);
      } else {
        // Legacy Mermaid Mode
        const response = await generateDiagramCode(prompt + (customInstructions ? `\nInstructions: ${customInstructions}` : ""), true);
        setMermaidCode(response.mermaidCode);
      }
    } catch (err) {
      setError('Failed to generate diagram. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExportPDF = async () => {
    // Interactive Mode: Use the Ref to get the full canvas
    if (mode === 'interactive') {
        if (!graphRef.current) return;
        
        try {
            const imgData = await graphRef.current.exportToImage();
            if (!imgData) throw new Error("Failed to capture graph");

            // Calculate PDF dimensions based on image aspect ratio
            const img = new Image();
            img.src = imgData;
            img.onload = () => {
                const pdf = new jsPDF({
                    orientation: img.width > img.height ? 'landscape' : 'portrait',
                    unit: 'px',
                    format: [img.width, img.height]
                });
                pdf.addImage(imgData, 'PNG', 0, 0, img.width, img.height);
                pdf.save(`flowspeak-diagram.pdf`);
            };
        } catch (e) {
            console.error(e);
            alert("Could not export PDF.");
        }
        return;
    }

    // Mermaid Mode (Fallback)
    const element = document.querySelector('.mermaid-svg-container') as HTMLElement;
    if (!element) return;

    try {
      const canvas = await html2canvas(element, { 
          backgroundColor: '#f8fafc', // Match the off-white bg
          scale: 3,
          logging: false
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? 'landscape' : 'portrait',
        unit: 'px',
        format: [canvas.width, canvas.height]
      });
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
      pdf.save(`flowspeak-code.pdf`);
    } catch (e) {
      alert("Could not export PDF.");
    }
  };

  const handleSaveJSON = () => {
    const data = {
      nodes: currentNodes,
      edges: currentEdges,
      prompt,
      timestamp: Date.now()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowspeak-project-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTranscription = (text: string) => {
    setPrompt((prev) => (prev ? `${prev} ${text}` : text));
  };

  return (
    <div className="relative h-full w-full bg-slate-200 overflow-hidden">
      
      {/* Settings Modal */}
      {showSettings && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-50 border border-slate-300 p-6 rounded-xl w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
                <Settings size={20} className="text-slate-600"/> Configuration
            </h3>
            <p className="text-slate-600 text-sm mb-4">
              Set global rules for the AI (e.g., "Use BPMN terminology", "Group by department").
            </p>
            <textarea
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              className="w-full h-32 bg-white text-slate-800 p-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none mb-4 resize-none shadow-inner"
              placeholder="Enter custom instructions..."
            />
            <div className="flex justify-end gap-2">
              <button 
                onClick={() => setShowSettings(false)}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-medium transition-colors"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. Full Screen Canvas Layer */}
      <div ref={interactiveWrapperRef} className="absolute inset-0 z-0">
             {mode === 'interactive' ? (
                 <InteractiveGraph 
                    ref={graphRef}
                    data={graphData} 
                    onNodeSelect={setSelectedNode}
                    onUpdateGraph={(n, e) => {
                        setCurrentNodes(n);
                        setCurrentEdges(e);
                    }}
                    editingNode={selectedNode}
                 />
             ) : (
                 <MermaidRenderer chart={mermaidCode} onError={setError} />
             )}
      </div>

      {/* 2. Floating Input Panel (Top Left) */}
      <div 
        className={`absolute top-4 left-4 z-20 bg-white/95 backdrop-blur-sm shadow-xl border border-slate-300 rounded-xl transition-all duration-300 flex flex-col 
        ${isPanelOpen ? 'w-[380px] max-h-[calc(100vh-2rem)]' : 'w-10 h-10 overflow-hidden items-center justify-center rounded-full cursor-pointer hover:bg-slate-50 border-blue-200'}`}
      >
        {/* Collapsed State Trigger */}
        {!isPanelOpen && (
            <button onClick={() => setIsPanelOpen(true)} className="w-full h-full flex items-center justify-center text-blue-600" title="Open Controls">
                <PanelLeftOpen size={18} />
            </button>
        )}

        {/* Expanded Content */}
        {isPanelOpen && (
            <>
                {/* Header */}
                <div className="flex items-center justify-between p-3 border-b border-slate-200 bg-slate-50/50 rounded-t-xl">
                    <div className="flex items-center gap-2">
                         <div className="flex bg-slate-200 rounded-md p-0.5">
                            <button
                                onClick={() => setMode('interactive')}
                                className={`p-1.5 rounded transition-all ${mode === 'interactive' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                title="Interactive Canvas"
                            >
                            <MousePointer2 size={14} />
                            </button>
                            <button
                                onClick={() => setMode('code')}
                                className={`p-1.5 rounded transition-all ${mode === 'code' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                title="Mermaid Code"
                            >
                            <Code size={14} />
                            </button>
                         </div>
                         <button
                            onClick={() => setShowSettings(true)}
                            className="p-1.5 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-200/50"
                            title="Settings"
                         >
                            <Settings size={14} />
                         </button>
                    </div>
                    <button onClick={() => setIsPanelOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-slate-100">
                        <PanelLeftClose size={16} />
                    </button>
                </div>
                
                <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar">
                     {/* Text Input */}
                     <div className="relative group">
                        <textarea
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          placeholder={mode === 'interactive' 
                            ? "Describe workflow (e.g., 'User logs in -> System checks credentials')..." 
                            : "Enter Mermaid code..."}
                          className="w-full h-24 bg-slate-50 text-slate-800 p-3 rounded-lg border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none resize-none text-sm transition-all shadow-inner"
                        />
                        <div className="absolute bottom-2 right-2">
                            <AudioRecorder onTranscription={handleTranscription} />
                        </div>
                    </div>

                     <button
                          onClick={handleGenerate}
                          disabled={isGenerating || !prompt.trim()}
                          className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white rounded-lg font-medium flex items-center justify-center gap-2 shadow-sm text-sm"
                      >
                          {isGenerating ? <RefreshCw className="animate-spin" size={16} /> : <Wand2 size={16} />}
                          {isGenerating ? 'Processing...' : 'Generate Diagram'}
                      </button>

                      {/* Node Editor (Conditional) */}
                      {mode === 'interactive' && selectedNode && (
                          <div className="pt-3 border-t border-slate-100 animate-in slide-in-from-top-2">
                             <div className="flex items-center gap-2 mb-2">
                                 <MessageSquarePlus size={14} className="text-blue-500"/>
                                 <span className="text-xs font-bold text-slate-500 uppercase">Edit Label</span>
                             </div>
                             <input 
                                 type="text" 
                                 value={selectedNode.data.label} 
                                 onChange={(e) => {
                                     setSelectedNode({...selectedNode, data: {...selectedNode.data, label: e.target.value}});
                                 }}
                                 className="w-full bg-white border border-blue-200 rounded px-3 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                             />
                          </div>
                       )}

                       {/* Code Editor (Conditional) */}
                       {mode === 'code' && (
                            <textarea
                                value={mermaidCode}
                                onChange={(e) => setMermaidCode(e.target.value)}
                                className="w-full h-32 bg-slate-50 font-mono text-xs text-slate-600 p-2 rounded border border-slate-200 focus:ring-1 focus:ring-blue-500 outline-none"
                                spellCheck={false}
                            />
                       )}
                       
                       {error && (
                            <div className="text-red-600 text-xs flex items-center gap-1 bg-red-50 p-2 rounded border border-red-100">
                                <AlertCircle size={12} /> {error}
                            </div>
                       )}
                </div>
            </>
        )}
      </div>

      {/* 3. Floating Action Buttons (Top Right) */}
      <div className="absolute top-4 right-4 z-20 flex flex-col gap-2">
        <div className="flex gap-2">
            {mode === 'interactive' && (
              <button
                onClick={handleSaveJSON}
                className="px-3 py-2 bg-white/90 backdrop-blur hover:bg-white text-slate-700 text-sm font-medium rounded-lg border border-slate-300 shadow-sm hover:shadow transition-all flex items-center gap-2"
                title="Save Project"
              >
                <FileJson size={16} />
              </button>
            )}
            
            <button
              onClick={handleExportPDF}
              className="px-3 py-2 bg-blue-600/90 backdrop-blur hover:bg-blue-600 text-white text-sm font-medium rounded-lg shadow-sm hover:shadow transition-all flex items-center gap-2"
              title="Export PDF"
            >
              <Download size={16} />
              <span className="hidden sm:inline">Export</span>
            </button>
        </div>
      </div>

      {/* Legend / Status (Bottom Left) */}
      <div className="absolute bottom-4 left-4 z-10 pointer-events-none">
         {mode === 'interactive' && (
             <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-100/90 backdrop-blur text-green-800 text-xs font-medium border border-green-200 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-green-600 animate-pulse"></span>
                Interactive Mode
             </span>
         )}
      </div>

    </div>
  );
};

export default DiagramEditor;