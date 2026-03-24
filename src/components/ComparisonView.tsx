import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import SegmentSlide from './SegmentSlide';

interface Props {
  fullWidth?: boolean;
}

function MiniPlayer({ label, imageUrl, audioUrl, narration, accentColor }: {
  label: string;
  imageUrl?: string;
  audioUrl?: string;
  narration: string;
  accentColor: string;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  function toggle() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <span className={`text-xs uppercase tracking-wide font-medium ${accentColor}`}>
        {label}
      </span>

      {/* Image + play overlay */}
      <div
        className="relative w-full aspect-video rounded-lg overflow-hidden bg-nlm-surface-dim cursor-pointer group"
        onClick={toggle}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={label} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-nlm-muted">
            <span className="material-symbols-outlined text-3xl">image</span>
          </div>
        )}
        {audioUrl && (
          <div className={`absolute inset-0 flex flex-col items-center justify-center bg-black/30 transition-opacity ${playing ? 'opacity-0 group-hover:opacity-100' : 'opacity-80'}`}>
            <span className="material-symbols-outlined text-white text-4xl drop-shadow-lg">
              {playing ? 'pause_circle' : 'play_circle'}
            </span>
            {!playing && (
              <span className="text-[10px] text-white/80 mt-1">Click to play</span>
            )}
          </div>
        )}
        {playing && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-black/60 rounded-full px-2 py-0.5">
            <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
            <span className="text-[10px] text-white">Playing</span>
          </div>
        )}
      </div>

      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onEnded={() => setPlaying(false)}
          onPause={() => setPlaying(false)}
          onPlay={() => setPlaying(true)}
        />
      )}

      {/* Narration text */}
      <p className="text-xs text-nlm-text-secondary leading-relaxed line-clamp-4 text-center">
        {narration}
      </p>
    </div>
  );
}

