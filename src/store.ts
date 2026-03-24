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
    update: { imageUrl?: string; audioUrl?: string; durationSeconds?: number; mediaStatus: Segment['mediaStatus'] }
  ) => void;
  retrySegmentMedia: (index: number) => void;
  deleteSegment: (index: number) => void;
  insertSegment: (afterIndex: number, segment: Segment) => void;
  reorderSegments: (newOrder: number[]) => void;

  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  selectedSegmentRange: [number, number] | null;
  setSelectedSegmentRange: (range: [number, number] | null) => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;

  isGenerating: boolean;
  setIsGenerating: (v: boolean) => void;
  isGeneratingMedia: boolean;
  setIsGeneratingMedia: (v: boolean) => void;
  mediaProgress: string;
  setMediaProgress: (msg: string) => void;

  // Source chat (center panel general Q&A)
  sourceChatMessages: ChatMessage[];
  addSourceChatMessage: (msg: ChatMessage) => void;
  clearSourceChat: () => void;

  // Video chat (segment-specific chat in sidebar)
  chatMessages: ChatMessage[];
  addChatMessage: (msg: ChatMessage) => void;
  clearChat: () => void;

  isSourceChatLoading: boolean;
  setIsSourceChatLoading: (v: boolean) => void;
  isVideoChatLoading: boolean;
  setIsVideoChatLoading: (v: boolean) => void;

  currentEdit: SegmentEdit | null;
  setCurrentEdit: (edit: SegmentEdit | null) => void;
  acceptEdit: () => void;
  rejectEdit: () => void;
  revertEdit: () => void;
  refineEdit: (instruction: string) => void;
  dismissComparison: () => void;

  videoFeedback: 'like' | 'dislike' | null;
  setVideoFeedback: (v: 'like' | 'dislike' | null) => void;

  error: string | null;
  setError: (error: string | null) => void;

  // Abort controller for in-flight generation
  _abortGeneration: (() => void) | null;
  _setAbortGeneration: (fn: (() => void) | null) => void;
}

