import { useEffect } from 'react';
import { AmbientBackdrop } from './components/AmbientBackdrop.js';
import { GITHUB_AUTHOR_URL, GITHUB_REPO_URL, GitHubIcon, Header } from './components/Header.js';
import { ReconnectBanner } from './components/ReconnectBanner.js';
import { ToastPopup } from './components/ToastPopup.js';
import { useRoute } from './lib/router.js';
import { DevStatesPage } from './pages/DevStatesPage.js';
import { HomePage } from './pages/HomePage.js';
import { HowToPlayPage } from './pages/HowToPlayPage.js';
import { ReplayPage } from './pages/ReplayPage.js';
import { RoomPage } from './pages/RoomPage.js';
import { useGameStore } from './store/game-store.js';

export function App() {
  const route = useRoute();
  const theme = useGameStore((s) => s.theme);
  const paletteId = useGameStore((s) => s.paletteId);

  useEffect(() => {
    document.documentElement.dataset['theme'] = theme;
    document.documentElement.dataset['palette'] = paletteId;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme, paletteId]);

  return (
    <div
      className="relative flex min-h-dvh flex-col overflow-x-clip"
      style={{ color: 'var(--text-primary)' }}
    >
      <AmbientBackdrop />
      <div className="relative z-10 flex min-h-dvh flex-col">
        <Header />
        <div className="pointer-events-none fixed top-16 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4">
          <ReconnectBanner />
          <ToastPopup />
        </div>
        <div className="flex flex-1 flex-col">
          {route.name === 'home' && <HomePage />}
          {route.name === 'how-to-play' && <HowToPlayPage />}
          {route.name === 'dev-states' && <DevStatesPage />}
          {route.name === 'room' && <RoomPage code={route.code} />}
          {route.name === 'replay' && <ReplayPage code={route.code} />}
        </div>
        {route.name !== 'room' && (
          <footer
            className="border-t px-4 py-3 text-center font-mono text-[11px]"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <span>made by </span>
            <a
              href={GITHUB_AUTHOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline-offset-2 hover:underline"
              style={{ color: 'var(--text-primary)' }}
            >
              rxtsh
            </a>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              <GitHubIcon size={12} />
              <span>GitHub</span>
            </a>
          </footer>
        )}
      </div>
    </div>
  );
}
