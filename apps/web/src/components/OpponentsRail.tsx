import { useEffect, useRef, useState } from 'react';
import { TEAM_LABELS, type ProjectedRoomState, type TeamId } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { QuotaPips } from './TeamTurnBanner.js';

interface OpponentsRailProps {
  readonly room: ProjectedRoomState;
  readonly paletteId: PaletteId;
}

function TeamRailSection({
  room,
  teamId,
  paletteId,
}: {
  readonly room: ProjectedRoomState;
  readonly teamId: TeamId;
  readonly paletteId: PaletteId;
}) {
  const palette = getPalette(paletteId);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const team = round?.teams?.[teamId];
  const prevRowCountRef = useRef<number>(team?.totalRows ?? 0);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    const next = team?.totalRows ?? 0;
    if (next > prevRowCountRef.current) {
      setPulse(true);
      const id = window.setTimeout(() => {
        setPulse(false);
      }, 450);
      prevRowCountRef.current = next;
      return () => {
        clearTimeout(id);
      };
    }
    prevRowCountRef.current = next;
    return undefined;
  }, [team?.totalRows]);

  if (team === undefined) return null;

  const isMyTeam = room.you.teamId === teamId;
  const isSolved = team.status === 'solved';
  const showLetters = isMyTeam && team.board !== undefined;
  const playerMap = new Map(room.players.map((p) => [p.playerId, p]));

  return (
    <div
      data-team-id={teamId}
      className={`min-w-[160px] shrink-0 rounded-xl border p-2.5 transition-all lg:min-w-0 ${
        pulse ? 'ring-2 ring-[var(--accent)]' : ''
      }`}
      style={{
        borderColor: isSolved ? 'var(--accent-border)' : 'var(--border-subtle)',
        backgroundColor: isSolved
          ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))'
          : 'var(--bg-surface)',
      }}
    >
      <div className="mb-1.5 flex items-center justify-between gap-1 font-mono text-[11px]">
        <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
          {team.label || TEAM_LABELS[teamId]}
          {isMyTeam ? ' · you' : ''}
        </span>
        {isSolved && (
          <span
            className="shrink-0 rounded px-1 font-mono text-[10px] font-bold text-white"
            style={{ backgroundColor: palette.C.hex }}
          >
            ✓ {team.solveMs !== undefined ? formatElapsedMs(team.solveMs) : ''}
          </span>
        )}
      </div>

      {/* Teammates see full letters; opponents & spectators see color patterns only */}
      <div className="mx-auto grid w-fit grid-cols-5 gap-[3px]" aria-label={`${team.label} board`}>
        {Array.from({ length: 6 }).map((_, rIdx) => {
          const rowWithLetters = showLetters ? team.board[rIdx] : undefined;
          const rowPattern = team.revealedPatterns[rIdx];
          return Array.from({ length: 5 }).map((__, cIdx) => {
            const tile = rowWithLetters?.pattern[cIdx] ?? rowPattern?.[cIdx];
            const ch = showLetters ? (rowWithLetters?.word[cIdx] ?? '') : '';
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                style={{
                  backgroundColor: tile !== undefined ? palette[tile].hex : 'var(--bg-key)',
                }}
                className={`flex items-center justify-center rounded-[2px] font-mono text-[9px] font-bold text-white ${
                  showLetters ? 'h-4 w-4' : 'h-3 w-3'
                }`}
              >
                {ch}
              </div>
            );
          });
        })}
      </div>

      <div className="mt-2 space-y-1">
        {team.turnOrder.map((pid) => {
          const pl = playerMap.get(pid);
          const quota = team.quotas[pid];
          const isActive = team.status === 'racing' && team.activePlayerId === pid;
          return (
            <div
              key={pid}
              data-player-id={pid}
              className="flex items-center justify-between gap-1 text-[10px]"
              style={{
                color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                opacity: pl?.presence === 'abandoned' ? 0.45 : 1,
              }}
            >
              <span className="truncate font-medium">
                {isActive ? '▸ ' : ''}
                {pl?.name ?? pid.slice(0, 6)}
              </span>
              {quota !== undefined && <QuotaPips quota={quota} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OpponentsRail({ room, paletteId }: OpponentsRailProps) {
  const voteKick = useGameStore((s) => s.voteKick);
  const palette = getPalette(paletteId);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);

  if (round?.teams !== undefined) {
    return (
      <section aria-label="Teams" className="w-full">
        <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible">
          <TeamRailSection room={room} teamId="team_a" paletteId={paletteId} />
          <div
            aria-hidden="true"
            className="hidden h-px w-full lg:block"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
          <TeamRailSection room={room} teamId="team_b" paletteId={paletteId} />
        </div>
      </section>
    );
  }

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
              className={`min-w-[96px] shrink-0 rounded-xl border p-2 transition-colors sm:min-w-[104px] sm:p-2.5 sm:backdrop-blur-md lg:min-w-0 ${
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

              <div
                className="mx-auto grid grid-cols-5 gap-[2px]"
                style={{ width: 68, height: 58 }}
                aria-label={`${opp.name} board: ${totalRows} guesses, ${pr?.status ?? 'waiting'}`}
              >
                {Array.from({ length: 6 }).map((_, rIdx) => {
                  const rowPattern = revealed[rIdx];
                  return Array.from({ length: 5 }).map((__, cIdx) => {
                    const tile = rowPattern?.[cIdx];
                    return (
                      <div
                        key={`${rIdx}-${cIdx}`}
                        style={{
                          backgroundColor: tile !== undefined ? palette[tile].hex : 'var(--bg-key)',
                        }}
                        className="rounded-[2px]"
                      />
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
