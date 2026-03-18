import { Plus, BarChart3, Share2, Settings, Menu } from 'lucide-react';
import { useStore } from '../../store';

export default function TopBar() {
  const { setSettingsOpen, toggleSourcesCollapsed, toggleStudioCollapsed } = useStore();

  return (
    <div className="bg-slate-900 border-b border-slate-800 px-4 py-2 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <button
          onClick={toggleSourcesCollapsed}
          className="text-slate-400 hover:text-white transition-colors"
          title="Toggle Sources"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="text-slate-400 text-sm">Untitled notebook</span>
      </div>

      <div className="flex items-center gap-2">
        <button className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors text-sm">
          <Plus className="w-4 h-4" />
          <span>Create notebook</span>
        </button>

        <button className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors text-sm">
          <BarChart3 className="w-4 h-4" />
          <span>Analytics</span>
        </button>

        <button className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors text-sm">
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors text-sm"
        >
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </button>

        <button className="text-slate-400 hover:text-white transition-colors p-1.5">
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <circle cx="4" cy="10" r="1.5" />
            <circle cx="10" cy="10" r="1.5" />
            <circle cx="16" cy="10" r="1.5" />
          </svg>
        </button>

        <button
          onClick={toggleStudioCollapsed}
          className="text-slate-400 hover:text-white transition-colors p-1.5"
          title="Toggle Studio"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="w-8 h-8 bg-slate-700 rounded-full flex items-center justify-center text-white text-sm">
          U
        </div>
      </div>
    </div>
  );
}
