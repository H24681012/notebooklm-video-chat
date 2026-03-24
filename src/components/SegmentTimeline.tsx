import { useEffect, useRef, useState, Fragment } from 'react';
import { useStore } from '../store';

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function SegmentTimeline() {
  const segments = useStore((s) => s.segments);
  const selectedIndex = useStore((s) => s.selectedIndex);
  const setSelectedIndex = useStore((s) => s.setSelectedIndex);
  const setIsPlaying = useStore((s) => s.setIsPlaying);
  const deleteSegment = useStore((s) => s.deleteSegment);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const scrollRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [pendingDeleteIdx, setPendingDeleteIdx] = useState<number | null>(null);

  // Auto-scroll to keep selected segment visible
  useEffect(() => {
    const card = cardRefs.current[selectedIndex];
    if (card && scrollRef.current) {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [selectedIndex]);

  // Dismiss delete confirmation on outside click
  useEffect(() => {
    if (pendingDeleteIdx === null) return;
    function handleOutside(e: MouseEvent) {
      if (scrollRef.current && !scrollRef.current.contains(e.target as Node)) {
        setPendingDeleteIdx(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [pendingDeleteIdx]);

  if (segments.length === 0) return null;

  function handleClick(index: number) {
    setIsPlaying(false);
    setSelectedIndex(index);
    setPendingDeleteIdx(null);
  }

  return (
    <div className="mt-3 flex-shrink-0">
      <div
        ref={scrollRef}
        className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin"
      >
        {segments.map((seg, i) => {
          const isSelected = i === selectedIndex;
          return (
            <Fragment key={seg.id}>
            <button
              ref={(el) => { cardRefs.current[i] = el; }}
              onClick={() => handleClick(i)}
              className={`group w-32 flex-shrink-0 rounded-lg border-2 transition-all text-left ${
                isSelected
                  ? 'border-nlm-blue bg-nlm-hover'
                  : 'border-transparent bg-nlm-surface hover:bg-nlm-hover'
              }`}
            >
              {/* Thumbnail */}
              <div className="relative aspect-video rounded-t-md overflow-hidden bg-nlm-surface-dim">
                {seg.mediaStatus === 'ready' && seg.imageUrl ? (
                  <img
                    src={seg.imageUrl}
                    alt={seg.title}
                    className="w-full h-full object-cover"
                  />
                ) : seg.mediaStatus === 'generating' ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="w-4 h-4 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : seg.mediaStatus === 'failed' ? (
                  <div className="w-full h-full flex items-center justify-center text-red-400">
                    <span className="material-symbols-outlined text-base">error</span>
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-nlm-muted">
                    <span className="material-symbols-outlined text-base">image</span>
                  </div>
                )}

                {/* Segment number badge */}
                <span className="absolute top-1 left-1 bg-black/70 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                  {i + 1}
                </span>

                {/* Duration badge */}
                <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded">
                  {formatDuration(seg.durationSeconds)}
                </span>

                {/* Delete button (hover) */}
                {segments.length > 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setPendingDeleteIdx(i); }}
                    className="absolute top-1 right-1 bg-black/70 hover:bg-red-600 text-white rounded p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Delete chapter"
                  >
                    <span className="material-symbols-outlined text-xs">close</span>
                  </button>
                )}

                {/* Delete confirmation popover */}
                {pendingDeleteIdx === i && (
                  <div
                    className="absolute inset-0 z-10 bg-black/80 rounded-t-md flex flex-col items-center justify-center gap-1.5 animate-fade-in"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[10px] text-white font-medium">Cut this chapter?</span>
                    <div className="flex gap-1.5">
                      <button
                        onClick={(e) => { e.stopPropagation(); deleteSegment(i); setPendingDeleteIdx(null); }}
                        className="bg-red-600 hover:bg-red-700 text-white text-[10px] px-2 py-0.5 rounded transition-colors font-medium"
                      >
                        Cut
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); setPendingDeleteIdx(null); }}
                        className="bg-nlm-surface border border-nlm-border hover:bg-nlm-hover text-white text-[10px] px-2 py-0.5 rounded transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Title */}
              <p className="px-1.5 py-1 text-[11px] text-nlm-text-secondary truncate">
                {seg.title}
              </p>
            </button>

            {/* Insert button between segments */}
            {i < segments.length - 1 && (
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setSelectedIndex(i);
                  const state = useStore.getState();
                  if (state.studioCollapsed) state.toggleStudioCollapsed();
                  setActiveTab('video');
                }}
                className="flex-shrink-0 w-5 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity"
                title="Insert chapter after this one"
              >
                <span className="w-5 h-5 rounded-full bg-nlm-surface border border-nlm-border hover:border-nlm-blue hover:bg-nlm-blue/20 flex items-center justify-center text-nlm-text-secondary hover:text-nlm-blue transition-colors">
                  <span className="material-symbols-outlined text-xs">add</span>
                </span>
              </button>
            )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
