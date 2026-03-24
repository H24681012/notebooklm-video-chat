import { useRef, useState } from 'react';
import { useStore } from '../../store';
import { generateSegments, generateAllMedia } from '../../services/gemini';
import { indexSources } from '../../services/sources';
import VideoPlayer from '../VideoPlayer';
import SegmentTimeline from '../SegmentTimeline';
import ComparisonView from '../ComparisonView';
import SourceChatPanel from '../SourceChatPanel';

export default function CenterPanel() {
  const {
    apiKey, segments,
    sourceText, sourceFiles,
    customizationPrompt, setCustomizationPrompt,
    isGenerating, setIsGenerating,
    isIndexing, setIsIndexing, setIndexProgress,
    isGeneratingMedia, setIsGeneratingMedia,
    setMediaProgress, updateSegmentMedia,
    setSegments, setSelectedIndex,
    setSourceChunks, setIndexedFullText,
    setError, setIsPlaying,
    error,
    indexProgress,
    addSourceFiles,
    videoCustomizeOpen, setVideoCustomizeOpen,
    activeTab, setActiveTab,
    currentEdit,
    _setAbortGeneration,
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [isGenerateBusy, setIsGenerateBusy] = useState(false);
  const hasSources = sourceText.trim().length > 0 || sourceFiles.length > 0;
  const busy = isIndexing || isGenerating || isGeneratingMedia || isGenerateBusy;
  const hasSegments = segments.length > 0;

  async function handleGenerate() {
    if (isGenerateBusy) return;
    if (!apiKey.trim()) {
      setError('Please enter your Gemini API key in Settings.');
      return;
    }
    if (!hasSources) {
      setError('Please add source material in the Sources panel.');
      return;
    }

    // Abort any previous generation
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    _setAbortGeneration(() => controller.abort());

    setIsGenerateBusy(true);
    setError(null);
    setIsPlaying(false);
    try {
      setIsIndexing(true);
      setIndexProgress('Extracting and indexing sources...');
      const { chunks, fullText } = await indexSources(apiKey, sourceText, sourceFiles, (msg) => setIndexProgress(msg));
      if (signal.aborted) return;
      setSourceChunks(chunks);
      setIndexedFullText(fullText);
      setIsIndexing(false);
      setIndexProgress('');

      setIsGenerating(true);
      const segs = await generateSegments(apiKey, fullText, customizationPrompt);
      if (signal.aborted) return;
      setSegments(segs);
      setSelectedIndex(0);
      setIsGenerating(false);
      setVideoCustomizeOpen(false);

      setIsGeneratingMedia(true);
      await generateAllMedia(apiKey, segs, (index, update) => {
        if (!signal.aborted) updateSegmentMedia(index, update);
      }, (msg) => setMediaProgress(msg), signal);
      if (!signal.aborted) {
        setMediaProgress('');
        setIsGeneratingMedia(false);
      }
    } catch (err) {
      if (signal.aborted) return;
      setError(err instanceof Error ? err.message : 'Generation failed.');
      setIsIndexing(false);
      setIsGenerating(false);
      setIsGeneratingMedia(false);
    } finally {
      setIsGenerateBusy(false);
    }
  }

  async function handleUploadFromCenter(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    try {
      const existingNames = new Set(sourceFiles.map((f) => f.name));
      const newFiles: Array<{ name: string; mimeType: string; base64: string; sizeBytes: number }> = [];
      for (const file of Array.from(files)) {
        if (existingNames.has(file.name)) continue;
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        const CHUNK = 8192;
        for (let i = 0; i < bytes.length; i += CHUNK) {
          binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
        }
        newFiles.push({ name: file.name, mimeType: file.type || 'application/octet-stream', base64: btoa(binary), sizeBytes: file.size });
      }
      if (newFiles.length > 0) addSourceFiles(newFiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read file.');
    }
    e.target.value = '';
  }

  return (
    <section className="flex-1 flex flex-col pane-container min-w-0 h-full overflow-hidden relative">
      {activeTab === 'video' && hasSegments ? (
        currentEdit && ['pending', 'reviewing', 'comparing'].includes(currentEdit.status) ? (
          /* COMPARISON / EDIT REVIEW MODE */
          <>
            <div className="p-4 flex items-center justify-between border-b border-nlm-border/30">
              <h2 className="text-sm font-semibold text-white">
                {currentEdit.status === 'pending' ? 'Refining...'
                  : currentEdit.status === 'reviewing'
                    ? (currentEdit.type === 'insert' ? 'Preview New Chapter' : 'Review Proposed Edit')
                    : 'Compare Original vs New'}
              </h2>
              {currentEdit.status === 'reviewing' && (
                <button
                  onClick={() => useStore.getState().rejectEdit()}
                  className="text-nlm-text-secondary hover:text-white transition-colors"
                >
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              )}
              {currentEdit.status === 'comparing' && (
                <button
                  onClick={() => useStore.getState().dismissComparison()}
                  className="text-nlm-text-secondary hover:text-white transition-colors"
                  title="Close comparison"
                >
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              )}
            </div>
            <div className="flex-1 flex items-center justify-center p-6">
              <ComparisonView fullWidth />
            </div>
          </>
        ) : (
          /* VIDEO MODE — also shown during 'accepted' (generating media) */
          <>
            <div className="p-4 flex items-center justify-between border-b border-nlm-border/30">
              <h2 className="text-sm font-semibold text-white">Video Overview</h2>
              <div className="flex items-center gap-3 text-nlm-text-secondary">
                <button onClick={() => setActiveTab('chat')} className="hover:text-white transition-colors">
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              </div>
            </div>

            {/* Toast: generating media for edit */}
            {currentEdit?.status === 'accepted' && (
              <div className="mx-4 mt-3 bg-nlm-blue/10 border border-nlm-blue/30 rounded-lg px-4 py-2 flex items-center gap-3 animate-fade-in">
                <span className="w-4 h-4 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin flex-shrink-0" />
                <span className="text-sm text-nlm-blue">Generating new media for your edit...</span>
              </div>
            )}

            {error && (
              <div className="mx-4 mt-3 bg-red-900/30 border border-red-800/50 rounded-lg px-4 py-2 flex items-center justify-between">
                <span className="text-sm text-red-300">{error}</span>
                <button onClick={() => setError(null)} className="text-red-400 hover:text-red-200 text-xs ml-4">dismiss</button>
              </div>
            )}
            <div className="flex-1 flex flex-col min-h-0 p-4">
              <VideoPlayer />
              <SegmentTimeline />
            </div>
          </>
        )
      ) : (
        /* NORMAL MODE */
        <>
          <div className="p-4 flex items-center justify-between border-b border-nlm-border/30">
            <h2 className="text-sm font-semibold text-white">Chat</h2>
            <div className="flex items-center gap-3 text-nlm-text-secondary">
              <span className="material-symbols-outlined text-sm cursor-pointer hover:text-white">more_vert</span>
            </div>
          </div>

          {error && (
            <div className="mx-4 mt-3 bg-red-900/30 border border-red-800/50 rounded-lg px-4 py-2 flex items-center justify-between">
              <span className="text-sm text-red-300">{error}</span>
              <button onClick={() => setError(null)} className="text-red-400 hover:text-red-200 text-xs ml-4">dismiss</button>
            </div>
          )}

          {/* Video customize overlay */}
          {videoCustomizeOpen && hasSources && (
            <div className="absolute inset-0 z-10 bg-nlm-bg/80 backdrop-blur-sm flex items-center justify-center p-6">
              <div className="w-full max-w-lg">
                {isIndexing && (
                  <div className="mb-4 bg-nlm-surface-dim border border-nlm-border rounded-xl px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="w-4 h-4 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
                      <span className="text-sm text-nlm-blue">{indexProgress}</span>
                    </div>
                  </div>
                )}
                {isGenerating && (
                  <div className="mb-4 bg-nlm-surface-dim border border-nlm-border rounded-xl px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="w-4 h-4 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
                      <span className="text-sm text-nlm-blue">Planning video chapters...</span>
                    </div>
                  </div>
                )}

                <div className="flex items-start justify-between mb-1">
                  <h2 className="text-lg font-headline font-bold text-white">Customize Video Overview</h2>
                  <button
                    onClick={() => setVideoCustomizeOpen(false)}
                    className="text-nlm-text-secondary hover:text-white transition-colors p-1 -mr-1 -mt-1"
                  >
                    <span className="material-symbols-outlined text-sm">close</span>
                  </button>
                </div>
                <p className="text-sm text-nlm-text-secondary mb-5">Optionally add instructions for the AI.</p>

                <textarea
                  value={customizationPrompt}
                  onChange={(e) => setCustomizationPrompt(e.target.value)}
                  placeholder="Optional: Add specific instructions..."
                  rows={3}
                  className="w-full bg-nlm-surface-dim border border-nlm-border rounded-xl p-3 text-sm text-white resize-none focus:outline-none focus:border-nlm-blue placeholder-nlm-muted mb-4"
                />

                <button
                  onClick={handleGenerate}
                  disabled={busy}
                  className="w-full py-3 rounded-full text-sm font-headline font-bold transition-colors flex items-center justify-center gap-2 bg-white text-black hover:bg-gray-200 disabled:bg-nlm-surface disabled:text-nlm-muted disabled:cursor-not-allowed"
                >
                  {busy ? (
                    <>
                      <span className="w-4 h-4 border-2 border-nlm-muted border-t-white rounded-full animate-spin" />
                      {isIndexing ? 'Indexing sources...' : isGenerating ? 'Planning chapters...' : 'Generating media...'}
                    </>
                  ) : (
                    'Generate'
                  )}
                </button>
              </div>
            </div>
          )}

          {hasSources ? (
            <SourceChatPanel />
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,text/plain,text/markdown,text/csv,image/png,image/jpeg,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm"
                  multiple
                  onChange={handleUploadFromCenter}
                  className="hidden"
                />
                <div className="w-12 h-12 bg-nlm-hover rounded-lg flex items-center justify-center mb-6 mx-auto text-nlm-blue">
                  <span className="material-symbols-outlined text-2xl">upload</span>
                </div>
                <h2 className="text-2xl font-headline font-bold text-white mb-6 tracking-tight">Add a source to get started</h2>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-8 py-2.5 rounded-full border border-nlm-border text-white text-sm font-medium hover:bg-nlm-hover transition-colors"
                >
                  Upload a source
                </button>
              </div>
            </div>
          )}

          {!hasSources && (
            <div className="px-6 py-3">
              <p className="text-[10px] text-center text-nlm-muted">NotebookLM can be inaccurate; please double check its responses.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
