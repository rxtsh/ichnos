import type { ProjectedRoomState } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { IconCheck } from './ui/Icons.js';

interface OpponentsRailProps {
  readonly room: ProjectedRoomState;
  readonly paletteId: PaletteId;
}

export function OpponentsRail({ room, paletteId }: OpponentsRailProps) {
  const voteKick = useGameStore((s) => s.voteKick);
  const palette = getPalette(paletteId);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const opponents = room.players.filter(
    (p) => p.playerId !== room.you.playerId && p.role === 'player',
  );

  if (opponents.length === 0) {
    return (
      <div
        className="ui-panel rounded-xl px-4 py-3 text-xs font-medium lg:text-right"
        style={{ color: 'var(--text-muted)' }}
      >
        Solo round — no opponents
      </div>
    );
  }

  return (
    <section aria-label="Opponents" className="w-full">
      <div className="flex gap-2.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible">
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
                  ? 'color-mix(in srgb, var(--accent) 8%, var(--bg-panel))'
                  : 'var(--bg-panel)',
              }}
              className={`ui-panel min-w-[116px] shrink-0 rounded-xl p-3 transition lg:min-w-0 ${
                isAbandoned ? 'opacity-45' : ''
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-1.5 text-xs">
                <span
                  className="flex min-w-0 items-center gap-1.5 font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span aria-hidden="true" className="text-sm leading-none">
                    {opp.avatar ?? '🐺'}
                  </span>
                  <span className="truncate">{opp.name}</span>
                </span>
                {isSolved && (
                  <span
                    className="font-mono-num inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: palette.C.hex }}
                  >
                    <IconCheck size={10} />
                    {pr.solveMs !== undefined ? formatElapsedMs(pr.solveMs) : ''}
                  </span>
                )}
              </div>

              <div
                className="mx-auto grid grid-cols-5 gap-[3px] rounded-lg p-1.5"
                style={{ width: 82, height: 68, backgroundColor: 'var(--bg-inset)' }}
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
                                : 'var(--bg-panel)',
                        }}
                        className={`rounded-[2px] ${isPending ? 'animate-pulse opacity-60' : ''}`}
                      />
                    );
                  });
                })}
              </div>

              <div
                className="font-mono-num mt-2 flex items-center justify-between text-[10px]"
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
                  className="ui-focus font-mono-num mt-2 w-full rounded-md border py-1 text-[10px] font-semibold transition hover:opacity-90"
                  style={{
                    borderColor: hasVoted ? 'var(--danger-border)' : 'var(--border-subtle)',
                    backgroundColor: hasVoted ? 'var(--danger-soft)' : 'var(--bg-inset)',
                    color: hasVoted ? 'var(--danger)' : 'var(--text-muted)',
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
