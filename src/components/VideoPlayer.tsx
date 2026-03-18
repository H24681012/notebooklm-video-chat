import { useRef, useEffect, useCallback, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useStore } from '../store';

const kenBurnsVariants = [
  'animate-kenburns-1',
  'animate-kenburns-2',
  'animate-kenburns-3',
  'animate-kenburns-4',
];

export default function VideoPlayer() {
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

  // Play/pause audio — wait for canplay
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !hasAudio) return;

    if (isPlaying) {
      const tryPlay = () => audio.play().catch(() => {});
      if (audio.readyState >= 3) {
        tryPlay();
      } else {
        audio.addEventListener('canplay', tryPlay, { once: true });
        return () => audio.removeEventListener('canplay', tryPlay);
      }
    } else {
      audio.pause();
    }
  }, [isPlaying, hasAudio, selectedIndex]);

  // Track elapsed time
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setElapsed(audio.currentTime);
    audio.addEventListener('timeupdate', onTime);
    return () => audio.removeEventListener('timeupdate', onTime);
  }, [selectedIndex]);

  useEffect(() => {
    setElapsed(0);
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
    setIsPlaying(!isPlaying);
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
      {/* Hidden audio element */}
      {hasAudio && (
        <audio
          ref={audioRef}
          key={currentSegment.id}
          src={currentSegment.audioUrl}
          onEnded={advanceToNext}
        />
      )}

      {/* Cinema-style video viewport */}
      <div
        className="relative rounded-xl overflow-hidden bg-black aspect-video cursor-pointer select-none"
        onClick={togglePlayPause}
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
                <span className="text-xs text-red-400">Generation failed</span>
                <button
                  onClick={(e) => { e.stopPropagation(); retrySegmentMedia(selectedIndex); }}
                  className="text-xs bg-red-600 hover:bg-red-700 px-3 py-1 rounded transition-colors"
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

      {/* Progress bar */}
      <div className="h-1 bg-nlm-surface rounded-b-xl overflow-hidden">
        <div
          className="h-full bg-nlm-blue transition-all duration-1000 ease-linear"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Controls bar */}
      <div className="flex items-center gap-2 mt-1.5 px-1">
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
          onClick={toggleFullscreen}
          className="text-nlm-text-secondary hover:text-white text-xs transition-colors ml-1"
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>

    </div>
  );
}