export const useStore = create<VideoStore>((set, get) => ({
  apiKey: localStorage.getItem('nlm-api-key') || (import.meta.env.VITE_GEMINI_API_KEY ? 'ENV' : ''),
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
  customizationPrompt: '',
  setCustomizationPrompt: (p) => set({ customizationPrompt: p }),

  sourceText: '',
  setSourceText: (text) => set({ sourceText: text }),
  sourceFiles: [],
  addSourceFiles: (files) =>
    set((s) => ({ sourceFiles: [...s.sourceFiles, ...files] })),
  removeSourceFile: (name) =>
    set((s) => ({
      sourceFiles: s.sourceFiles.filter((f) => f.name !== name),
      // Invalidate index so next chat re-indexes without the removed file
      sourceChunks: [],
      indexedFullText: '',
    })),
  clearSources: () => {
    // Abort any in-flight generation
    get()._abortGeneration?.();

    // Revoke audio blob URLs from existing segments
    const old = get().segments;
    for (const seg of old) {
      if (seg.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(seg.audioUrl);
    }
    set({
      sourceFiles: [], sourceText: '', sourceChunks: [], indexedFullText: '',
      segments: [], selectedIndex: 0, selectedSegmentRange: null,
      chatMessages: [], sourceChatMessages: [],
      currentEdit: null, activeTab: 'chat', videoFeedback: null,
      isGenerating: false, isGeneratingMedia: false, isIndexing: false,
      _abortGeneration: null,
    });
  },

  sourceChunks: [],
  setSourceChunks: (chunks) => set({ sourceChunks: chunks }),
  indexedFullText: '',
  setIndexedFullText: (text) => set({ indexedFullText: text }),
  isIndexing: false,
  setIsIndexing: (v) => set({ isIndexing: v }),
  indexProgress: '',
  setIndexProgress: (msg) => set({ indexProgress: msg }),

  segments: [],
  setSegments: (segments) => {
    const old = get().segments;
    for (const seg of old) {
      if (seg.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(seg.audioUrl);
    }
    set({ segments, selectedSegmentRange: null });
  },
  replaceSegment: (index, segment) =>
    set((s) => {
      const old = s.segments[index];
      if (old?.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(old.audioUrl);
      return {
        segments: s.segments.map((seg, i) => (i === index ? segment : seg)),
      };
    }),
  updateSegmentMedia: (index, update) =>
    set((s) => {
      const old = s.segments[index];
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
    const segId = seg.id;
    updateSegmentMedia(index, { mediaStatus: 'generating' });
    generateSegmentImage(apiKey, seg)
      .then((imageUrl) => {
        const idx = get().segments.findIndex((s) => s.id === segId);
        if (idx < 0) return;
        updateSegmentMedia(idx, { imageUrl, mediaStatus: 'generating' });
        return new Promise<void>((resolve) => setTimeout(resolve, 1500));
      })
      .then(() => {
        const idx = get().segments.findIndex((s) => s.id === segId);
        if (idx < 0) return;
        return generateSegmentAudio(apiKey, seg);
      })
      .then((audio) => {
        if (!audio) return;
        const idx = get().segments.findIndex((s) => s.id === segId);
        if (idx < 0) return;
        updateSegmentMedia(idx, { audioUrl: audio.url, durationSeconds: audio.duration, mediaStatus: 'ready' });
      })
      .catch(() => {
        const idx = get().segments.findIndex((s) => s.id === segId);
        if (idx < 0) return;
        updateSegmentMedia(idx, { mediaStatus: 'failed' });
      });
  },
  deleteSegment: (index) => {
    const { segments, selectedIndex, selectedSegmentRange } = get();
    if (segments.length <= 1) return; // guard: can't delete last segment
    const seg = segments[index];
    if (seg?.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(seg.audioUrl);
    const updated = segments
      .filter((_, i) => i !== index)
      .map((s, i) => ({ ...s, index: i }));
    // Adjust selectedIndex
    let newIndex = selectedIndex;
    if (selectedIndex >= updated.length) newIndex = updated.length - 1;
    else if (selectedIndex > index) newIndex = selectedIndex - 1;
    // Clear range if it overlaps deleted segment
    let newRange = selectedSegmentRange;
    if (newRange) {
      if (index >= newRange[0] && index <= newRange[1]) {
        newRange = null; // range broken by deletion
      } else if (index < newRange[0]) {
        newRange = [newRange[0] - 1, newRange[1] - 1];
      }
    }
    set({ segments: updated, selectedIndex: newIndex, selectedSegmentRange: newRange });
  },
  insertSegment: (afterIndex, segment) => {
    const { segments } = get();
    const insertAt = afterIndex + 1;
    const updated = [
      ...segments.slice(0, insertAt),
      segment,
      ...segments.slice(insertAt),
    ].map((s, i) => ({ ...s, index: i }));
    set({ segments: updated, selectedIndex: insertAt, selectedSegmentRange: null });
  },
  reorderSegments: (newOrder) => {
    const { segments } = get();
    // Validate: must contain every index exactly once
    if (newOrder.length !== segments.length) return;
    const sorted = [...newOrder].sort((a, b) => a - b);
    if (sorted.some((v, i) => v !== i)) return;
    const reordered = newOrder.map((oldIdx, newIdx) => ({
      ...segments[oldIdx],
      index: newIdx,
    }));
    set({ segments: reordered, selectedIndex: 0, selectedSegmentRange: null });
  },

  selectedIndex: 0,
  setSelectedIndex: (index) => set({ selectedIndex: index }),
  selectedSegmentRange: null,
  setSelectedSegmentRange: (range) => set({ selectedSegmentRange: range }),
  isPlaying: false,
  setIsPlaying: (playing) => set({ isPlaying: playing }),

  isGenerating: false,
  setIsGenerating: (v) => set({ isGenerating: v }),
  isGeneratingMedia: false,
  setIsGeneratingMedia: (v) => set({ isGeneratingMedia: v }),
  mediaProgress: '',
  setMediaProgress: (msg) => set({ mediaProgress: msg }),

  // Source chat (center panel)
  sourceChatMessages: [],
  addSourceChatMessage: (msg) =>
    set((s) => ({ sourceChatMessages: [...s.sourceChatMessages, msg] })),
  clearSourceChat: () => set({ sourceChatMessages: [] }),

  // Video chat (sidebar)
  chatMessages: [],
  addChatMessage: (msg) =>
    set((s) => ({ chatMessages: [...s.chatMessages, msg] })),
  clearChat: () => set({ chatMessages: [] }),

  isSourceChatLoading: false,
  setIsSourceChatLoading: (v) => set({ isSourceChatLoading: v }),
  isVideoChatLoading: false,
  setIsVideoChatLoading: (v) => set({ isVideoChatLoading: v }),

  currentEdit: null,
  setCurrentEdit: (edit) => set({ currentEdit: edit }),
  acceptEdit: () => {
    const edit = get().currentEdit;
    if (edit && edit.status === 'reviewing') {
      const editedSegment = edit.editedSegment;
      const segId = editedSegment.id;

      if (edit.type === 'insert') {
        // Insert the new segment into the timeline
        get().insertSegment(edit.insertAfterIndex!, editedSegment);
        set({ currentEdit: { ...edit, status: 'accepted' }, activeTab: 'chat' });
      } else {
        // Look up current index by ID to handle insert/delete shifts
        const currentIdx = get().segments.findIndex((s) => s.id === segId);
        if (currentIdx < 0) return; // segment was removed

        // Replace segment inline WITHOUT calling replaceSegment() — that auto-revokes
        // the old audio blob URL which we still need for side-by-side comparison.
        set((s) => ({
          segments: s.segments.map((seg, i) =>
            i === currentIdx ? { ...editedSegment, index: currentIdx } : seg
          ),
          currentEdit: { ...edit, status: 'accepted' },
        }));
        set({ activeTab: 'chat' });
      }

      const { apiKey, updateSegmentMedia } = get();
      const initIdx = get().segments.findIndex((s) => s.id === segId);
      if (initIdx >= 0) updateSegmentMedia(initIdx, { mediaStatus: 'generating' });

      generateSegmentImage(apiKey, editedSegment)
        .then((imageUrl) => {
          const idx = get().segments.findIndex((s) => s.id === segId);
          if (idx < 0) return;
          updateSegmentMedia(idx, { imageUrl, mediaStatus: 'generating' });
          return new Promise<void>((resolve) => setTimeout(resolve, 1500));
        })
        .then(() => {
          const idx = get().segments.findIndex((s) => s.id === segId);
          if (idx < 0) return;
          return generateSegmentAudio(apiKey, editedSegment);
        })
        .then((audio) => {
          if (!audio) return;
          const idx = get().segments.findIndex((s) => s.id === segId);
          if (idx < 0) return;
          updateSegmentMedia(idx, { audioUrl: audio.url, durationSeconds: audio.duration, mediaStatus: 'ready' });
          // Media done — transition to comparing
          const cur = get().currentEdit;
          if (cur && cur.status === 'accepted') {
            set({ currentEdit: { ...cur, status: 'comparing' } });
          }
        })
        .catch(() => {
          const idx = get().segments.findIndex((s) => s.id === segId);
          if (idx < 0) return;
          updateSegmentMedia(idx, { mediaStatus: 'failed' });
          // Still transition to comparing so user can see the state
          const cur = get().currentEdit;
          if (cur && cur.status === 'accepted') {
            set({ currentEdit: { ...cur, status: 'comparing' } });
          }
        });
    }
  },
  rejectEdit: () => {
    const edit = get().currentEdit;
    if (edit) {
      // If insert was already committed (accepted/comparing), remove the inserted segment
      if (edit.type === 'insert' && (edit.status === 'accepted' || edit.status === 'comparing')) {
        const idx = get().segments.findIndex((s) => s.id === edit.editedSegment.id);
        if (idx >= 0) get().deleteSegment(idx);
      }
      set({ currentEdit: { ...edit, status: 'rejected' } });
      setTimeout(() => set({ currentEdit: null }), 1500);
    }
  },
  revertEdit: () => {
    const edit = get().currentEdit;
    if (!edit) return;
    if (edit.type === 'insert') {
      // Remove the inserted segment
      const idx = get().segments.findIndex((s) => s.id === edit.editedSegment.id);
      if (idx >= 0) get().deleteSegment(idx);
    } else {
      // Revert to original segment
      const idx = get().segments.findIndex((s) => s.id === edit.editedSegment.id);
      if (idx >= 0) {
        // Revoke the new segment's audio blob URL
        const newAudio = get().segments[idx]?.audioUrl;
        if (newAudio?.startsWith('blob:')) URL.revokeObjectURL(newAudio);
        set((s) => ({
          segments: s.segments.map((seg, i) =>
            i === idx ? { ...edit.originalSegment, index: idx } : seg
          ),
        }));
      }
    }
    set({ currentEdit: null });
  },
  refineEdit: (instruction: string) => {
    const edit = get().currentEdit;
    if (!edit) return;

    // Revert the segment if it was already committed
    if (edit.status === 'comparing' || edit.status === 'accepted') {
      if (edit.type === 'insert') {
        // Remove inserted segment from timeline
        const idx = get().segments.findIndex((s) => s.id === edit.editedSegment.id);
        if (idx >= 0) get().deleteSegment(idx);
      } else {
        // Revert to original segment
        const idx = get().segments.findIndex((s) => s.id === edit.editedSegment.id);
        if (idx >= 0) {
          const newAudio = get().segments[idx]?.audioUrl;
          if (newAudio?.startsWith('blob:')) URL.revokeObjectURL(newAudio);
          set((s) => ({
            segments: s.segments.map((seg, i) =>
              i === idx ? { ...edit.originalSegment, index: idx } : seg
            ),
          }));
        }
      }
    }

    // Post user's refinement message
    get().addChatMessage({ role: 'user', content: instruction });

    // Update the edit with new instruction, set to pending, bump refinementCount
    set({
      currentEdit: {
        ...edit,
        instruction: `${edit.instruction}\n\nREFINEMENT: ${instruction}`,
        status: 'pending',
        refinementCount: (edit.refinementCount ?? 0) + 1,
      },
    });
  },
  dismissComparison: () => {
    const edit = get().currentEdit;
    if (edit) {
      // For edits, revoke old audio blob URL now that comparison is done.
      // For inserts, originalSegment is still live in the timeline — don't revoke it.
      if (edit.type !== 'insert') {
        const oldAudio = edit.originalSegment.audioUrl;
        if (oldAudio?.startsWith('blob:')) URL.revokeObjectURL(oldAudio);
      }
      set({ currentEdit: null });
    }
  },

  videoFeedback: null,
  setVideoFeedback: (v) => set({ videoFeedback: v }),

  error: null,
  setError: (error) => set({ error }),

  _abortGeneration: null,
  _setAbortGeneration: (fn) => set({ _abortGeneration: fn }),
}));
