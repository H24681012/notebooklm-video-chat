import { useRef } from 'react';
import { useStore } from '../../store';
import { generateSegments, generateAllMedia } from '../../services/gemini';
import { indexSources } from '../../services/sources';
import VideoPlayer from '../VideoPlayer';
import ComparisonView from '../ComparisonView';

const FORMAT_OPTIONS: { value: 'cinematic' | 'explainer' | 'brief'; label: string; desc: string }[] = [
  { value: 'cinematic', label: 'Cinematic', desc: 'Visually rich, documentary style' },
  { value: 'explainer', label: 'Explainer', desc: 'Clear diagrams, step-by-step' },
  { value: 'brief', label: 'Brief', desc: 'Short and to the point' },
];

export default function CenterPanel() {
  const {
    apiKey, segments,
    sourceText, sourceFiles,
    videoFormat, setVideoFormat,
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
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasSources = sourceText.trim().length > 0 || sourceFiles.length > 0;
  const busy = isIndexing || isGenerating || isGeneratingMedia;
  const sourceCount = sourceFiles.length + (sourceText.trim() ? 1 : 0);
  const hasSegments = segments.length > 0;
  const allMediaReady = hasSegments && segments.every(s => s.mediaStatus === 'ready');

  async function handleGenerate() {
    if (!apiKey.trim()) {
      setError('Please enter your Gemini API key in Settings.');
      return;
    }
    if (!hasSources) {
      setError('Please add source material in the Sources panel.');
      return;
    }
    setError(null);
    setIsPlaying(false);
    try {
      setIsIndexing(true);
      setIndexProgress('Extracting and indexing sources...');
      const { chunks, fullText } = await indexSources(apiKey, sourceText, sourceFiles, (msg) => setIndexProgress(msg));
      setSourceChunks(chunks);
      setIndexedFullText(fullText);
      setIsIndexing(false);
      setIndexProgress('');

      setIsGenerating(true);
      const segs = await generateSegments(apiKey, fullText);
      setSegments(segs);
      setSelectedIndex(0);
      setIsGenerating(false);
      setVideoCustomizeOpen(false);

      setIsGeneratingMedia(true);
      await generateAllMedia(apiKey, segs, (index, update) => updateSegmentMedia(index, update), (msg) => setMediaProgress(msg));
      setMediaProgress('');
      setIsGeneratingMedia(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
      setIsIndexing(false);
      setIsGenerating(false);
      setIsGeneratingMedia(false);
    }
  }

  async function handleUploadFromCenter(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    const newFiles: Array<{ name: string; mimeType: string; base64: string; sizeBytes: number }> = [];
    for (const file of Array.from(files)) {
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
    e.target.value = '';
  }

  return (
    <section className="flex-1 flex flex-col pane-container min-w-0 h-full overflow-hidden relative">
      {activeTab === 'video' && allMediaReady ? (
        currentEdit?.status === 'reviewing' ? (
          /* COMPARISON MODE */
          <>
            <div className="p-4 flex items-center justify-between border-b border-nlm-border/30">
              <h2 className="text-sm font-semibold text-white">Review Proposed Edit</h2>
              <button
                onClick={() => setActiveTab('chat')}
                className="text-nlm-text-secondary hover:text-white transition-colors"
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>
            <div className="flex-1 flex items-center justify-center p-6">
              <ComparisonView fullWidth />
            </div>
          </>
        ) : (
          /* VIDEO MODE */
          <>
            <div className="p-4 flex items-center justify-between border-b border-nlm-border/30">
              <h2 className="text-sm font-semibold text-white">Video Overview</h2>
              <div className="flex items-center gap-3 text-nlm-text-secondary">
                <span className="material-symbols-outlined text-sm cursor-pointer hover:text-white">tune</span>
                <button onClick={() => setActiveTab('chat')} className="hover:text-white transition-colors">
                  <span className="material-symbols-outlined text-sm">close</span>
                </button>
              </div>
            </div>
            {error && (
              <div className="mx-4 mt-3 bg-red-900/30 border border-red-800/50 rounded-lg px-4 py-2 flex items-center justify-between">
                <span className="text-sm text-red-300">{error}</span>
                <button onClick={() => setError(null)} className="text-red-400 hover:text-red-200 text-xs ml-4">dismiss</button>
              </div>
            )}
            <div className="flex-1 flex flex-col min-h-0 p-4">
              <VideoPlayer />
            </div>
          </>
        )
      ) : (
        /* NORMAL MODE */
        <>
          <div className="p-4 flex items-center justify-between border-b border-nlm-border/30">
            <h2 className="text-sm font-semibold text-white">Chat</h2>
            <div className="flex items-center gap-3 text-nlm-text-secondary">
              <span className="material-symbols-outlined text-sm cursor-pointer hover:text-white">tune</span>
              <span className="material-symbols-outlined text-sm cursor-pointer hover:text-white">more_vert</span>
            </div>
          </div>

          {error && (
            <div className="mx-4 mt-3 bg-red-900/30 border border-red-800/50 rounded-lg px-4 py-2 flex items-center justify-between">
              <span className="text-sm text-red-300">{error}</span>
              <button onClick={() => setError(null)} className="text-red-400 hover:text-red-200 text-xs ml-4">dismiss</button>
            </div>
          )}

          {hasSources ? (
            <div className="flex-1 flex items-center justify-center p-6">
              {videoCustomizeOpen ? (
                <div className="w-full max-w-lg">
                  {isIndexing && (
                    <div className="mb-4 bg-nlm-surface-dim border border-nlm-border rounded-xl px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm text-purple-300">{indexProgress}</span>
                      </div>
                    </div>
                  )}
                  {isGenerating && (
                    <div className="mb-4 bg-nlm-surface-dim border border-nlm-border rounded-xl px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-4 h-4 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm text-nlm-blue">Planning video segments...</span>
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
                  <p className="text-sm text-nlm-text-secondary mb-5">Choose a format and optionally add instructions for the AI.</p>

                  <div className="grid grid-cols-3 gap-2 mb-5">
                    {FORMAT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setVideoFormat(opt.value)}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          videoFormat === opt.value
                            ? 'border-nlm-blue bg-nlm-blue/10'
                            : 'border-nlm-border bg-nlm-surface hover:bg-nlm-hover'
                        }`}
                      >
                        <p className={`text-sm font-medium ${videoFormat === opt.value ? 'text-nlm-blue' : 'text-white'}`}>{opt.label}</p>
                        <p className="text-[11px] text-nlm-muted mt-0.5">{opt.desc}</p>
                      </button>
                    ))}
                  </div>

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
                        {isIndexing ? 'Indexing sources...' : isGenerating ? 'Planning segments...' : 'Generating media...'}
                      </>
                    ) : (
                      'Generate'
                    )}
                  </button>
                </div>
              ) : (
                <div className="text-center">
                  <div className="w-12 h-12 bg-nlm-hover rounded-lg flex items-center justify-center mb-6 mx-auto text-nlm-blue">
                    <span className="material-symbols-outlined text-2xl">upload</span>
                  </div>
                  <h2 className="text-2xl font-headline font-bold text-white mb-2 tracking-tight">Your sources are ready</h2>
                  <p className="text-nlm-text-secondary text-sm">Select Video Overview in Studio to get started.</p>
                </div>
              )}
            </div>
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

          {/* Bottom input bar */}
          <div className="p-6">
            <div className="max-w-3xl mx-auto flex items-center gap-3 bg-nlm-surface-dim border border-nlm-border rounded-2xl px-5 py-3 shadow-xl">
              <input
                className="flex-1 bg-transparent border-none text-sm focus:ring-0 focus:outline-none text-nlm-text-secondary"
                disabled
                placeholder={hasSources ? 'Start typing...' : 'Upload a source to get started'}
                type="text"
              />
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-nlm-muted">{sourceCount} source{sourceCount !== 1 ? 's' : ''}</span>
                <button className="w-8 h-8 bg-white rounded-full flex items-center justify-center text-black">
                  <span className="material-symbols-outlined text-sm font-bold">arrow_forward</span>
                </button>
              </div>
            </div>
            <p className="text-[10px] text-center text-nlm-muted mt-4">NotebookLM can be inaccurate; please double check its responses.</p>
          </div>
        </>
      )}
    </section>
  );
}
