import { useEffect } from 'react';
import { Header } from './components/Header.js';
import { ReconnectBanner } from './components/ReconnectBanner.js';
import { useRoute } from './lib/router.js';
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
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta !== null) {
      meta.setAttribute('content', theme === 'light' ? '#F6F5F1' : '#0E0E10');
    }
  }, [theme, paletteId]);

  return (
    <div
      className="flex min-h-dvh flex-col overflow-x-clip"
      style={{ backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)' }}
    >
      <Header />
      <ReconnectBanner />
      <div className="flex-1">
        {route.name === 'home' && <HomePage />}
        {route.name === 'how-to-play' && <HowToPlayPage />}
        {route.name === 'room' && <RoomPage code={route.code} />}
        {route.name === 'replay' && <ReplayPage code={route.code} />}
      </div>
    </div>
  );
}
