import TopBar from './components/layout/TopBar';
import SettingsModal from './components/layout/SettingsModal';
import SourcesPanel from './components/layout/SourcesPanel';
import CenterPanel from './components/layout/CenterPanel';
import StudioPanel from './components/layout/StudioPanel';

export default function App() {
  return (
    <div className="h-screen w-screen flex flex-col bg-nlm-bg text-nlm-text overflow-hidden font-body">
      <TopBar />

      <main className="flex-1 flex gap-4 p-4 pb-2 min-h-0 overflow-hidden">
        <SourcesPanel />
        <CenterPanel />
        <StudioPanel />
      </main>

      <SettingsModal />
    </div>
  );
}
