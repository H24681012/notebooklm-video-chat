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
  const { segments, studioCollapsed, setVideoCustomizeOpen, activeTab, setActiveTab, isGeneratingMedia, mediaProgress, videoFeedback, setVideoFeedback, currentEdit } = useStore();

  if (studioCollapsed) return null;

  const hasSegments = segments.length > 0;
  const mediaReady = segments.filter((s) => s.mediaStatus === 'ready').length;
  const allMediaReady = hasSegments && mediaReady === segments.length;
  const isVideoMode = activeTab === 'video' && hasSegments;

  // When user has clicked into the video, show ChatPanel for video-specific chat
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
        {currentEdit?.status === 'accepted' && (
          <div className="mx-3 mt-2 bg-nlm-blue/10 border border-nlm-blue/30 rounded-lg px-3 py-2 flex items-center gap-2 animate-fade-in">
            <span className="w-3.5 h-3.5 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin flex-shrink-0" />
            <span className="text-xs text-nlm-blue">{currentEdit?.type === 'insert' ? 'Generating new chapter media...' : 'Generating edited media...'}</span>
          </div>
        )}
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

        {/* Edit progress indicator */}
        {currentEdit?.status === 'accepted' && (
          <div className="mt-4 flex flex-col items-center text-center px-2 animate-fade-in">
            <span className="inline-block w-8 h-8 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-xs text-nlm-text-secondary mb-1">
              {currentEdit.type === 'insert' ? 'Creating' : 'Editing'} {currentEdit.editedSegment.title}...
            </p>
            <p className="text-[10px] text-nlm-muted">Generating new media</p>
          </div>
        )}
        {currentEdit?.status === 'comparing' && (
          <div className="mt-4 flex flex-col items-center text-center px-2 animate-fade-in">
            <span className="material-symbols-outlined text-green-400 text-2xl mb-2">check_circle</span>
            <p className="text-xs text-green-400 mb-2">{currentEdit.type === 'insert' ? 'New chapter ready' : 'Edit ready'}</p>
            <button
              onClick={() => setActiveTab('video')}
              className="text-xs bg-green-600 hover:bg-green-700 text-white px-4 py-1.5 rounded-full transition-colors font-medium"
            >
              {currentEdit.type === 'insert' ? 'Preview New Chapter' : 'Compare Results'}
            </button>
          </div>
        )}

        {/* Video generation progress */}
        {hasSegments && !allMediaReady && !currentEdit && (
          <div className="mt-4 flex flex-col items-center text-center px-2">
            {isGeneratingMedia && (
              <span className="inline-block w-8 h-8 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin mb-3" />
            )}
            <p className="text-xs text-nlm-text-secondary mb-1">
              {isGeneratingMedia ? (mediaProgress || 'Generating media...') : 'Some chapters need attention'}
            </p>
            <p className="text-[10px] text-nlm-muted">{mediaReady}/{segments.length} chapters ready</p>
          </div>
        )}

        {/* Video preview — clickable to open in center */}
        {allMediaReady && (
          <div className="mt-4 flex flex-col">
            <p className="text-[10px] text-nlm-muted mb-2 text-center">Click to watch</p>
            <div
              className="cursor-pointer rounded-xl overflow-hidden border border-nlm-border hover:border-nlm-blue transition-colors"
              onClick={() => setActiveTab('video')}
            >
              <VideoPlayer preview />
            </div>
            <div className="flex items-center justify-center gap-3 mt-2 mb-2">
              <button
                onClick={() => setVideoFeedback(videoFeedback === 'like' ? null : 'like')}
                className={`flex items-center gap-1.5 text-xs transition-colors px-2 py-1 rounded ${
                  videoFeedback === 'like'
                    ? 'text-nlm-blue bg-nlm-blue/15'
                    : 'text-nlm-text-secondary hover:text-white hover:bg-nlm-hover'
                }`}
              >
                <span className="material-symbols-outlined text-sm">{videoFeedback === 'like' ? 'thumb_up_filled' : 'thumb_up'}</span>
                Like
              </button>
              <button
                onClick={() => {
                  setVideoFeedback(videoFeedback === 'dislike' ? null : 'dislike');
                  if (videoFeedback !== 'dislike') setActiveTab('video');
                }}
                className={`flex items-center gap-1.5 text-xs transition-colors px-2 py-1 rounded ${
                  videoFeedback === 'dislike'
                    ? 'text-red-400 bg-red-400/15'
                    : 'text-nlm-text-secondary hover:text-white hover:bg-nlm-hover'
                }`}
              >
                <span className="material-symbols-outlined text-sm">{videoFeedback === 'dislike' ? 'thumb_down_filled' : 'thumb_down'}</span>
                Dislike
              </button>
            </div>
            {videoFeedback === 'dislike' && (
              <p className="text-[10px] text-nlm-text-secondary text-center mb-1">
                Select a chapter and tell us what to change
              </p>
            )}
          </div>
        )}

        {/* Empty state */}
        {!hasSegments && (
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
