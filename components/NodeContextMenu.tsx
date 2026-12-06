import React, { useEffect, useRef } from 'react';
import { Copy, Trash2, Sparkles, Pencil, Check } from 'lucide-react';
import { NODE_COLOR_LIST, NodeColorKey } from '../types/diagram';

export interface ContextMenuState {
  nodeId: string;
  selectedNodeIds: string[];
  nodeLabel: string;
  currentColor: NodeColorKey;
  x: number;
  y: number;
}

interface NodeContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
  onDuplicate: (nodeIds: string[]) => void;
  onDelete: (nodeIds: string[]) => void;
  onChangeColor: (nodeIds: string[], color: NodeColorKey) => void;
  onEditLabel: (nodeId: string) => void;
  onExpandWithAI: (nodeId: string) => void;
}

const MENU_WIDTH = 236;
const MENU_HEIGHT = 276;

const NodeContextMenu: React.FC<NodeContextMenuProps> = ({
  menu,
  onClose,
  onDuplicate,
  onDelete,
  onChangeColor,
  onEditLabel,
  onExpandWithAI,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const targetIds =
    menu.selectedNodeIds.length > 1 && menu.selectedNodeIds.includes(menu.nodeId)
      ? menu.selectedNodeIds
      : [menu.nodeId];

  const isMulti = targetIds.length > 1;

  // Clamp coordinates so menu stays inside viewport
  const left = Math.min(
    Math.max(12, menu.x),
    Math.max(12, window.innerWidth - MENU_WIDTH - 12)
  );
  const top = Math.min(
    Math.max(12, menu.y),
    Math.max(12, window.innerHeight - MENU_HEIGHT - 12)
  );

  return (
    <div
      ref={menuRef}
      style={{ top, left, width: MENU_WIDTH }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 bg-white rounded-xl border border-slate-200 shadow-2xl shadow-slate-900/12 py-1.5 select-none animate-in fade-in zoom-in-95 duration-150"
      role="menu"
      aria-label="Node actions"
    >
      {/* Context Header */}
      <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 truncate">
          {isMulti ? `${targetIds.length} nodes selected` : menu.nodeLabel}
        </span>
      </div>

      {/* Color Swatch Picker */}
      <div className="px-3 py-2.5 border-b border-slate-100">
        <div className="text-[11px] font-medium text-slate-400 mb-2">
          Node color
        </div>
        <div className="flex items-center justify-between gap-1.5">
          {NODE_COLOR_LIST.map((color) => {
            const isActive = menu.currentColor === color.key && !isMulti;
            return (
              <button
                key={color.key}
                type="button"
                onClick={() => {
                  onChangeColor(targetIds, color.key);
                  onClose();
                }}
                title={color.name}
                aria-label={`Set color to ${color.name}`}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
                  isActive ? 'ring-2 ring-slate-900 ring-offset-1' : 'border border-black/10'
                }`}
                style={{ backgroundColor: color.swatch }}
              >
                {isActive && <Check size={13} className="text-white stroke-[2.5]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Node Actions */}
      <div className="p-1">
        {!isMulti && (
          <button
            type="button"
            onClick={() => {
              onEditLabel(menu.nodeId);
              onClose();
            }}
            className="w-full px-2.5 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 rounded-lg flex items-center justify-between transition-colors"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Pencil size={14} className="text-slate-400" />
              Rename node
            </span>
            <span className="text-[11px] font-mono text-slate-400">Dbl-click</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onDuplicate(targetIds);
            onClose();
          }}
          className="w-full px-2.5 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 rounded-lg flex items-center justify-between transition-colors"
          role="menuitem"
        >
          <span className="flex items-center gap-2.5">
            <Copy size={14} className="text-slate-400" />
            {isMulti ? `Duplicate ${targetIds.length} nodes` : 'Duplicate node'}
          </span>
          <span className="text-[11px] font-mono text-slate-400">⌘D</span>
        </button>

        {!isMulti && (
          <button
            type="button"
            onClick={() => {
              onExpandWithAI(menu.nodeId);
              onClose();
            }}
            className="w-full px-2.5 py-2 text-left text-[13px] font-medium text-blue-700 hover:bg-blue-50 rounded-lg flex items-center justify-between transition-colors"
            role="menuitem"
          >
            <span className="flex items-center gap-2.5">
              <Sparkles size={14} className="text-blue-600" />
              Expand sub-steps
            </span>
            <span className="text-[11px] font-mono text-blue-500">AI</span>
          </button>
        )}
      </div>

      {/* Destructive Action */}
      <div className="p-1 border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            onDelete(targetIds);
            onClose();
          }}
          className="w-full px-2.5 py-2 text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-between transition-colors"
          role="menuitem"
        >
          <span className="flex items-center gap-2.5">
            <Trash2 size={14} className="text-rose-500" />
            {isMulti ? `Delete ${targetIds.length} nodes` : 'Delete node'}
          </span>
          <span className="text-[11px] font-mono text-rose-400">⌫</span>
        </button>
      </div>
    </div>
  );
};

export default NodeContextMenu;
