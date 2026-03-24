import { useState, useEffect } from 'react';
import { useStore } from '../../store';

export default function SettingsModal() {
  const { apiKey, setApiKey, settingsOpen, setSettingsOpen } = useStore();
  const [showKey, setShowKey] = useState(false);
  const [draft, setDraft] = useState(apiKey);

  // Sync draft with current apiKey when modal opens
  useEffect(() => {
    if (settingsOpen) setDraft(apiKey);
  }, [settingsOpen, apiKey]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, setSettingsOpen]);

  if (!settingsOpen) return null;

  function handleSave() {
    setApiKey(draft.trim());
    setSettingsOpen(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60"
        onClick={() => setSettingsOpen(false)}
      />

      {/* Modal */}
      <div className="relative bg-nlm-panel border border-nlm-border rounded-2xl w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-nlm-text">Settings</h2>
          <button
            onClick={() => setSettingsOpen(false)}
            className="text-nlm-text-secondary hover:text-nlm-text transition-colors p-1"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-nlm-text-secondary mb-1.5">
              Gemini API Key
            </label>
            {apiKey === 'ENV' ? (
              <div className="flex items-center gap-2 bg-nlm-surface border border-nlm-border rounded-lg px-3 py-2">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-green-400 shrink-0">
                  <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM6.5 7.75l1.25 1.25 2.75-2.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="text-sm text-nlm-text-secondary">API key provided by server</span>
              </div>
            ) : (
              <>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Enter your Gemini API key"
                    className="w-full bg-nlm-surface border border-nlm-border rounded-lg px-3 py-2 text-sm text-nlm-text focus:outline-none focus:border-nlm-blue placeholder-nlm-text-secondary/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-nlm-text-secondary hover:text-nlm-text"
                  >
                    {showKey ? 'Hide' : 'Show'}
                  </button>
                </div>
                <p className="text-[11px] text-nlm-text-secondary/60 mt-1.5">
                  Your key is stored locally in your browser and never sent to any server.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={() => setSettingsOpen(false)}
            className="px-4 py-2 text-sm text-nlm-text-secondary hover:text-nlm-text rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm bg-nlm-blue text-nlm-bg rounded-lg font-medium hover:bg-nlm-blue/90 transition-colors"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
