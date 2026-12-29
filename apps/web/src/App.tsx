import { Header } from './components/Header.js';
import { ReconnectBanner } from './components/ReconnectBanner.js';
import { useRoute } from './lib/router.js';
import { HomePage } from './pages/HomePage.js';
import { HowToPlayPage } from './pages/HowToPlayPage.js';
import { ReplayPage } from './pages/ReplayPage.js';
import { RoomPage } from './pages/RoomPage.js';

export function App() {
  const route = useRoute();

  return (
    <div className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-100">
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
