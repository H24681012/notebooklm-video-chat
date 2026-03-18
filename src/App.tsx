import TopBar from './components/layout/TopBar';
import SettingsModal from './components/layout/SettingsModal';
import SourcesPanel from './components/layout/SourcesPanel';
import CenterPanel from './components/layout/CenterPanel';
import StudioPanel from './components/layout/StudioPanel';

export default function App() {
  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-200 overflow-hidden">
      <TopBar />

      <main className="flex-1 flex min-h-0">
        <SourcesPanel />
        <CenterPanel />
        <StudioPanel />
      </main>

      <SettingsModal />
    </div>
  );
}
