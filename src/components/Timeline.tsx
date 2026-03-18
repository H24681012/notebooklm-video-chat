import { useStore } from '../store';

export default function Timeline() {
  const { segments, selectedIndex, setSelectedIndex, setIsPlaying } = useStore();

  if (segments.length === 0) return null;

  return (
    <div className="space-y-1">
      {segments.map((seg, i) => {
        const isActive = i === selectedIndex;
        const hasImage = seg.mediaStatus === 'ready' && seg.imageUrl;

        return (
          <button
            key={seg.id}
            onClick={() => {
              setSelectedIndex(i);
              setIsPlaying(false);
            }}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
              isActive
                ? 'bg-nlm-blue/10 text-nlm-blue'
                : 'text-nlm-text-secondary hover:bg-nlm-surface hover:text-nlm-text'
            }`}
          >
            {/* Thumbnail */}
            <div className="w-10 h-6 rounded overflow-hidden shrink-0 bg-nlm-surface">
              {hasImage ? (
                <img src={seg.imageUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <span className="text-[8px] text-nlm-text-secondary/40">{i + 1}</span>
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] truncate leading-tight">{seg.title}</p>
              <p className="text-[9px] text-nlm-text-secondary/50">{seg.durationSeconds}s</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
