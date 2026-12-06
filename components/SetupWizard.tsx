import React from 'react';
import { ArrowRight, Cpu, Layers, Mic, Sparkles, X } from 'lucide-react';
import AiProviderSettings from './AiProviderSettings';
import type { ProviderStatus } from '../services/aiService';

interface SetupWizardProps {
  onDone: (status: ProviderStatus) => void;
  onSkip: () => void;
}

const STEPS = [
  {
    icon: <Cpu size={15} />,
    title: 'One endpoint',
    body: 'Point FlowSpeak at any OpenAI-compatible API — hosted or local.',
  },
  {
    icon: <Mic size={15} />,
    title: 'Voice and text',
    body: 'Describe a workflow by voice or prompt; get a structured diagram.',
  },
  {
    icon: <Layers size={15} />,
    title: 'Your key stays here',
    body: 'The key is stored on the server, not in the browser.',
  },
];

const SetupWizard: React.FC<SetupWizardProps> = ({ onDone, onSkip }) => {
  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr]">
          <aside className="bg-slate-950 text-white p-7 lg:p-8 flex flex-col justify-between gap-8">
            <div>
              <div className="flex items-center gap-2 text-blue-400">
                <Sparkles size={16} />
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">
                  First run setup
                </span>
              </div>
              <h1 className="font-display text-2xl font-bold mt-4 leading-tight">
                Connect your model.
              </h1>
              <p className="text-slate-400 text-[13px] leading-relaxed mt-2">
                FlowSpeak no longer bundles a provider. Choose the OpenAI-compatible API you
                already pay for — or a model running on this machine.
              </p>
            </div>

            <ul className="space-y-4">
              {STEPS.map((step) => (
                <li key={step.title} className="flex gap-3">
                  <span className="mt-0.5 h-7 w-7 rounded-lg bg-white/10 text-blue-300 flex items-center justify-center shrink-0">
                    {step.icon}
                  </span>
                  <span>
                    <span className="block text-[12.5px] font-semibold text-white">
                      {step.title}
                    </span>
                    <span className="block text-[11.5px] text-slate-400 leading-relaxed">
                      {step.body}
                    </span>
                  </span>
                </li>
              ))}
            </ul>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              You can change this at any time from Settings in the studio.
            </p>
          </aside>

          <section className="p-7 lg:p-8">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  AI provider
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Required for generation, expansion, and voice transcription.
                </p>
              </div>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Close setup"
                className="p-1.5 -mr-1 -mt-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <AiProviderSettings
              autoFocus
              onSaved={onDone}
            />

            <div className="flex items-center justify-between gap-3 pt-5 mt-5 border-t border-slate-100">
              <button
                type="button"
                onClick={onSkip}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
              >
                Configure later
              </button>
              <button
                type="button"
                onClick={onSkip}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors flex items-center gap-1.5"
              >
                <span>Continue</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default SetupWizard;