export default function ComparisonView({ fullWidth }: Props) {
  const { currentEdit, acceptEdit, rejectEdit, revertEdit, refineEdit, dismissComparison, segments, setActiveTab } = useStore();
  const [showRefineInput, setShowRefineInput] = useState(false);
  const [refineText, setRefineText] = useState('');

  // Reset refine input when edit changes
  const editId = currentEdit?.editedSegment.id ?? null;
  useEffect(() => {
    setShowRefineInput(false);
    setRefineText('');
  }, [editId]);

  if (!currentEdit || !['pending', 'reviewing', 'accepted', 'comparing', 'rejected'].includes(currentEdit.status)) {
    return null;
  }

  const isInsert = currentEdit.type === 'insert';

  // Show brief feedback after reject
  if (currentEdit.status === 'rejected') {
    return (
      <div className="flex items-center justify-center gap-2 py-6 animate-fade-in">
        <span className="material-symbols-outlined text-nlm-text-secondary text-2xl">cancel</span>
        <span className="text-sm text-nlm-text-secondary font-medium">
          {isInsert ? 'Insert discarded' : 'Edit discarded'}
        </span>
      </div>
    );
  }

  // Refining spinner
  if (currentEdit.status === 'pending') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-8 animate-fade-in">
        <span className="w-6 h-6 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-nlm-blue font-medium">Refining...</span>
        <span className="text-xs text-nlm-text-secondary">Generating updated content</span>
      </div>
    );
  }

  // Generating media spinner (only shown in sidebar / non-fullWidth contexts)
  if (currentEdit.status === 'accepted') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-8 animate-fade-in">
        <span className="w-6 h-6 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-nlm-blue font-medium">Generating new media...</span>
        <span className="text-xs text-nlm-text-secondary">Image and narration audio are being regenerated</span>
      </div>
    );
  }

  // Shared refine input widget
  const refineInput = (compact?: boolean) => showRefineInput ? (
    <div className={`flex items-center gap-2 ${compact ? 'w-full' : 'w-full max-w-md'}`}>
      <input
        type="text"
        value={refineText}
        onChange={(e) => setRefineText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && refineText.trim()) {
            refineEdit(refineText.trim());
            setRefineText('');
            setShowRefineInput(false);
          }
        }}
        placeholder="What should be different?"
        className="flex-1 bg-nlm-surface-dim border border-nlm-border rounded-lg px-3 py-2 text-sm text-nlm-text focus:outline-none focus:border-nlm-blue placeholder-nlm-text-secondary/50"
        autoFocus
      />
      <button
        onClick={() => {
          if (refineText.trim()) {
            refineEdit(refineText.trim());
            setRefineText('');
            setShowRefineInput(false);
          }
        }}
        disabled={!refineText.trim()}
        className="bg-nlm-blue hover:bg-nlm-blue/80 disabled:bg-nlm-surface disabled:text-nlm-muted text-white px-3 py-2 rounded-lg text-sm font-medium transition-colors"
      >
        Go
      </button>
    </div>
  ) : null;

  // Feedback buttons for COMPARING state (Keep / Revert / Refine)
  const feedbackButtons = (compact?: boolean) => (
    <div className="flex flex-col items-center gap-3">
      <div className={`flex justify-center ${compact ? 'gap-2' : 'gap-3'}`}>
        <button
          onClick={dismissComparison}
          className={`bg-green-600 hover:bg-green-700 text-white transition-colors ${compact ? 'px-4 py-2 rounded-lg text-sm font-medium' : 'px-6 py-2.5 rounded-full text-sm font-headline font-bold'}`}
        >
          Keep {isInsert ? 'Insert' : 'Edit'}
        </button>
        <button
          onClick={revertEdit}
          className={`bg-nlm-surface border border-nlm-border hover:bg-nlm-hover text-white transition-colors ${compact ? 'px-4 py-2 rounded-lg text-sm font-medium' : 'px-6 py-2.5 rounded-full text-sm font-headline font-bold'}`}
        >
          Revert
        </button>
        <button
          onClick={() => setShowRefineInput((v) => !v)}
          className={`bg-nlm-surface border border-nlm-border hover:bg-nlm-hover text-nlm-blue transition-colors ${compact ? 'px-4 py-2 rounded-lg text-sm font-medium' : 'px-6 py-2.5 rounded-full text-sm font-headline font-bold'}`}
        >
          Refine
        </button>
      </div>
      {refineInput(compact)}
    </div>
  );

  // Reviewing buttons (Accept / Reject / Refine)
  const reviewingButtons = (compact?: boolean) => (
    <div className="flex flex-col items-center gap-3">
      <div className={`flex justify-center ${compact ? 'gap-2' : 'gap-4'}`}>
        <button
          onClick={acceptEdit}
          className={`bg-green-600 hover:bg-green-700 text-white transition-colors ${compact ? 'px-4 py-2 rounded-lg text-sm font-medium' : 'px-8 py-2.5 rounded-full text-sm font-headline font-bold'}`}
        >
          Accept{!isInsert ? ' Edit' : ''}
        </button>
        <button
          onClick={rejectEdit}
          className={`bg-nlm-surface border border-nlm-border hover:bg-nlm-hover text-white transition-colors ${compact ? 'px-4 py-2 rounded-lg text-sm font-medium' : 'px-8 py-2.5 rounded-full text-sm font-headline font-bold'}`}
        >
          Reject
        </button>
        <button
          onClick={() => setShowRefineInput((v) => !v)}
          className={`bg-nlm-surface border border-nlm-border hover:bg-nlm-hover text-nlm-blue transition-colors ${compact ? 'px-4 py-2 rounded-lg text-sm font-medium' : 'px-8 py-2.5 rounded-full text-sm font-headline font-bold'}`}
        >
          Refine
        </button>
      </div>
      {refineInput(compact)}
    </div>
  );

  // --- COMPARING state ---
  if (currentEdit.status === 'comparing') {
    const newSegment = segments.find((s) => s.id === currentEdit.editedSegment.id);
    const original = currentEdit.originalSegment;
    const updated = newSegment ?? currentEdit.editedSegment;

    if (isInsert) {
      // Single preview for inserts (no side-by-side)
      if (fullWidth) {
        return (
          <div className="w-full max-w-4xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">New Chapter Preview</h3>
              <span className="text-sm text-nlm-text-secondary italic truncate max-w-md">
                &ldquo;{currentEdit.instruction}&rdquo;
              </span>
            </div>
            <div className="max-w-md mx-auto mb-6">
              <MiniPlayer
                label="New Chapter"
                imageUrl={updated.imageUrl}
                audioUrl={updated.audioUrl}
                narration={updated.narration}
                accentColor="text-nlm-blue"
              />
            </div>
            {feedbackButtons()}
          </div>
        );
      }
      return (
        <div className="border border-nlm-border rounded-xl p-4 bg-nlm-surface">
          <h3 className="text-sm font-semibold text-nlm-text mb-3">New Chapter Preview</h3>
          <div className="mb-4">
            <MiniPlayer
              label="New Chapter"
              imageUrl={updated.imageUrl}
              audioUrl={updated.audioUrl}
              narration={updated.narration}
              accentColor="text-nlm-blue"
            />
          </div>
          {feedbackButtons(true)}
        </div>
      );
    }

    // Side-by-side for edits
    if (fullWidth) {
      return (
        <div className="w-full max-w-4xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white">Compare Results</h3>
            <span className="text-sm text-nlm-text-secondary italic truncate max-w-md">
              &ldquo;{currentEdit.instruction}&rdquo;
            </span>
          </div>

          <div className="grid grid-cols-2 gap-6 mb-6">
            <MiniPlayer
              label="Original"
              imageUrl={original.imageUrl}
              audioUrl={original.audioUrl}
              narration={original.narration}
              accentColor="text-nlm-text-secondary"
            />
            <MiniPlayer
              label="New"
              imageUrl={updated.imageUrl}
              audioUrl={updated.audioUrl}
              narration={updated.narration}
              accentColor="text-nlm-blue"
            />
          </div>

          {feedbackButtons()}
        </div>
      );
    }

    // Compact sidebar version
    return (
      <div className="border border-nlm-border rounded-xl p-4 bg-nlm-surface">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-nlm-text">Compare Results</h3>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <MiniPlayer
            label="Original"
            imageUrl={original.imageUrl}
            audioUrl={original.audioUrl}
            narration={original.narration}
            accentColor="text-nlm-text-secondary"
          />
          <MiniPlayer
            label="New"
            imageUrl={updated.imageUrl}
            audioUrl={updated.audioUrl}
            narration={updated.narration}
            accentColor="text-nlm-blue"
          />
        </div>
        {feedbackButtons(true)}
      </div>
    );
  }

  // --- REVIEWING state ---
  if (isInsert) {
    // Single card preview for insert (no original to compare)
    if (fullWidth) {
      return (
        <div className="w-full max-w-4xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white">New Chapter Preview</h3>
            <span className="text-sm text-nlm-text-secondary italic truncate max-w-md">
              &ldquo;{currentEdit.instruction}&rdquo;
            </span>
          </div>

          <div className="max-w-lg mx-auto mb-6">
            <div className="bg-nlm-surface border border-nlm-border rounded-xl p-4">
              <h4 className="text-sm font-semibold text-white mb-2">{currentEdit.editedSegment.title}</h4>
              <p className="text-xs text-nlm-text-secondary leading-relaxed mb-3">
                {currentEdit.editedSegment.narration}
              </p>
              {currentEdit.editedSegment.keyPoints.length > 0 && (
                <ul className="space-y-1">
                  {currentEdit.editedSegment.keyPoints.map((kp, i) => (
                    <li key={i} className="text-xs text-nlm-text-secondary flex items-start gap-1.5">
                      <span className="text-nlm-blue mt-0.5">-</span>
                      {kp}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {reviewingButtons()}
        </div>
      );
    }

    // Compact sidebar insert preview
    return (
      <div className="border border-nlm-border rounded-xl p-4 bg-nlm-surface">
        <h3 className="text-sm font-semibold text-nlm-text mb-3">New Chapter Preview</h3>
        <div className="bg-nlm-surface-dim rounded-lg p-3 mb-4">
          <h4 className="text-xs font-semibold text-white mb-1">{currentEdit.editedSegment.title}</h4>
          <p className="text-[11px] text-nlm-text-secondary leading-relaxed line-clamp-4">
            {currentEdit.editedSegment.narration}
          </p>
        </div>
        {reviewingButtons(true)}
      </div>
    );
  }

  // Reviewing state for edits — text comparison (side-by-side)
  if (fullWidth) {
    return (
      <div className="w-full max-w-4xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Proposed Edit</h3>
          <span className="text-sm text-nlm-text-secondary italic truncate max-w-md">
            &ldquo;{currentEdit.instruction}&rdquo;
          </span>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-6">
          <div>
            <span className="text-xs text-nlm-text-secondary uppercase tracking-wide font-medium block mb-2">
              Original
            </span>
            <SegmentSlide segment={currentEdit.originalSegment} isActive={false} />
          </div>
          <div>
            <span className="text-xs text-nlm-blue uppercase tracking-wide font-medium block mb-2">
              Proposed Edit
            </span>
            <SegmentSlide segment={currentEdit.editedSegment} isActive={true} />
          </div>
        </div>

        {reviewingButtons()}
      </div>
    );
  }

  // Compact sidebar version (fallback)
  return (
    <div className="border border-nlm-border rounded-xl p-4 bg-nlm-surface">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-nlm-text">Proposed Edit</h3>
        <span className="text-xs text-nlm-text-secondary italic truncate max-w-xs">
          &ldquo;{currentEdit.instruction}&rdquo;
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <span className="text-[10px] text-nlm-text-secondary uppercase tracking-wide block mb-1.5">
            Original
          </span>
          <SegmentSlide segment={currentEdit.originalSegment} isActive={false} />
        </div>
        <div>
          <span className="text-[10px] text-nlm-text-secondary uppercase tracking-wide block mb-1.5">
            Edited
          </span>
          <SegmentSlide segment={currentEdit.editedSegment} isActive={true} />
        </div>
      </div>

      {reviewingButtons(true)}
    </div>
  );
}
