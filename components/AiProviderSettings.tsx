import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, KeyRound, Loader2, Plug, Save } from 'lucide-react';
import {
  getProviderStatus,
  saveProviderConfig,
  testProviderConnection,
  type ConnectionTestResult,
  type ProviderStatus,
} from '../services/aiService';

interface AiProviderSettingsProps {
  onSaved?: (status: ProviderStatus) => void;
  autoFocus?: boolean;
}

const PRESETS: { id: string; label: string; baseUrl: string; chatModel: string; transcriptionModel: string }[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    chatModel: 'gpt-4o-mini',
    transcriptionModel: 'whisper-1',
  },
  {
    id: 'ollama',
    label: 'Ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
    chatModel: 'llama3.2',
    transcriptionModel: '',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio',
    baseUrl: 'http://127.0.0.1:1234/v1',
    chatModel: 'local-model',
    transcriptionModel: '',
  },
];

const inputClass =
  'w-full bg-slate-50 text-slate-900 px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 focus:bg-white outline-none text-xs transition-colors';

const labelClass = 'text-xs font-semibold text-slate-700';

const AiProviderSettings: React.FC<AiProviderSettingsProps> = ({ onSaved, autoFocus }) => {
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [chatModel, setChatModel] = useState('');
  const [transcriptionModel, setTranscriptionModel] = useState('');
  const [imageModel, setImageModel] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [hasStoredKey, setHasStoredKey] = useState(false);

  const applyStatus = useCallback((next: ProviderStatus) => {
    setStatus(next);
    setBaseUrl(next.baseUrl || '');
    setChatModel(next.chatModel || '');
    setTranscriptionModel(next.transcriptionModel || '');
    setImageModel(next.imageModel || '');
    setHasStoredKey(next.hasApiKey);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getProviderStatus()
      .then((next) => {
        if (!cancelled) applyStatus(next);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not read settings.');
      });
    return () => {
      cancelled = true;
    };
  }, [applyStatus]);

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    setBaseUrl(preset.baseUrl);
    if (!chatModel.trim()) setChatModel(preset.chatModel);
    if (!transcriptionModel.trim()) setTranscriptionModel(preset.transcriptionModel);
    setTestResult(null);
    setMessage('');
    setError('');
  };

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    setError('');
    setMessage('');
    try {
      const result = await testProviderConnection({
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() || undefined,
      });
      setTestResult(result);
    } catch (err) {
      setTestResult({
        ok: false,
        status: 0,
        models: [],
        error: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    if (!baseUrl.trim()) {
      setError('Enter the provider base URL first.');
      return;
    }
    setIsSaving(true);
    setError('');
    setMessage('');
    try {
      const next = await saveProviderConfig({
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() || undefined,
        chatModel: chatModel.trim(),
        transcriptionModel: transcriptionModel.trim(),
        imageModel: imageModel.trim(),
      });
      applyStatus(next);
      setApiKey('');
      setMessage('Provider saved. AI features will use this endpoint.');
      onSaved?.(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearKey = async () => {
    setIsSaving(true);
    setError('');
    setMessage('');
    try {
      const next = await saveProviderConfig({
        baseUrl: baseUrl.trim(),
        clearApiKey: true,
        chatModel: chatModel.trim(),
        transcriptionModel: transcriptionModel.trim(),
        imageModel: imageModel.trim(),
      });
      applyStatus(next);
      setApiKey('');
      setMessage('Stored API key removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-400 mr-1">Quick fill:</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyPreset(preset)}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] font-medium text-slate-600 transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <label className={labelClass} htmlFor="ai-base-url">
          Base URL
        </label>
        <input
          id="ai-base-url"
          type="url"
          value={baseUrl}
          autoFocus={autoFocus}
          onChange={(e) => setBaseUrl(e.target.value)}
          className={inputClass}
          placeholder="https://api.openai.com/v1"
          spellCheck={false}
        />
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Any OpenAI-compatible API. Include the full API base path (usually ends in{' '}
          <span className="font-mono">/v1</span>). Works with OpenAI, OpenRouter, z.ai,
          vLLM, llama.cpp, Ollama, LM Studio, and self-hosted gateways.
        </p>
      </div>

      <div className="space-y-1.5">
        <label className={labelClass} htmlFor="ai-api-key">
          API key
        </label>
        <div className="relative">
          <KeyRound
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            id="ai-api-key"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className={`${inputClass} pl-9`}
            placeholder={
              hasStoredKey ? 'Key stored — leave blank to keep it' : 'Optional for local endpoints'
            }
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            Stored on the server in a private file; never sent back to the browser.
          </p>
          {hasStoredKey && (
            <button
              type="button"
              onClick={handleClearKey}
              disabled={isSaving}
              className="text-[11px] font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 whitespace-nowrap"
            >
              Remove stored key
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className={labelClass} htmlFor="ai-chat-model">
            Chat model
          </label>
          <input
            id="ai-chat-model"
            type="text"
            value={chatModel}
            onChange={(e) => setChatModel(e.target.value)}
            className={inputClass}
            placeholder="gpt-4o-mini"
            spellCheck={false}
          />
        </div>
        <div className="space-y-1.5">
          <label className={labelClass} htmlFor="ai-transcribe-model">
            Transcription model
          </label>
          <input
            id="ai-transcribe-model"
            type="text"
            value={transcriptionModel}
            onChange={(e) => setTranscriptionModel(e.target.value)}
            className={inputClass}
            placeholder="whisper-1"
            spellCheck={false}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className={labelClass} htmlFor="ai-image-model">
          Image model <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <input
          id="ai-image-model"
          type="text"
          value={imageModel}
          onChange={(e) => setImageModel(e.target.value)}
          className={inputClass}
          placeholder="gpt-image-1"
          spellCheck={false}
        />
        <p className="text-[11px] text-slate-500">
          Only used by image generation/editing. Leave blank if the endpoint does not serve
          images.
        </p>
      </div>

      {testResult && (
        <div
          className={`rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
            testResult.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            {testResult.ok ? <Check size={13} /> : <AlertCircle size={13} />}
            <span>
              {testResult.ok
                ? `Connected (HTTP ${testResult.status})`
                : `Connection failed${testResult.status ? ` (HTTP ${testResult.status})` : ''}`}
            </span>
          </div>
          {testResult.ok && testResult.models.length > 0 && (
            <p className="mt-1 font-mono text-[10.5px] text-emerald-700 break-words">
              {testResult.models.slice(0, 8).join(', ')}
              {testResult.models.length > 8 ? ` +${testResult.models.length - 8} more` : ''}
            </p>
          )}
          {!testResult.ok && testResult.error && <p className="mt-1">{testResult.error}</p>}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] text-rose-800 flex items-start gap-2">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-800 flex items-start gap-2">
          <Check size={13} className="mt-0.5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handleTest}
          disabled={isTesting || !baseUrl.trim()}
          className="px-3 py-2 rounded-xl text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 transition-colors flex items-center gap-1.5"
        >
          {isTesting ? <Loader2 size={13} className="animate-spin" /> : <Plug size={13} />}
          <span>{isTesting ? 'Testing...' : 'Test connection'}</span>
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || !baseUrl.trim()}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 transition-colors flex items-center gap-1.5"
        >
          {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          <span>{isSaving ? 'Saving...' : 'Save provider'}</span>
        </button>
      </div>

      {status?.source === 'env' && (
        <p className="text-[11px] text-slate-500">
          Currently configured from environment variables. Saving here writes a provider file
          that takes precedence.
        </p>
      )}
    </div>
  );
};

export default AiProviderSettings;
