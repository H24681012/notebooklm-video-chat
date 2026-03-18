import { useRef } from 'react';
import { Plus, Sparkles, MoreVertical, X } from 'lucide-react';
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
    <div className="flex-1 flex flex-col bg-slate-950 min-w-0 h-full">
      {activeTab === 'video' && allMediaReady ? (
        currentEdit?.status === 'reviewing' ? (
          /* COMPARISON MODE: full-width review in center */
          <>
            <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between">
              <h2 className="text-white text-sm font-medium">Review Proposed Edit</h2>
              <button
                onClick={() => setActiveTab('chat')}
                className="text-slate-400 hover:text-white transition-colors p-1"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 flex items-center justify-center p-6">
              <ComparisonView fullWidth />
            </div>
          </>
        ) : (
          /* VIDEO MODE: large player fills center */
          <>
            <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between">
              <h2 className="text-white text-sm font-medium">Video Overview</h2>
              <button
                onClick={() => setActiveTab('chat')}
                className="text-slate-400 hover:text-white transition-colors p-1"
                title="Close video"
              >
                <X className="w-4 h-4" />
              </button>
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
        /* NORMAL MODE: sources flow (upload / sources ready / customize card) */
        <>
          <div className="bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between">
            <span className="px-4 py-3 text-sm text-white border-b-2 border-blue-500">Chat</span>
            <div className="flex items-center gap-2">
              <button className="text-slate-400 hover:text-white transition-colors p-2">
                <MoreVertical className="w-4 h-4" />
              </button>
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
                    <div className="mb-4 bg-slate-900 border border-slate-800 rounded-lg px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm text-purple-300">{indexProgress}</span>
                      </div>
                    </div>
                  )}
                  {isGenerating && (
                    <div className="mb-4 bg-slate-900 border border-slate-800 rounded-lg px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm text-blue-400">Planning video segments...</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start justify-between mb-1">
                    <h2 className="text-lg font-semibold text-white">Customize Video Overview</h2>
                    <button
                      onClick={() => setVideoCustomizeOpen(false)}
                      className="text-slate-400 hover:text-white transition-colors p-1 -mr-1 -mt-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm text-slate-400 mb-5">Choose a format and optionally add instructions for the AI.</p>

                  <div className="grid grid-cols-3 gap-2 mb-5">
                    {FORMAT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setVideoFormat(opt.value)}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          videoFormat === opt.value
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-slate-700 bg-slate-800 hover:bg-slate-700'
                        }`}
                      >
                        <p className={`text-sm font-medium ${videoFormat === opt.value ? 'text-blue-400' : 'text-white'}`}>{opt.label}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                      </button>
                    ))}
                  </div>

                  <textarea
                    value={customizationPrompt}
                    onChange={(e) => setCustomizationPrompt(e.target.value)}
                    placeholder="Optional: Add specific instructions..."
                    rows={3}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white resize-none focus:outline-none focus:border-blue-500 placeholder:text-slate-500 mb-4"
                  />

                  <button
                    onClick={handleGenerate}
                    disabled={busy}
                    className="w-full py-3 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2 bg-blue-500 text-white hover:bg-blue-600 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed"
                  >
                    {busy ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        {isIndexing ? 'Indexing sources...' : isGenerating ? 'Planning segments...' : 'Generating media...'}
                      </>
                    ) : (
                      'Generate'
                    )}
                  </button>
                </div>
              ) : (
                <div className="text-center">
                  <div className="inline-flex items-center justify-center w-12 h-12 bg-blue-500/10 rounded-full mb-4">
                    <Sparkles className="w-6 h-6 text-blue-400" />
                  </div>
                  <h2 className="text-slate-300 text-base mb-2">Your sources are ready</h2>
                  <p className="text-slate-500 text-sm">Select an output type in Studio to get started.</p>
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
                <div className="inline-flex items-center justify-center w-12 h-12 bg-blue-500/10 rounded-full mb-4">
                  <Sparkles className="w-6 h-6 text-blue-400" />
                </div>
                <h2 className="text-slate-300 text-base mb-4">Add a source to get started</h2>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors text-sm"
                >
                  Upload a source
                </button>
              </div>
            </div>
          )}

          <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3 text-sm">
              <span className="text-slate-500">{hasSources ? 'Start typing...' : 'Upload a source to get started'}</span>
              <div className="flex items-center gap-2 text-slate-600">
                <span>{sourceCount} source{sourceCount !== 1 ? 's' : ''}</span>
              </div>
            </div>
            <button className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors text-sm">
              <Plus className="w-4 h-4" />
              <span>Add note</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
