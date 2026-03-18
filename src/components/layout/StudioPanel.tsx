import { Mic, Presentation, Video, MapPin, FileBarChart, GraduationCap, Brain, BarChart3, Table, X } from 'lucide-react';
import { useStore } from '../../store';
import VideoPlayer from '../VideoPlayer';
import ChatPanel from '../ChatPanel';
export default function StudioPanel() {
  const { segments, studioCollapsed, toggleStudioCollapsed, setVideoCustomizeOpen, activeTab, setActiveTab, isGeneratingMedia, mediaProgress } = useStore();

  if (studioCollapsed) return null;

  const hasSegments = segments.length > 0;
  const mediaReady = segments.filter((s) => s.mediaStatus === 'ready').length;
  const allMediaReady = hasSegments && mediaReady === segments.length;
  const isVideoMode = activeTab === 'video' && allMediaReady;

  if (isVideoMode) {
    /* VIDEO MODE: video chatbot replaces studio */
    return (
      <div className="w-80 bg-slate-900 border-l border-slate-800 flex flex-col h-full">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-white text-sm">Video Chat</h2>
          <button
            onClick={() => setActiveTab('chat')}
            className="text-slate-400 hover:text-white transition-colors"
            title="Close video"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 flex flex-col min-h-0 p-3">
          <ChatPanel />
        </div>
      </div>
    );
  }

  /* NORMAL MODE: grid + video/progress/placeholder */
  return (
    <div className="w-64 bg-slate-900 border-l border-slate-800 flex flex-col h-full">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-white text-sm">Studio</h2>
        <button
          onClick={toggleStudioCollapsed}
          className="text-slate-400 hover:text-white transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h8m-8 6h16" />
          </svg>
        </button>
      </div>

      <div className="flex-1 flex flex-col overflow-y-auto">
        <div className="p-4 grid grid-cols-3 gap-3">
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <Mic className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Audio Overview</span>
          </button>
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <Presentation className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Slide Deck</span>
          </button>
          <button
            onClick={() => setVideoCustomizeOpen(true)}
            className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group"
          >
            <Video className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Video Overview</span>
          </button>
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <MapPin className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Mind Map</span>
          </button>
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <FileBarChart className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Reports</span>
          </button>
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <GraduationCap className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Flashcards</span>
          </button>
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <Brain className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Quiz</span>
          </button>
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <BarChart3 className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Infographic</span>
          </button>
          <button className="flex flex-col items-center gap-2 p-3 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors group">
            <Table className="w-5 h-5 text-slate-400 group-hover:text-white transition-colors" />
            <span className="text-xs text-slate-400 group-hover:text-white text-center leading-tight">Data Table</span>
          </button>
        </div>

        {allMediaReady ? (
          <div className="flex flex-col">
            <div
              className="p-3 cursor-pointer"
              onClick={() => setActiveTab('video')}
            >
              <VideoPlayer />
            </div>
            <div className="flex items-center justify-center gap-3 px-3 pb-2">
              <button className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors px-2 py-1 rounded hover:bg-slate-800">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" />
                </svg>
                Like
              </button>
              <button className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors px-2 py-1 rounded hover:bg-slate-800">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                </svg>
                Dislike
              </button>
            </div>
          </div>
        ) : hasSegments ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="text-center">
              {isGeneratingMedia && (
                <span className="inline-block w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" />
              )}
              <p className="text-xs text-slate-400 mb-1">
                {isGeneratingMedia ? (mediaProgress || 'Generating media...') : 'Some segments need attention'}
              </p>
              <p className="text-[10px] text-slate-600">{mediaReady}/{segments.length} segments ready</p>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center">
              <svg className="w-10 h-10 text-slate-700 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
              <p className="text-slate-600 text-xs leading-relaxed">
                Studio output will be saved here. After adding sources, click to add Audio Overview, Study Guide, Mind Map, and more!
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
