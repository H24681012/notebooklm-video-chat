import { useStore } from '../../store';
import VideoPlayer from '../VideoPlayer';
import ChatPanel from '../ChatPanel';

const STUDIO_CARDS = [
  { icon: 'graphic_eq', label: 'Audio Overview' },
  { icon: 'slideshow', label: 'Slide Deck' },
  { icon: 'video_library', label: 'Video Overview', action: 'video' },
  { icon: 'account_tree', label: 'Mind Map' },
  { icon: 'description', label: 'Reports' },
  { icon: 'style', label: 'Flashcards' },
  { icon: 'quiz', label: 'Quiz' },
  { icon: 'bar_chart_4_bars', label: 'Infographic' },
  { icon: 'table_chart', label: 'Data Table' },
];

export default function StudioPanel() {
  const { segments, studioCollapsed, setVideoCustomizeOpen, activeTab, setActiveTab, isGeneratingMedia, mediaProgress } = useStore();

  if (studioCollapsed) return null;

  const hasSegments = segments.length > 0;
  const mediaReady = segments.filter((s) => s.mediaStatus === 'ready').length;
  const allMediaReady = hasSegments && mediaReady === segments.length;
  const isVideoMode = activeTab === 'video' && allMediaReady;

  if (isVideoMode) {
    return (
      <section className="w-80 flex flex-col pane-container overflow-hidden">
        <div className="p-4 flex items-center justify-between border-b border-nlm-border/30">
          <h2 className="text-sm font-semibold text-white">Video Chat</h2>
          <button
            onClick={() => setActiveTab('chat')}
            className="text-nlm-text-secondary hover:text-white transition-colors"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
        <div className="flex-1 flex flex-col min-h-0 p-3">
          <ChatPanel />
        </div>
      </section>
    );
  }

  return (
    <section className="w-80 flex flex-col pane-container overflow-hidden">
      <div className="p-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Studio</h2>
        <span className="material-symbols-outlined text-nlm-text-secondary text-sm cursor-pointer hover:text-white transition-colors">
          dock_to_right
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-4">
        <div className="grid grid-cols-2 gap-2 mt-2">
          {STUDIO_CARDS.map((card) => (
            <div
              key={card.label}
              className="studio-card"
              onClick={() => {
                if (card.action === 'video') setVideoCustomizeOpen(true);
              }}
            >
              <span className="material-symbols-outlined text-nlm-blue text-lg">{card.icon}</span>
              <span className="text-xs font-medium text-nlm-text-secondary">{card.label}</span>
            </div>
          ))}
        </div>

        {allMediaReady ? (
          <div className="mt-4 flex flex-col">
            <div
              className="cursor-pointer rounded-xl overflow-hidden"
              onClick={() => setActiveTab('video')}
            >
              <VideoPlayer />
            </div>
            <div className="flex items-center justify-center gap-3 mt-2 mb-2">
              <button className="flex items-center gap-1.5 text-xs text-nlm-text-secondary hover:text-white transition-colors px-2 py-1 rounded hover:bg-nlm-hover">
                <span className="material-symbols-outlined text-sm">thumb_up</span>
                Like
              </button>
              <button className="flex items-center gap-1.5 text-xs text-nlm-text-secondary hover:text-white transition-colors px-2 py-1 rounded hover:bg-nlm-hover">
                <span className="material-symbols-outlined text-sm">thumb_down</span>
                Dislike
              </button>
            </div>
          </div>
        ) : hasSegments ? (
          <div className="mt-20 flex flex-col items-center text-center px-4">
            {isGeneratingMedia && (
              <span className="inline-block w-8 h-8 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin mb-3" />
            )}
            <p className="text-xs text-nlm-text-secondary mb-1">
              {isGeneratingMedia ? (mediaProgress || 'Generating media...') : 'Some segments need attention'}
            </p>
            <p className="text-[10px] text-nlm-muted">{mediaReady}/{segments.length} segments ready</p>
          </div>
        ) : (
          <div className="mt-20 flex flex-col items-center text-center px-4">
            <span className="material-symbols-outlined text-nlm-border text-2xl mb-4">auto_awesome</span>
            <p className="text-xs font-semibold text-nlm-text-secondary mb-1">Studio output will be saved here.</p>
            <p className="text-[10px] text-nlm-muted leading-relaxed">
              After adding sources, click to add Audio Overview, Study Guide, Mind Map, and more!
            </p>
          </div>
        )}
      </div>

      {/* Bottom generate button */}
      <div className="p-4">
        <button
          onClick={() => setVideoCustomizeOpen(true)}
          className="w-full bg-white text-black py-2.5 rounded-full font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-lg hover:bg-gray-200 transition-colors"
        >
          <span className="material-symbols-outlined text-sm">auto_awesome</span>
          Generate
        </button>
      </div>
    </section>
  );
}
