import React, { useState, useRef, useEffect } from 'react';
import DiagramEditor, { DiagramEditorHandle } from './components/DiagramEditor';
import {
  Download,
  ChevronDown,
  FileImage,
  FileText,
  FileJson,
  Loader2,
} from 'lucide-react';
import { WorkspaceMode } from './types/diagram';
import SetupWizard from './components/SetupWizard';
import { getProviderStatus, type ProviderStatus } from './services/aiService';

const App: React.FC = () => {
  const [mode, setMode] = useState<WorkspaceMode>('interactive');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [setupDismissed, setSetupDismissed] = useState(
    () => sessionStorage.getItem('flowspeak_setup_dismissed') === '1'
  );

  useEffect(() => {
    let cancelled = false;
    getProviderStatus()
      .then((status) => {
        if (!cancelled) setProvider(status);
      })
      .catch(() => {
        if (!cancelled) setProvider(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dismissSetup = () => {
    sessionStorage.setItem('flowspeak_setup_dismissed', '1');
    setSetupDismissed(true);
  };

  const editorRef = useRef<DiagramEditorHandle>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#F8FAFC] text-slate-900 font-sans overflow-hidden">
      {/* Clean 3-Zone Studio Top Bar */}
      <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between gap-8 px-6 shrink-0 z-30">
        {/* Zone 1: Single-element Brand Wordmark */}
        <span className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 select-none">
          FlowSpeak
        </span>

        {/* Zone 2: 4 Clean Single-Line Navigation Controls */}
        <nav
          aria-label="Workspace navigation"
          className="flex items-center gap-7 text-[13.5px] font-medium text-slate-500"
        >
          <button
            type="button"
            onClick={() => setMode('interactive')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'interactive'
                ? 'border-blue-600 text-slate-950'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Canvas
          </button>
          <button
            type="button"
            onClick={() => setMode('code')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'code'
                ? 'border-blue-600 text-slate-950'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Mermaid
          </button>
          <button
            type="button"
            onClick={() => editorRef.current?.openTemplates()}
            className="py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Templates
          </button>
          <button
            type="button"
            onClick={() => editorRef.current?.openCommandPalette()}
            className="py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Commands
          </button>
        </nav>

        {/* Zone 3: Single Primary Action (High-Res Export Menu) */}
        <div ref={exportMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsExportOpen((prev) => !prev)}
            disabled={isExporting}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-semibold rounded-xl shadow-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {isExporting ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}
            <span>{isExporting ? 'Exporting...' : 'Export'}</span>
            <ChevronDown size={13} className="opacity-80" />
          </button>

          {isExportOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-2xl shadow-slate-900/12 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
                High-Resolution Export
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsExportOpen(false);
                  editorRef.current?.exportDiagram('png', 3);
                }}
                className="w-full px-2.5 py-2 text-left rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-[13px] font-medium text-slate-800">
                  <FileImage size={15} className="text-blue-600" />
                  <span>PNG Image</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">3x HD</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsExportOpen(false);
                  editorRef.current?.exportDiagram('pdf', 3);
                }}
                className="w-full px-2.5 py-2 text-left rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-[13px] font-medium text-slate-800">
                  <FileText size={15} className="text-rose-600" />
                  <span>PDF Document</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">Print</span>
              </button>

              <div className="my-1 border-t border-slate-100" />

              <button
                type="button"
                onClick={() => {
                  setIsExportOpen(false);
                  editorRef.current?.exportJSON();
                }}
                className="w-full px-2.5 py-2 text-left rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-[13px] font-medium text-slate-700">
                  <FileJson size={15} className="text-slate-400" />
                  <span>Project Backup</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">.json</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Studio Viewport */}
      <main className="flex-1 overflow-hidden relative">
        <DiagramEditor
          ref={editorRef}
          mode={mode}
          onModeChange={setMode}
          onExportStateChange={setIsExporting}
        />
      </main>

      {provider && !provider.configured && !setupDismissed && (
        <SetupWizard
          onDone={(status) => {
            setProvider(status);
            dismissSetup();
          }}
          onSkip={dismissSetup}
        />
      )}
    </div>
  );
};

export default App;