import { create } from 'zustand';
import { generateSegmentImage, generateSegmentAudio } from './services/gemini';
import type { Segment, ChatMessage, SegmentEdit, SourceFile, SourceChunk } from './types';

interface VideoStore {
  apiKey: string;
  setApiKey: (key: string) => void;

  // UI layout state
  sourcesCollapsed: boolean;
  toggleSourcesCollapsed: () => void;
  studioCollapsed: boolean;
  toggleStudioCollapsed: () => void;
  activeTab: 'chat' | 'video';
  setActiveTab: (tab: 'chat' | 'video') => void;
  videoCustomizeOpen: boolean;
  setVideoCustomizeOpen: (v: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (v: boolean) => void;
  videoFormat: 'cinematic' | 'explainer' | 'brief';
  setVideoFormat: (f: 'cinematic' | 'explainer' | 'brief') => void;
  customizationPrompt: string;
  setCustomizationPrompt: (p: string) => void;

  sourceText: string;
  setSourceText: (text: string) => void;
  sourceFiles: SourceFile[];
  addSourceFiles: (files: SourceFile[]) => void;
  removeSourceFile: (name: string) => void;
  clearSources: () => void;

  // Indexed source chunks (embeddings)
  sourceChunks: SourceChunk[];
  setSourceChunks: (chunks: SourceChunk[]) => void;
  indexedFullText: string;
  setIndexedFullText: (text: string) => void;
  isIndexing: boolean;
  setIsIndexing: (v: boolean) => void;
  indexProgress: string;
  setIndexProgress: (msg: string) => void;

  segments: Segment[];
  setSegments: (segments: Segment[]) => void;
  replaceSegment: (index: number, segment: Segment) => void;
  updateSegmentMedia: (
    index: number,
    update: { imageUrl?: string; audioUrl?: string; mediaStatus: Segment['mediaStatus'] }
  ) => void;
  retrySegmentMedia: (index: number) => void;

  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;

  isGenerating: boolean;
  setIsGenerating: (v: boolean) => void;
  isGeneratingMedia: boolean;
  setIsGeneratingMedia: (v: boolean) => void;
  mediaProgress: string;
  setMediaProgress: (msg: string) => void;

  chatMessages: ChatMessage[];
  addChatMessage: (msg: ChatMessage) => void;
  clearChat: () => void;
  isChatLoading: boolean;
  setIsChatLoading: (v: boolean) => void;

  currentEdit: SegmentEdit | null;
  setCurrentEdit: (edit: SegmentEdit | null) => void;
  acceptEdit: () => void;
  rejectEdit: () => void;

  error: string | null;
  setError: (error: string | null) => void;
}

export const useStore = create<VideoStore>((set, get) => ({
  apiKey: localStorage.getItem('nlm-api-key') ?? '',
  setApiKey: (key) => {
    localStorage.setItem('nlm-api-key', key);
    set({ apiKey: key });
  },

  // UI layout state
  sourcesCollapsed: false,
  toggleSourcesCollapsed: () => set((s) => ({ sourcesCollapsed: !s.sourcesCollapsed })),
  studioCollapsed: false,
  toggleStudioCollapsed: () => set((s) => ({ studioCollapsed: !s.studioCollapsed })),
  activeTab: 'chat',
  setActiveTab: (tab) => set({ activeTab: tab }),
  videoCustomizeOpen: false,
  setVideoCustomizeOpen: (v) => set({ videoCustomizeOpen: v }),
  settingsOpen: false,
  setSettingsOpen: (v) => set({ settingsOpen: v }),
  videoFormat: 'cinematic',
  setVideoFormat: (f) => set({ videoFormat: f }),
  customizationPrompt: '',
  setCustomizationPrompt: (p) => set({ customizationPrompt: p }),

  sourceText: '',
  setSourceText: (text) => set({ sourceText: text }),
  sourceFiles: [],
  addSourceFiles: (files) =>
    set((s) => ({ sourceFiles: [...s.sourceFiles, ...files] })),
  removeSourceFile: (name) =>
    set((s) => ({ sourceFiles: s.sourceFiles.filter((f) => f.name !== name) })),
  clearSources: () =>
    set({ sourceFiles: [], sourceText: '', sourceChunks: [], indexedFullText: '' }),

  sourceChunks: [],
  setSourceChunks: (chunks) => set({ sourceChunks: chunks }),
  indexedFullText: '',
  setIndexedFullText: (text) => set({ indexedFullText: text }),
  isIndexing: false,
  setIsIndexing: (v) => set({ isIndexing: v }),
  indexProgress: '',
  setIndexProgress: (msg) => set({ indexProgress: msg }),

  segments: [],
  setSegments: (segments) => set({ segments }),
  replaceSegment: (index, segment) =>
    set((s) => ({
      segments: s.segments.map((seg, i) => (i === index ? segment : seg)),
    })),
  updateSegmentMedia: (index, update) =>
    set((s) => {
      const old = s.segments[index];
      // Revoke old blob URLs to prevent memory leaks
      if (old && update.audioUrl && old.audioUrl && old.audioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(old.audioUrl);
      }
      return {
        segments: s.segments.map((seg, i) =>
          i === index ? { ...seg, ...update } : seg
        ),
      };
    }),
  retrySegmentMedia: (index) => {
    const { apiKey, segments, updateSegmentMedia } = get();
    const seg = segments[index];
    if (!seg || seg.mediaStatus !== 'failed') return;
    updateSegmentMedia(index, { mediaStatus: 'generating' });
    generateSegmentImage(apiKey, seg)
      .then((imageUrl) =>
        generateSegmentAudio(apiKey, seg).then((audioUrl) =>
          updateSegmentMedia(index, { imageUrl, audioUrl, mediaStatus: 'ready' })
        )
      )
      .catch(() => updateSegmentMedia(index, { mediaStatus: 'failed' }));
  },

  selectedIndex: 0,
  setSelectedIndex: (index) => set({ selectedIndex: index }),
  isPlaying: false,
  setIsPlaying: (playing) => set({ isPlaying: playing }),

  isGenerating: false,
  setIsGenerating: (v) => set({ isGenerating: v }),
  isGeneratingMedia: false,
  setIsGeneratingMedia: (v) => set({ isGeneratingMedia: v }),
  mediaProgress: '',
  setMediaProgress: (msg) => set({ mediaProgress: msg }),

  chatMessages: [],
  addChatMessage: (msg) =>
    set((s) => ({ chatMessages: [...s.chatMessages, msg] })),
  clearChat: () => set({ chatMessages: [] }),
  isChatLoading: false,
  setIsChatLoading: (v) => set({ isChatLoading: v }),

  currentEdit: null,
  setCurrentEdit: (edit) => set({ currentEdit: edit }),
  acceptEdit: () => {
    const edit = get().currentEdit;
    if (edit && edit.status === 'reviewing') {
      const editedSegment = edit.editedSegment;
      get().replaceSegment(editedSegment.index, editedSegment);
      set({ currentEdit: { ...edit, status: 'accepted' } });
      setTimeout(() => set({ currentEdit: null }), 1500);

      const { apiKey, updateSegmentMedia } = get();
      updateSegmentMedia(editedSegment.index, { mediaStatus: 'generating' });
      Promise.all([
        generateSegmentImage(apiKey, editedSegment),
        generateSegmentAudio(apiKey, editedSegment),
      ])
        .then(([imageUrl, audioUrl]) => {
          updateSegmentMedia(editedSegment.index, {
            imageUrl, audioUrl, mediaStatus: 'ready',
          });
        })
        .catch(() => {
          updateSegmentMedia(editedSegment.index, { mediaStatus: 'failed' });
        });
    }
  },
  rejectEdit: () => {
    const edit = get().currentEdit;
    if (edit) {
      set({ currentEdit: { ...edit, status: 'rejected' } });
      setTimeout(() => set({ currentEdit: null }), 1500);
    }
  },

  error: null,
  setError: (error) => set({ error }),
}));
