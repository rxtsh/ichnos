import type { ProjectedRoomState } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';

interface OpponentsRailProps {
  readonly room: ProjectedRoomState;
  readonly paletteId: PaletteId;
  readonly colorblind: boolean;
}

export function OpponentsRail({ room, paletteId, colorblind }: OpponentsRailProps) {
  const voteKick = useGameStore((s) => s.voteKick);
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
          const eligibleVoters = room.players.filter(
            (pl) =>
              pl.playerId !== opp.playerId && pl.presence === 'connected' && pl.role === 'player',
          ).length;
          const votes = room.kickVotes?.[opp.playerId] ?? [];
          const hasVoted = votes.includes(room.you.playerId);
          const canVote =
            room.you.role === 'player' &&
            !isAbandoned &&
            eligibleVoters >= 1 &&
            room.phase === 'ROUND_LIVE';

          return (
            <div
              key={opp.playerId}
              data-player-id={opp.playerId}
              style={{
                borderColor: isSolved ? 'var(--accent-border)' : 'var(--border-subtle)',
                backgroundColor: isSolved
                  ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))'
                  : 'var(--bg-surface)',
              }}
              className={`min-w-[104px] shrink-0 rounded-xl border p-2.5 backdrop-blur-md transition lg:min-w-0 ${
                isAbandoned ? 'opacity-45' : ''
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px]">
                <span
                  className="flex min-w-0 items-center gap-1 font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span aria-hidden="true" className="text-sm leading-none">
                    {opp.avatar ?? '🐺'}
                  </span>
                  <span className="truncate">{opp.name}</span>
                </span>
                {isSolved && (
                  <span
                    className="shrink-0 rounded px-1 font-mono text-[10px] font-bold text-white"
                    style={{ backgroundColor: palette.C.hex }}
                  >
                    ✓ {pr.solveMs !== undefined ? formatElapsedMs(pr.solveMs) : ''}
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

              {canVote && (
                <button
                  type="button"
                  onClick={() => {
                    voteKick(opp.playerId);
                  }}
                  className="mt-1.5 w-full rounded-md border py-0.5 font-mono text-[9px] font-semibold transition hover:opacity-90"
                  style={{
                    borderColor: hasVoted ? '#ef4444' : 'var(--border-subtle)',
                    backgroundColor: hasVoted ? 'rgba(239, 68, 68, 0.16)' : 'var(--bg-input)',
                    color: hasVoted ? '#f87171' : 'var(--text-muted)',
                  }}
                  title="Vote to kick this player (requires all other players)"
                >
                  {hasVoted
                    ? `Voted ${votes.length}/${eligibleVoters}`
                    : votes.length > 0
                      ? `Kick ${votes.length}/${eligibleVoters}`
                      : 'Vote kick'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
