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
        className="border-b pb-2 text-xs lg:border-b-0 lg:text-right"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        Solo round
      </div>
    );
  }

  return (
    <section aria-label="Opponents" className="w-full">
      <p
        className="mb-2 hidden text-[11px] font-semibold lg:block"
        style={{ color: 'var(--text-muted)' }}
      >
        Players ({opponents.length})
      </p>
      <div
        className="flex gap-3 overflow-x-auto pb-2 lg:flex-col lg:gap-0 lg:divide-y lg:overflow-x-visible lg:border-t lg:border-b lg:pb-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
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
              className={`min-w-[110px] shrink-0 rounded-md border p-2.5 lg:min-w-0 lg:rounded-none lg:border-0 lg:px-0 lg:py-3 ${
                isAbandoned ? 'opacity-45' : ''
              }`}
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'transparent',
              }}
            >
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span
                  className="flex min-w-0 items-center gap-1.5 font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span aria-hidden="true" className="text-sm leading-none">
                    {opp.avatar ?? '🐺'}
                  </span>
                  <span className="truncate">{opp.name}</span>
                </span>
                {isSolved ? (
                  <span
                    className="font-mono-num inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold"
                    style={{ color: palette.C.hex }}
                  >
                    <IconCheck size={11} />
                    {pr.solveMs !== undefined ? formatElapsedMs(pr.solveMs) : ''}
                  </span>
                ) : (
                  <span
                    className="font-mono-num shrink-0 text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {totalRows}/6
                  </span>
                )}
              </div>

              {/* Pure-color 6x5 mini grid — never letters before settlement */}
              <div
                className="grid grid-cols-5 gap-[2px]"
                style={{ width: 68, height: 56 }}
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
                                : 'var(--bg-inset)',
                        }}
                        className={`rounded-[2px] ${isPending ? 'animate-pulse opacity-60' : ''}`}
                      />
                    );
                  });
                })}
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10px]">
                <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {opp.pingMs !== undefined
                    ? `${opp.pingMs}ms`
                    : opp.presence === 'reconnecting'
                      ? 'away'
                      : '—'}
                </span>
                {canVote && (
                  <button
                    type="button"
                    onClick={() => {
                      voteKick(opp.playerId);
                    }}
                    className="ui-focus font-mono-num text-[10px] font-semibold underline-offset-2 hover:underline"
                    style={{ color: hasVoted ? 'var(--danger)' : 'var(--text-muted)' }}
                    title="Vote to kick this player (requires all other players)"
                  >
                    {hasVoted
                      ? `Voted ${votes.length}/${eligibleVoters}`
                      : votes.length > 0
                        ? `Kick ${votes.length}/${eligibleVoters}`
                        : 'Kick'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
