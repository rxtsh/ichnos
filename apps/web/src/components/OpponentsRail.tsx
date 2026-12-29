import type { ProjectedRoomState } from '@ichnos/protocol';
import { getPalette } from '../lib/colors.js';

interface OpponentsRailProps {
  readonly room: ProjectedRoomState;
  readonly colorblind: boolean;
}

export function OpponentsRail({ room, colorblind }: OpponentsRailProps) {
  const palette = getPalette(colorblind);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const opponents = room.players.filter(
    (p) => p.playerId !== room.you.playerId && p.role === 'player',
  );

  if (opponents.length === 0) {
    return (
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-xs text-zinc-400">
        No opponents racing yet.
      </div>
    );
  }

  return (
    <section aria-label="Opponents" className="w-full">
      <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible">
        {opponents.map((opp) => {
          const pr = round?.players[opp.playerId];
          const revealed = pr?.revealedPatterns ?? [];
          const totalRows = pr?.totalRows ?? 0;
          const isAbandoned = opp.presence === 'abandoned';
          const isSolved = pr?.status === 'solved';

          return (
            <div
              key={opp.playerId}
              className={`min-w-[92px] shrink-0 rounded-lg border p-2 transition lg:min-w-0 ${
                isSolved ? 'border-teal-600/70 bg-teal-950/20' : 'border-zinc-800 bg-zinc-900/70'
              } ${isAbandoned ? 'opacity-45' : ''}`}
            >
              <div className="mb-1 flex items-center justify-between gap-1 text-[11px]">
                <span className="truncate font-medium text-zinc-200">{opp.name}</span>
                {isSolved && (
                  <span className={`rounded px-1 text-[10px] font-bold text-white ${palette.C.bg}`}>
                    ✓
                  </span>
                )}
              </div>

              {/* Pure-color 6x5 mini grid (~70x60px) — never letters before settlement */}
              <div
                className="mx-auto grid grid-cols-5 gap-[2px]"
                style={{ width: 68, height: 58 }}
                aria-label={`${opp.name} board: ${totalRows} guesses, ${pr?.status ?? 'waiting'}`}
              >
                {Array.from({ length: 6 }).map((_, rIdx) => {
                  const rowPattern = revealed[rIdx];
                  const isPending = rowPattern === undefined && rIdx < totalRows;
                  return Array.from({ length: 5 }).map((__, cIdx) => {
                    const tile = rowPattern?.[cIdx];
                    const cls =
                      tile !== undefined
                        ? palette[tile].bg
                        : isPending
                          ? 'bg-zinc-600/70 animate-pulse'
                          : 'bg-zinc-800';
                    return (
                      <div
                        key={`${rIdx}-${cIdx}`}
                        className={`flex items-center justify-center rounded-[2px] text-[6px] text-white/90 ${cls}`}
                      >
                        {colorblind && tile !== undefined ? palette[tile].symbol : ''}
                      </div>
                    );
                  });
                })}
              </div>

              <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-zinc-400">
                <span>{totalRows}/6</span>
                <span>
                  {opp.pingMs !== undefined
                    ? `${opp.pingMs}ms`
                    : opp.presence === 'reconnecting'
                      ? '...'
                      : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
