import { useStore } from '../../store';

export default function TopBar() {
  const { setSettingsOpen, toggleSourcesCollapsed, toggleStudioCollapsed } = useStore();

  return (
    <header className="h-16 flex items-center justify-between px-6 bg-nlm-bg">
      <div className="flex items-center gap-4">
        <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
          <span className="material-symbols-outlined text-nlm-bg text-xl">auto_awesome</span>
        </div>
        <h1 className="text-lg font-headline font-bold text-white">NotebookLM</h1>
        <button
          onClick={toggleSourcesCollapsed}
          className="ml-4 text-sm text-nlm-text-secondary hover:text-white cursor-pointer font-medium transition-colors"
        >
          Untitled notebook
        </button>
      </div>

      <div className="flex items-center gap-3">
        <button className="bg-white text-black px-6 py-2 rounded-full font-headline font-bold text-sm flex items-center gap-2 hover:bg-gray-200 transition-colors">
          <span className="material-symbols-outlined text-sm">add</span>
          Create notebook
        </button>

        <button className="nav-btn">
          <span className="material-symbols-outlined text-sm">insights</span>
          Analytics
        </button>

        <button className="nav-btn">
          <span className="material-symbols-outlined text-sm">share</span>
          Share
        </button>

        <button onClick={() => setSettingsOpen(true)} className="nav-btn">
          <span className="material-symbols-outlined text-sm">settings</span>
          Settings
        </button>

        <div className="px-2 py-0.5 border border-nlm-border rounded text-[10px] font-bold text-nlm-text-secondary tracking-wider">
          PRO
        </div>

        <button
          onClick={toggleStudioCollapsed}
          className="p-2 text-nlm-text-secondary hover:text-white transition-colors"
        >
          <span className="material-symbols-outlined">grid_view</span>
        </button>

        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 border border-nlm-border" />
      </div>
    </header>
  );
}
