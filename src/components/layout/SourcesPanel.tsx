import { useRef, useState } from 'react';
import { Plus, FileText, Search, Globe, Zap } from 'lucide-react';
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
    <div className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-white text-sm">Sources</h2>
        <button className="text-slate-400 hover:text-white transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h8m-8 6h16" />
          </svg>
        </button>
      </div>

      {/* Add Sources Button */}
      <div className="px-4 py-4 border-b border-slate-800">
        <input
          ref={fileInputRef}
          type="file"
          accept={fileAcceptString()}
          multiple
          onChange={handleFileUpload}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors text-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add sources</span>
        </button>
      </div>

      {/* Search */}
      <div className="px-4 py-4 border-b border-slate-800">
        <div className="flex items-center gap-2 bg-slate-800 rounded-lg px-3 py-2 mb-3">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search the web for new sources"
            className="flex-1 bg-transparent text-white placeholder:text-slate-500 outline-none text-sm"
          />
        </div>

        <div className="flex gap-2">
          <button className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 rounded-full text-xs text-slate-300 hover:bg-slate-700 transition-colors">
            <Globe className="w-3 h-3" />
            <span>Web</span>
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          <button className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 rounded-full text-xs text-slate-300 hover:bg-slate-700 transition-colors">
            <Zap className="w-3 h-3" />
            <span>Fast Research</span>
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Paste text toggle (when empty) */}
      {allSources === 0 && (
        <div className="px-4 pt-2">
          <button
            onClick={() => setShowTextInput(!showTextInput)}
            className="w-full text-center text-xs text-slate-500 hover:text-slate-300 transition-colors py-1"
          >
            {showTextInput ? 'Hide text input' : 'Paste copied text'}
          </button>
          {showTextInput && (
            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Paste text here..."
              rows={4}
              className="w-full mt-2 bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-white resize-y focus:outline-none focus:border-blue-500 placeholder:text-slate-500"
            />
          )}
        </div>
      )}

      {/* Select all */}
      {sourceFiles.length > 0 && (
        <div className="px-4 py-2 border-b border-slate-800">
          <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer hover:text-white">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleSelectAll}
              className="accent-blue-500 w-3.5 h-3.5"
            />
            Select all
          </label>
        </div>
      )}

      {/* File list */}
      <div className="flex-1 overflow-y-auto">
        {sourceFiles.length > 0 && (
          <div className="p-2 space-y-1">
            {sourceFiles.map((f) => (
              <div
                key={f.name}
                className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-800 transition-colors group"
              >
                <input
                  type="checkbox"
                  checked={selectedFiles.has(f.name)}
                  onChange={() => toggleSelectFile(f.name)}
                  className="accent-blue-500 w-3.5 h-3.5 shrink-0"
                />
                <FileText className="w-4 h-4 text-red-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-white truncate">{f.name}</p>
                  <p className="text-[10px] text-slate-500">
                    {ACCEPTED_TYPES[f.mimeType] ?? 'FILE'} &middot; {formatSize(f.sizeBytes)}
                  </p>
                </div>
                <button
                  onClick={() => removeSourceFile(f.name)}
                  className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-400 transition-all p-0.5"
                  title="Remove"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Pasted text indicator */}
        {sourceText.trim() && (
          <div className="px-4 py-2">
            <div className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-800 transition-colors">
              <FileText className="w-4 h-4 text-blue-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-white truncate">Copied text</p>
                <p className="text-[10px] text-slate-500">{sourceText.trim().length} chars</p>
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {allSources === 0 && !showTextInput && (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center">
              <FileText className="w-12 h-12 text-slate-700 mx-auto mb-3" />
              <p className="text-slate-400 text-sm mb-2 font-medium">Saved sources will appear here</p>
              <p className="text-slate-600 text-xs leading-relaxed">
                Click Add source above to add PDFs, websites, text, videos, or audio files. Or import a file directly from Google Drive.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
