import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Plus,
  Download,
  FileImage,
  ArrowDownUp,
  ArrowLeftRight,
  Maximize2,
  Code,
  MousePointer2,
  LayoutTemplate,
  Undo2,
  Redo2,
  CornerDownLeft,
  Crosshair,
} from 'lucide-react';
import { Node } from 'reactflow';
import { CustomNodeData, LayoutDirection, WorkspaceMode } from '../types/diagram';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Layout' | 'Export' | 'Nodes';
  label: string;
  hint?: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  nodes: Node<CustomNodeData>[];
  mode: WorkspaceMode;
  onAddNode: () => void;
  onAutoLayout: (direction: LayoutDirection) => void;
  onExportPNG: () => void;
  onExportPDF: () => void;
  onSwitchMode: (mode: WorkspaceMode) => void;
  onOpenTemplates: () => void;
  onFocusNode: (nodeId: string) => void;
  onFitView: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  nodes,
  mode,
  onAddNode,
  onAutoLayout,
  onExportPNG,
  onExportPDF,
  onSwitchMode,
  onOpenTemplates,
  onFocusNode,
  onFitView,
  onUndo,
  onRedo,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const commands: CommandItem[] = useMemo(() => {
    const base: CommandItem[] = [
      {
        id: 'add-node',
        group: 'Actions',
        label: 'Add new workflow node',
        hint: 'Insert onto canvas',
        shortcut: 'N',
        icon: <Plus size={15} className="text-blue-600" />,
        run: onAddNode,
      },
      {
        id: 'templates',
        group: 'Actions',
        label: 'Browse architecture templates',
        hint: '4 curated starter blueprints',
        icon: <LayoutTemplate size={15} className="text-slate-500" />,
        run: onOpenTemplates,
      },
      {
        id: 'toggle-mode',
        group: 'Actions',
        label: mode === 'interactive' ? 'Switch to Mermaid code editor' : 'Switch to Interactive canvas',
        icon: mode === 'interactive' ? <Code size={15} className="text-slate-500" /> : <MousePointer2 size={15} className="text-slate-500" />,
        run: () => onSwitchMode(mode === 'interactive' ? 'code' : 'interactive'),
      },
      {
        id: 'fit-view',
        group: 'Actions',
        label: 'Fit diagram to viewport',
        shortcut: '⇧1',
        icon: <Maximize2 size={15} className="text-slate-500" />,
        run: onFitView,
      },
      {
        id: 'undo',
        group: 'Actions',
        label: 'Undo last change',
        shortcut: '⌘Z',
        icon: <Undo2 size={15} className="text-slate-500" />,
        run: onUndo,
      },
      {
        id: 'redo',
        group: 'Actions',
        label: 'Redo change',
        shortcut: '⇧⌘Z',
        icon: <Redo2 size={15} className="text-slate-500" />,
        run: onRedo,
      },
      {
        id: 'layout-tb',
        group: 'Layout',
        label: 'Auto-layout: Top to Bottom (Hierarchical)',
        hint: 'Dagre TB',
        icon: <ArrowDownUp size={15} className="text-slate-500" />,
        run: () => onAutoLayout('TB'),
      },
      {
        id: 'layout-lr',
        group: 'Layout',
        label: 'Auto-layout: Left to Right (Pipeline)',
        hint: 'Dagre LR',
        icon: <ArrowLeftRight size={15} className="text-slate-500" />,
        run: () => onAutoLayout('LR'),
      },
      {
        id: 'export-png',
        group: 'Export',
        label: 'Export High-Res PNG (3x Retina)',
        hint: 'html2canvas',
        icon: <FileImage size={15} className="text-slate-500" />,
        run: onExportPNG,
      },
      {
        id: 'export-pdf',
        group: 'Export',
        label: 'Export High-Res PDF Document',
        hint: 'jsPDF',
        icon: <Download size={15} className="text-slate-500" />,
        run: onExportPDF,
      },
    ];

    const nodeCommands: CommandItem[] = nodes.map((n) => ({
      id: `node-${n.id}`,
      group: 'Nodes',
      label: n.data?.label || 'Untitled Node',
      hint: n.data?.subtitle || 'Jump to node',
      icon: <Crosshair size={15} className="text-slate-400" />,
      run: () => onFocusNode(n.id),
    }));

    return [...base, ...nodeCommands];
  }, [
    nodes,
    mode,
    onAddNode,
    onOpenTemplates,
    onSwitchMode,
    onFitView,
    onUndo,
    onRedo,
    onAutoLayout,
    onExportPNG,
    onExportPDF,
    onFocusNode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 12);
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        (c.hint && c.hint.toLowerCase().includes(q)) ||
        c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filtered, activeIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px] flex items-start justify-center pt-[14vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl shadow-slate-900/20 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100">
          <Search size={17} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search commands, layouts, or jump to a node..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
          />
          <kbd className="text-[11px] font-mono text-slate-400 px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 shrink-0">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[340px] overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No matching commands or nodes found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                    isSelected ? 'bg-blue-50 text-slate-950' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate">{item.label}</div>
                      {item.hint && (
                        <div className="text-[11px] text-slate-400 truncate">{item.hint}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-slate-400">{item.group}</span>
                    {item.shortcut ? (
                      <kbd className="text-[11px] font-mono text-slate-500 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                        {item.shortcut}
                      </kbd>
                    ) : (
                      isSelected && <CornerDownLeft size={13} className="text-blue-500" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Subtle Footer Hint */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>Use ↑ ↓ to navigate · Enter to execute</span>
          <span className="font-mono tabular-nums">{filtered.length} results</span>
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
