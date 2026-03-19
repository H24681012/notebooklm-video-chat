import { useRef, useState } from 'react';
import { useStore } from '../../store';
import type { SourceFile } from '../../types';

const ACCEPTED_TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  'text/plain': 'TXT',
  'text/markdown': 'MD',
  'text/csv': 'CSV',
  'image/png': 'PNG',
  'image/jpeg': 'JPG',
  'image/webp': 'WEBP',
  'audio/mpeg': 'MP3',
  'audio/wav': 'WAV',
  'video/mp4': 'MP4',
  'video/webm': 'WEBM',
};

function fileAcceptString(): string {
  return Object.keys(ACCEPTED_TYPES).join(',');
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function SourcesPanel() {
  const {
    sourceFiles, addSourceFiles, removeSourceFile,
    sourceText, setSourceText,
    sourcesCollapsed,
  } = useStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [showTextInput, setShowTextInput] = useState(false);

  if (sourcesCollapsed) return null;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    const newFiles: SourceFile[] = [];
    for (const file of Array.from(files)) {
      if (sourceFiles.some((f) => f.name === file.name)) continue;
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      const CHUNK = 8192;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
      }
      newFiles.push({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64: btoa(binary),
        sizeBytes: file.size,
      });
    }
    if (newFiles.length > 0) addSourceFiles(newFiles);
    e.target.value = '';
  }

  function toggleSelectFile(name: string) {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedFiles.size === sourceFiles.length && sourceFiles.length > 0) {
      setSelectedFiles(new Set());
    } else {
      setSelectedFiles(new Set(sourceFiles.map((f) => f.name)));
    }
  }

  const allSources = sourceFiles.length + (sourceText.trim() ? 1 : 0);
  const allSelected = sourceFiles.length > 0 && selectedFiles.size === sourceFiles.length;

  return (
    <section className="w-80 flex flex-col pane-container overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept={fileAcceptString()}
        multiple
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Header */}
      <div className="p-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Sources</h2>
        <span className="material-symbols-outlined text-nlm-text-secondary text-sm cursor-pointer hover:text-white transition-colors">
          dock_to_left
        </span>
      </div>

      {/* Add Sources + Search */}
      <div className="px-4 space-y-4">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2.5 rounded-full border border-nlm-border text-nlm-text-secondary text-xs font-medium flex items-center justify-center gap-2 hover:bg-nlm-hover transition-colors"
        >
          <span className="material-symbols-outlined text-xs">add</span>
          Add sources
        </button>

        <div className="flex flex-col gap-2 p-3 bg-nlm-surface-dim border border-nlm-border rounded-2xl">
          <div className="flex items-center gap-2 text-nlm-text-secondary">
            <span className="material-symbols-outlined text-sm">search</span>
            <input
              type="text"
              placeholder="Search the web for new sources"
              className="bg-transparent border-none p-0 text-sm focus:ring-0 focus:outline-none placeholder-nlm-text-secondary w-full text-white"
            />
          </div>
          <div className="flex items-center gap-2 mt-1">
            <button className="flex items-center gap-1 px-2 py-1 rounded-full border border-nlm-border text-[10px] font-medium text-white hover:bg-nlm-hover transition-colors">
              <span className="material-symbols-outlined text-sm">public</span>
              Web
              <span className="material-symbols-outlined text-xs">expand_more</span>
            </button>
            <button className="flex items-center gap-1 px-2 py-1 rounded-full border border-nlm-border text-[10px] font-medium text-white hover:bg-nlm-hover transition-colors">
              <span className="material-symbols-outlined text-sm">bolt</span>
              Fast Research
              <span className="material-symbols-outlined text-xs">expand_more</span>
            </button>
          </div>
        </div>
      </div>

      {/* Paste text toggle */}
      {allSources === 0 && (
        <div className="px-4 pt-3">
          <button
            onClick={() => setShowTextInput(!showTextInput)}
            className="w-full text-center text-xs text-nlm-muted hover:text-nlm-text-secondary transition-colors py-1"
          >
            {showTextInput ? 'Hide text input' : 'Paste copied text'}
          </button>
          {showTextInput && (
            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Paste text here..."
              rows={4}
              className="w-full mt-2 bg-nlm-surface-dim border border-nlm-border rounded-xl p-2 text-xs text-white resize-y focus:outline-none focus:border-nlm-blue placeholder-nlm-muted"
            />
          )}
        </div>
      )}

      {/* Select all */}
      {sourceFiles.length > 0 && (
        <div className="px-4 py-2">
          <label className="flex items-center gap-2 text-xs text-nlm-text-secondary cursor-pointer hover:text-white">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleSelectAll}
              className="accent-nlm-blue w-3.5 h-3.5"
            />
            Select all
          </label>
        </div>
      )}

      {/* File list */}
      <div className="flex-1 overflow-y-auto">
        {sourceFiles.length > 0 && (
          <div className="px-2 space-y-1">
            {sourceFiles.map((f) => (
              <div
                key={f.name}
                className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-nlm-hover transition-colors group"
              >
                <input
                  type="checkbox"
                  checked={selectedFiles.has(f.name)}
                  onChange={() => toggleSelectFile(f.name)}
                  className="accent-nlm-blue w-3.5 h-3.5 shrink-0"
                />
                <span className="material-symbols-outlined text-red-400 text-base shrink-0">description</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-white truncate">{f.name}</p>
                  <p className="text-[10px] text-nlm-muted">
                    {ACCEPTED_TYPES[f.mimeType] ?? 'FILE'} &middot; {formatSize(f.sizeBytes)}
                  </p>
                </div>
                <button
                  onClick={() => removeSourceFile(f.name)}
                  className="opacity-0 group-hover:opacity-100 text-nlm-muted hover:text-red-400 transition-all p-0.5"
                  title="Remove"
                >
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {sourceText.trim() && (
          <div className="px-4 py-2">
            <div className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-nlm-hover transition-colors">
              <span className="material-symbols-outlined text-nlm-blue text-base shrink-0">description</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-white truncate">Copied text</p>
                <p className="text-[10px] text-nlm-muted">{sourceText.trim().length} chars</p>
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {allSources === 0 && !showTextInput && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <span className="material-symbols-outlined text-nlm-text-secondary text-3xl mb-4">description</span>
            <h3 className="text-sm font-semibold text-white mb-2">Saved sources will appear here</h3>
            <p className="text-[11px] text-nlm-text-secondary leading-relaxed max-w-[200px]">
              Click Add source above to add PDFs, websites, text, videos, or audio files. Or import a file directly from Google Drive.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
