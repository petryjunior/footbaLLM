import React from 'react';
import { AISettings, GameState, Language, LLMProvider } from '../types/game';
import { t } from '../i18n';
import { X, KeyRound, RotateCcw, Download, Upload } from 'lucide-react';

interface SettingsModalProps {
  aiSettings: AISettings;
  state: GameState;
  onUpdateSettings: (s: AISettings) => void;
  onResetCareer: () => void;
  onImportSave: (s: GameState) => void;
  onClose: () => void;
}

const DEFAULT_MODELS: Record<LLMProvider, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openrouter: 'google/gemini-2.0-flash-exp:free',
  openai: 'gpt-4o-mini',
  demo: 'offline-demo',
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  aiSettings,
  state,
  onUpdateSettings,
  onResetCareer,
  onImportSave,
  onClose,
}) => {
  const handleImportSave = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as GameState;
        if (!parsed?.clubs || !parsed?.userClubId || !parsed?.fixtures) {
          throw new Error('invalid');
        }
        if (
          window.confirm(
            aiSettings.language === 'pt-BR'
              ? 'Carregar este save? O progresso atual será substituído.'
              : 'Load this save? Your current progress will be replaced.'
          )
        ) {
          onImportSave(parsed);
        }
      } catch {
        window.alert(
          aiSettings.language === 'pt-BR'
            ? 'Arquivo de save inválido.'
            : 'That file is not a valid Pax Football save.'
        );
      }
    };
    reader.readAsText(file);
  };

  const handleProviderChange = (provider: LLMProvider) => {
    onUpdateSettings({
      ...aiSettings,
      provider,
      model: DEFAULT_MODELS[provider],
    });
  };

  const handleExportSave = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pax-football-${state.userClubId}-w${state.week}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-emerald-400" />
            {t(aiSettings.language, 'settings_title')}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              {t(aiSettings.language, 'language_label')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['en', 'English (EN)'],
                  ['pt-BR', 'Português (Brasil)'],
                ] as [Language, string][]
              ).map(([langId, label]) => (
                <button
                  key={langId}
                  onClick={() => onUpdateSettings({ ...aiSettings, language: langId })}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    (aiSettings.language ?? 'en') === langId
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">LLM Provider</label>
            <select
              value={aiSettings.provider}
              onChange={(e) => handleProviderChange(e.target.value as LLMProvider)}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
            >
              <option value="gemini">Google Gemini API (Recommended — Cheap / Free Tier)</option>
              <option value="openrouter">OpenRouter (Any Model)</option>
              <option value="openai">OpenAI API</option>
              <option value="demo">Offline Demo Mode (No API Key Needed)</option>
            </select>
          </div>

          {aiSettings.provider !== 'demo' && (
            <>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">API Key</label>
                <input
                  type="password"
                  value={aiSettings.apiKey}
                  onChange={(e) => onUpdateSettings({ ...aiSettings, apiKey: e.target.value })}
                  placeholder={
                    aiSettings.provider === 'gemini'
                      ? 'AIzaSy...'
                      : aiSettings.provider === 'openrouter'
                      ? 'sk-or-...'
                      : 'sk-...'
                  }
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Saved only in your local browser storage and sent directly to your chosen provider.
                </p>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Model ID</label>
                <input
                  type="text"
                  value={aiSettings.model}
                  onChange={(e) => onUpdateSettings({ ...aiSettings, model: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-mono focus:outline-none focus:border-emerald-500"
                />
                {aiSettings.provider === 'gemini' && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash'].map((m) => (
                      <button
                        key={m}
                        onClick={() => onUpdateSettings({ ...aiSettings, model: m })}
                        className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
            <span className="text-slate-400">Session Token Usage</span>
            <span className="font-mono text-emerald-400">
              {state.totalTokensUsed.input.toLocaleString()} in /{' '}
              {state.totalTokensUsed.output.toLocaleString()} out
            </span>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportSave}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {aiSettings.language === 'pt-BR' ? 'Exportar save' : 'Export save'}
            </button>
            <label className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {aiSettings.language === 'pt-BR' ? 'Importar save' : 'Import save'}
              <input type="file" accept="application/json,.json" className="hidden" onChange={handleImportSave} />
            </label>
            <button
              onClick={() => {
                if (window.confirm('Start a brand new career and return to club selection?')) {
                  onResetCareer();
                }
              }}
              className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Career
            </button>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
