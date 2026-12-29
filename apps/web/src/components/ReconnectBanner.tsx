import { useGameStore } from '../store/game-store.js';

export function ReconnectBanner() {
  const connState = useGameStore((s) => s.connState);
  const resyncCount = useGameStore((s) => s.resyncCount);

  if (connState === 'idle' || connState === 'connected') {
    return null;
  }

  const label =
    connState === 'connecting'
      ? 'Connecting...'
      : connState === 'reconnecting'
        ? 'Reconnecting...'
        : connState === 'resynced'
          ? `Resynced (${resyncCount} events)`
          : 'Connection failed. Refresh to rejoin.';

  const color =
    connState === 'failed'
      ? 'bg-red-950 text-red-200 border-red-800'
      : connState === 'resynced'
        ? 'bg-teal-950 text-teal-200 border-teal-800'
        : 'bg-amber-950 text-amber-200 border-amber-800';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`border-b px-3 py-1.5 text-center text-xs font-medium ${color}`}
    >
      {label}
    </div>
  );
}
