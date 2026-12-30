import type { ProjectedRoomState } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';

interface OpponentsRailProps {
  readonly room: ProjectedRoomState;
  readonly paletteId: PaletteId;
  readonly colorblind: boolean;
}

export function OpponentsRail({ room, paletteId, colorblind }: OpponentsRailProps) {
  const palette = getPalette(paletteId);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const opponents = room.players.filter(
    (p) => p.playerId !== room.you.playerId && p.role === 'player',
  );

  if (opponents.length === 0) {
    return (
      <div className="surface-card rounded-xl p-3 text-xs" style={{ color: 'var(--text-muted)' }}>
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
              style={{
                borderColor: isSolved ? 'var(--accent-border)' : 'var(--border-subtle)',
                backgroundColor: isSolved
                  ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))'
                  : 'var(--bg-surface)',
              }}
              className={`min-w-[94px] shrink-0 rounded-xl border p-2.5 backdrop-blur-md transition lg:min-w-0 ${
                isAbandoned ? 'opacity-45' : ''
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px]">
                <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {opp.name}
                </span>
                {isSolved && (
                  <span
                    className="rounded px-1 text-[10px] font-bold text-white"
                    style={{ backgroundColor: palette.C.hex }}
                  >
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
                    return (
                      <div
                        key={`${rIdx}-${cIdx}`}
                        style={{
                          backgroundColor:
                            tile !== undefined
                              ? palette[tile].hex
                              : isPending
                                ? 'var(--text-muted)'
                                : 'var(--bg-key)',
                        }}
                        className={`flex items-center justify-center rounded-[2px] text-[6px] text-white/90 ${
                          isPending ? 'animate-pulse opacity-60' : ''
                        }`}
                      >
                        {colorblind && tile !== undefined ? palette[tile].symbol : ''}
                      </div>
                    );
                  });
                })}
              </div>

              <div
                className="mt-1.5 flex items-center justify-between font-mono text-[10px]"
                style={{ color: 'var(--text-muted)' }}
              >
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
