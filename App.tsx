import React from 'react';
import DiagramEditor from './components/DiagramEditor';
import { Layers, Command } from 'lucide-react';

const App: React.FC = () => {
  return (
    <div className="h-screen w-screen flex flex-col bg-slate-200 text-slate-900 font-sans overflow-hidden">
      {/* Professional Top Bar - Softer Grey */}
      <header className="h-14 bg-slate-100 border-b border-slate-300 flex items-center justify-between px-6 shadow-sm z-10">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-blue-700 rounded-md shadow-sm">
             <Layers className="text-white" size={20} />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-700">
            FlowSpeak
          </span>
          <span className="ml-4 px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-xs font-medium border border-slate-300">
            v1.1 Enterprise
          </span>
        </div>
        
        <div className="flex items-center gap-4 text-sm text-slate-500">
          <div className="hidden md:flex items-center gap-2">
            <span className="flex items-center gap-1 bg-slate-200 px-2 py-1 rounded border border-slate-300 shadow-sm">
               <Command size={12} /> + K
            </span>
            <span>to search</span>
          </div>
          <div className="h-8 w-8 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-bold shadow-sm">
            FS
          </div>
        </div>
      </header>

      {/* Main Content Area - Single View */}
      <main className="flex-1 overflow-hidden relative">
        <DiagramEditor />
      </main>
    </div>
  );
};

export default App;