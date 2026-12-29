import { navigate } from '../lib/router.js';
import { useGameStore } from '../store/game-store.js';

export function Header() {
  const room = useGameStore((s) => s.room);
  const colorblind = useGameStore((s) => s.colorblind);
  const toggleColorblind = useGameStore((s) => s.toggleColorblind);

  const me = room?.players.find((p) => p.playerId === room.you.playerId);

  return (
    <header className="flex items-center justify-between border-b border-zinc-800 px-3 py-2.5 sm:px-5">
      <button
        type="button"
        onClick={() => {
          navigate('/');
        }}
        className="font-mono-wordmark text-lg font-bold tracking-tight text-zinc-100 hover:text-teal-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
      >
        ichnos
      </button>

      <div className="flex items-center gap-2 text-xs">
        {room !== null && (
          <div className="flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-zinc-300">
            <span>{room.code}</span>
            {me?.pingMs !== undefined && <span className="text-zinc-400">{me.pingMs}ms</span>}
            {room.you.rttCreditMs > 0 && (
              <span className="text-teal-400" title="RTT credit applied to your solves">
                -{Math.round(room.you.rttCreditMs)}ms
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={toggleColorblind}
          aria-pressed={colorblind}
          className={`rounded-md border px-2 py-1 font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 ${
            colorblind
              ? 'border-blue-500 bg-blue-950/60 text-blue-200'
              : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
          }`}
          title="Toggle colorblind palette and symbols"
        >
          {colorblind ? '●▲■ CB' : 'CB'}
        </button>

        <button
          type="button"
          onClick={() => {
            navigate('/how-to-play');
          }}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-300 hover:border-zinc-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
        >
          Rules
        </button>
      </div>
    </header>
  );
}
