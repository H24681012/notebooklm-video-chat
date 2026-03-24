import type { Segment } from '../types';

interface Props {
  segment: Segment;
  isActive: boolean;
  compact?: boolean;
}

export default function SegmentSlide({ segment, isActive, compact }: Props) {
  const hasImage = segment.mediaStatus === 'ready' && segment.imageUrl;
  const isGenerating = segment.mediaStatus === 'generating';

  if (compact) {
    return (
      <div className={`rounded-lg overflow-hidden border ${isActive ? 'border-nlm-blue' : 'border-nlm-border'}`}>
        {hasImage ? (
          <img src={segment.imageUrl} alt={segment.title} className="w-full aspect-video object-cover" />
        ) : (
          <div className="w-full aspect-video bg-nlm-surface flex items-center justify-center">
            <span className="text-xs text-nlm-text-secondary">{segment.title}</span>
          </div>
        )}
        <div className="p-2 bg-nlm-panel">
          <p className="text-xs text-nlm-text truncate">{segment.title}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl overflow-hidden transition-all duration-300 ${
        isActive
          ? 'bg-nlm-panel border-2 border-nlm-blue shadow-lg shadow-nlm-blue/10'
          : 'bg-nlm-surface border border-nlm-border'
      }`}
    >
      {hasImage ? (
        <img
          src={segment.imageUrl}
          alt={segment.title}
          className="w-full aspect-video object-cover"
        />
      ) : (
        <div className="w-full aspect-video bg-nlm-bg flex items-center justify-center">
          {isGenerating ? (
            <div className="flex flex-col items-center gap-2">
              <span className="w-8 h-8 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-nlm-text-secondary">Generating...</span>
            </div>
          ) : segment.mediaStatus === 'failed' ? (
            <span className="text-xs text-nlm-text-secondary">Generation failed</span>
          ) : (
            <div className="px-4 py-3 space-y-1.5 w-full">
              {segment.keyPoints.map((point, i) => (
                <div key={i} className="flex items-start gap-2 text-sm">
                  <span className="text-nlm-blue mt-0.5">&#9679;</span>
                  <span className="text-nlm-text">{point}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="p-3">
        <div className="flex items-center gap-2 mb-1">
          <span className="bg-nlm-blue text-nlm-bg text-[10px] font-bold px-1.5 py-0.5 rounded">
            {segment.index + 1}
          </span>
          <h3 className="text-sm font-semibold text-nlm-text">{segment.title}</h3>
        </div>
        <p className="text-xs text-nlm-text-secondary italic leading-relaxed line-clamp-3">
          {segment.narration}
        </p>
      </div>
    </div>
  );
}
