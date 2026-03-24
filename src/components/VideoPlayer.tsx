import { useRef, useEffect, useCallback, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore } from '../store';
import { downloadVideo } from '../services/download';

// ── Progress Bar (YouTube-style click/drag to seek) ──────────────────
interface ProgressBarProps {
  segments: { durationSeconds: number }[];
  totalDuration: number;
  progressPct: number;
  disabled?: boolean;
  onSeek: (segmentIndex: number, offsetSeconds: number) => void;
}

function ProgressBar({
  segments, totalDuration, progressPct, disabled, onSeek,
}: ProgressBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [scrubbing, setScrubbing] = useState(false);

  // Cumulative boundary positions as percentages
  const boundaries: number[] = [];
  let cumulative = 0;
  for (const seg of segments) {
    cumulative += seg.durationSeconds;
    boundaries.push(totalDuration > 0 ? (cumulative / totalDuration) * 100 : 0);
  }

  function xToPosition(clientX: number): { segmentIndex: number; offsetSeconds: number } {
    const bar = barRef.current;
    if (!bar || segments.length === 0) return { segmentIndex: 0, offsetSeconds: 0 };
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetSec = pct * totalDuration;
    let acc = 0;
    for (let i = 0; i < segments.length; i++) {
      const segEnd = acc + segments[i].durationSeconds;
      if (targetSec <= segEnd || i === segments.length - 1) {
        return { segmentIndex: i, offsetSeconds: Math.max(0, targetSec - acc) };
      }
      acc = segEnd;
    }
    return { segmentIndex: segments.length - 1, offsetSeconds: 0 };
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (disabled) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setScrubbing(true);
    const pos = xToPosition(e.clientX);
    onSeek(pos.segmentIndex, pos.offsetSeconds);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!scrubbing) return;
    const pos = xToPosition(e.clientX);
    onSeek(pos.segmentIndex, pos.offsetSeconds);
  }

  function handlePointerUp() {
    setScrubbing(false);
  }

  function handlePointerCancel() {
    setScrubbing(false);
  }

  return (
    <div
      ref={barRef}
      className={`relative h-2.5 bg-nlm-surface rounded-b-xl select-none touch-none ${disabled ? '' : 'cursor-pointer'}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      {/* Playback position */}
      <div
        className="absolute top-0 left-0 h-full bg-nlm-blue/30 rounded-b-xl transition-all duration-1000 ease-linear pointer-events-none"
        style={{ width: `${progressPct}%` }}
      />

      {/* Chapter boundary lines */}
      {boundaries.slice(0, -1).map((pct, i) => (
        <div
          key={i}
          className="absolute top-0 h-full w-px bg-nlm-border/60 pointer-events-none"
          style={{ left: `${pct}%` }}
        />
      ))}

      {/* Playback head */}
      <div
        className="absolute top-0 h-full w-0.5 bg-white pointer-events-none transition-all duration-1000 ease-linear"
        style={{ left: `${progressPct}%` }}
      />
    </div>
  );
}

const kenBurnsVariants = [
  'animate-kenburns-1',
  'animate-kenburns-2',
  'animate-kenburns-3',
  'animate-kenburns-4',
];

// Module-level guard against concurrent exports (survives unmount/remount)
let exportInProgress = false;

interface VideoPlayerProps {
  preview?: boolean;
}

export default function VideoPlayer({ preview }: VideoPlayerProps) {
  const {
    segments, selectedIndex, setSelectedIndex,
    isPlaying, setIsPlaying, retrySegmentMedia,
  } = useStore();
  const audioRef = useRef<HTMLAudioElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const [prevIndex, setPrevIndex] = useState(0);
  const [transitioning, setTransitioning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chatBtnSeen, setChatBtnSeen] = useState(() => localStorage.getItem('nlm-chat-btn-seen') === 'true');
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const fadeFrameRef = useRef<number>(0);
  const pendingSeekRef = useRef<number | null>(null);

  // Track fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const currentSegment = segments[selectedIndex];
  const prevSegment = segments[prevIndex];
  const hasMedia = currentSegment?.mediaStatus === 'ready';
  const hasAudio = hasMedia && currentSegment?.audioUrl;
  const hasImage = hasMedia && currentSegment?.imageUrl;

  // Smooth crossfade on segment change
  useEffect(() => {
    if (selectedIndex !== prevIndex) {
      setTransitioning(true);
      const timer = setTimeout(() => {
        setPrevIndex(selectedIndex);
        setTransitioning(false);
      }, 600); // match CSS transition duration
      return () => clearTimeout(timer);
    }
  }, [selectedIndex, prevIndex]);

  const advanceToNext = useCallback(() => {
    const state = useStore.getState();
    if (!state.isPlaying) return;

    if (state.selectedIndex < state.segments.length - 1) {
      setSelectedIndex(state.selectedIndex + 1);
    } else {
      setIsPlaying(false);
    }
  }, [setSelectedIndex, setIsPlaying]);

  // Play/pause audio with crossfade + smooth elapsed tracking
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !hasAudio) return;

    if (isPlaying) {
      audio.volume = 0;
      const FADE_SEC = 0.3;

      const startPlayback = () => {
        audio.play().catch(() => {});
        const playStart = performance.now();

        function tick() {
          if (!audio || audio.paused) return;
          const elapsedMs = performance.now() - playStart;
          const remaining = audio.duration - audio.currentTime;

          // Fade in over first 300ms
          if (elapsedMs < FADE_SEC * 1000) {
            audio.volume = Math.min(1, elapsedMs / (FADE_SEC * 1000));
          }
          // Fade out over last 300ms
          else if (audio.duration && remaining < FADE_SEC) {
            audio.volume = Math.max(0, remaining / FADE_SEC);
          } else {
            audio.volume = 1;
          }

          setElapsed(audio.currentTime);
          fadeFrameRef.current = requestAnimationFrame(tick);
        }
        fadeFrameRef.current = requestAnimationFrame(tick);
      };

      if (audio.readyState >= 3) {
        startPlayback();
      } else {
        audio.addEventListener('canplay', startPlayback, { once: true });
        return () => {
          audio.removeEventListener('canplay', startPlayback);
          cancelAnimationFrame(fadeFrameRef.current);
        };
      }
    } else {
      audio.pause();
      cancelAnimationFrame(fadeFrameRef.current);
    }

    return () => cancelAnimationFrame(fadeFrameRef.current);
  }, [isPlaying, hasAudio, selectedIndex]);

  useEffect(() => {
    const seekTo = pendingSeekRef.current;
    pendingSeekRef.current = null;
    setElapsed(seekTo ?? 0);
    // Pre-position new audio element for pending seek
    if (seekTo != null && seekTo > 0) {
      const audio = audioRef.current;
      if (audio) {
        const applySeek = () => { audio.currentTime = seekTo; };
        if (audio.readyState >= 1) applySeek();
        else audio.addEventListener('loadedmetadata', applySeek, { once: true });
      }
    }
  }, [selectedIndex]);

  if (segments.length === 0) {
    return (
      <div className="flex items-center justify-center h-40 bg-nlm-surface rounded-xl border border-nlm-border">
        <p className="text-nlm-text-secondary text-xs">
          Generate a video to see it here
        </p>
      </div>
    );
  }

  function togglePlayPause() {
    setIsPlaying(!useStore.getState().isPlaying);
  }

  const isGenerating = currentSegment?.mediaStatus === 'generating';
  const failed = currentSegment?.mediaStatus === 'failed';
  const kbClass = kenBurnsVariants[selectedIndex % kenBurnsVariants.length];
  const prevKbClass = kenBurnsVariants[prevIndex % kenBurnsVariants.length];

  const totalDuration = segments.reduce((sum, s) => sum + s.durationSeconds, 0);
  const elapsedBefore = segments
    .slice(0, selectedIndex)
    .reduce((sum, s) => sum + s.durationSeconds, 0);
  const totalElapsed = elapsedBefore + elapsed;
  const progressPct = totalDuration > 0 ? (totalElapsed / totalDuration) * 100 : 0;

  function formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function toggleFullscreen() {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current.requestFullscreen();
    }
  }

  return (
    <div ref={containerRef} className={isFullscreen ? 'bg-black flex flex-col justify-center h-full' : ''}>
      {/* Hidden audio element — skip in preview to avoid double playback */}
      {hasAudio && !preview && (
        <audio
          ref={audioRef}
          key={currentSegment.id}
          src={currentSegment.audioUrl}
          onEnded={advanceToNext}
        />
      )}

      {/* Cinema-style video viewport */}
      <div
        className={`relative rounded-xl overflow-hidden bg-black aspect-video select-none ${preview ? 'pointer-events-none' : 'cursor-pointer'}`}
        onClick={preview ? undefined : togglePlayPause}
      >
        {/* Previous image (stays visible, sits behind current during crossfade) */}
        {transitioning && prevSegment?.imageUrl && (
          <img
            src={prevSegment.imageUrl}
            alt=""
            className={`absolute inset-0 w-full h-full object-cover ${prevKbClass}`}
          />
        )}

        {/* Current image (fades in over the previous) */}
        {hasImage ? (
          <img
            key={currentSegment.id}
            src={currentSegment.imageUrl}
            alt={currentSegment.title}
            className={`absolute inset-0 w-full h-full object-cover animate-fade-in ${isPlaying ? kbClass : ''}`}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-nlm-bg">
            {isGenerating ? (
              <div className="flex flex-col items-center gap-3">
                <span className="w-8 h-8 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
                <span className="text-xs text-nlm-text-secondary">Generating media...</span>
              </div>
            ) : failed ? (
              <div className="flex flex-col items-center gap-2">
                <span className="text-xs text-nlm-text-secondary">Generation failed</span>
                <button
                  onClick={(e) => { e.stopPropagation(); retrySegmentMedia(selectedIndex); }}
                  className="text-xs bg-nlm-blue hover:bg-nlm-blue-bright px-3 py-1 rounded transition-colors text-nlm-bg"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="text-center px-6">
                <p className="text-nlm-text-secondary text-xs">Media pending...</p>
              </div>
            )}
          </div>
        )}

        {/* Dark gradient overlay for text legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />

        {/* Play button overlay (when paused) */}
        {hasMedia && !isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-white/30 transition-colors">
              <span className="text-xl ml-0.5">▶</span>
            </div>
          </div>
        )}

        {/* Subtitle bar at bottom */}
        {currentSegment && (
          <div className="absolute bottom-0 left-0 right-0 px-3 pb-3 pt-6 z-10">
            <p className="text-white text-xs leading-relaxed text-center drop-shadow-lg">
              {currentSegment.narration}
            </p>
          </div>
        )}

        {/* Segment title (top left) */}
        {currentSegment && isPlaying && (
          <div className="absolute top-3 left-3 z-10">
            <span className="bg-black/50 backdrop-blur-sm text-white text-xs px-2 py-1 rounded">
              {currentSegment.title}
            </span>
          </div>
        )}

        {/* Time (top right) */}
        {isPlaying && (
          <div className="absolute top-3 right-3 z-10">
            <span className="bg-black/50 backdrop-blur-sm text-white text-xs px-2 py-1 rounded font-mono">
              {formatTime(totalElapsed)} / {formatTime(totalDuration)}
            </span>
          </div>
        )}
      </div>

      {/* YouTube-style progress bar */}
      <ProgressBar
        segments={segments}
        totalDuration={totalDuration}
        progressPct={progressPct}
        disabled={preview}
        onSeek={(idx, offset) => {
          setIsPlaying(false);
          if (idx === selectedIndex) {
            // Same segment — seek within it
            const audio = audioRef.current;
            if (audio) audio.currentTime = offset;
            setElapsed(offset);
          } else {
            // Different segment — store offset and switch
            pendingSeekRef.current = offset;
            setSelectedIndex(idx);
          }
        }}
      />

      {/* Controls bar — hidden in preview */}
      {!preview && <div className="flex items-center gap-2 mt-1.5 px-1">
        <button
          onClick={togglePlayPause}
          disabled={!hasMedia}
          className="text-nlm-text hover:text-white disabled:text-nlm-text-secondary/40 text-sm transition-colors"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>

        <button
          onClick={() => { setIsPlaying(false); setSelectedIndex(Math.max(0, selectedIndex - 1)); }}
          disabled={selectedIndex === 0}
          className="text-nlm-text-secondary hover:text-white disabled:text-nlm-text-secondary/30 text-xs"
        >
          ⏮
        </button>
        <button
          onClick={() => { setIsPlaying(false); setSelectedIndex(Math.min(segments.length - 1, selectedIndex + 1)); }}
          disabled={selectedIndex === segments.length - 1}
          className="text-nlm-text-secondary hover:text-white disabled:text-nlm-text-secondary/30 text-xs"
        >
          ⏭
        </button>

        <span className="text-[10px] text-nlm-text-secondary font-mono">
          {formatTime(totalElapsed)} / {formatTime(totalDuration)}
        </span>

        <span className="text-[10px] text-nlm-text-secondary/60 ml-auto">
          {selectedIndex + 1}/{segments.length}
        </span>

        <button
          onClick={async () => {
            if (isExporting || exportInProgress) return;
            exportInProgress = true;
            setIsExporting(true);
            setIsPlaying(false);
            try {
              await downloadVideo(segments, setExportProgress);
            } catch (e) {
              console.error('Export failed:', e);
            } finally {
              exportInProgress = false;
              setIsExporting(false);
              setExportProgress('');
            }
          }}
          disabled={!segments.every((s) => s.mediaStatus === 'ready') || isExporting}
          className="text-nlm-text-secondary hover:text-white disabled:text-nlm-text-secondary/30 text-xs transition-colors ml-1"
          title={isExporting ? (exportProgress || 'Exporting...') : 'Download video'}
        >
          {isExporting
            ? <>
                <span className="w-3.5 h-3.5 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin inline-block" />
                {exportProgress && <span className="text-[9px] text-nlm-text-secondary ml-1 max-w-[100px] truncate">{exportProgress}</span>}
              </>
            : <span className="material-symbols-outlined text-sm">download</span>
          }
        </button>

        <button
          onClick={() => {
            if (!chatBtnSeen) {
              localStorage.setItem('nlm-chat-btn-seen', 'true');
              setChatBtnSeen(true);
            }
            const state = useStore.getState();
            if (state.studioCollapsed) state.toggleStudioCollapsed();
            state.setActiveTab('video');
          }}
          className="relative text-nlm-text-secondary hover:text-white text-xs transition-colors ml-1"
          title="Chat about this chapter"
        >
          <span className="material-symbols-outlined text-sm">chat</span>
          {!chatBtnSeen && (
            <span className="absolute -top-1.5 -right-2.5 bg-nlm-blue text-white text-[8px] font-bold px-1 py-px rounded-full leading-none">
              NEW
            </span>
          )}
        </button>

        <button
          onClick={toggleFullscreen}
          className="text-nlm-text-secondary hover:text-white text-xs transition-colors ml-1"
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          <span className="material-symbols-outlined text-sm">{isFullscreen ? 'fullscreen_exit' : 'fullscreen'}</span>
        </button>
      </div>}

    </div>
  );
}
