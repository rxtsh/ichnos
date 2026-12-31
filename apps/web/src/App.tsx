import { useEffect } from 'react';
import { AmbientBackdrop } from './components/AmbientBackdrop.js';
import { Header } from './components/Header.js';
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
      </div>
    </div>
  );
}
