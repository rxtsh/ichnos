import { useEffect, useRef, useState } from 'react';
import { TEAM_LABELS, type ProjectedRoomState, type TeamId } from '@ichnos/protocol';
import { tileCssVars } from '../lib/colors.js';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { HintUsedIcon } from './HintBulb.js';
import { QuotaPips } from './TeamTurnBanner.js';

interface OpponentsRailProps {
  readonly room: ProjectedRoomState;
}

function TeamRailSection({
  room,
  teamId,
}: {
  readonly room: ProjectedRoomState;
  readonly teamId: TeamId;
}) {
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
      className="min-w-[160px] shrink-0 rounded-[8px] border p-3 transition-colors lg:min-w-0"
      style={{
        borderColor: pulse || isSolved ? 'var(--border-hover)' : 'var(--border-subtle)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      <div className="mb-1.5 flex items-center justify-between gap-1 font-mono text-[11px]">
        <span
          className="flex min-w-0 items-center gap-1 truncate font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          <span className="truncate">
            {team.label || TEAM_LABELS[teamId]}
            {isMyTeam ? ' · you' : ''}
          </span>
          {!room.settings.hardMode && room.settings.hints === 'on' && team.hintUsed === true && (
            <HintUsedIcon />
          )}
        </span>
        {isSolved && (
          <span
            className="shrink-0 rounded-[4px] px-1 font-mono text-[10px] font-bold"
            style={{ backgroundColor: 'var(--tile-c)', color: 'var(--tile-c-fg)' }}
          >
            ✓ {team.solveMs !== undefined ? formatElapsedMs(team.solveMs) : ''}
          </span>
        )}
      </div>

      <div className="mx-auto grid w-fit grid-cols-5 gap-[3px]" aria-label={`${team.label} board`}>
        {Array.from({ length: 6 }).map((_, rIdx) => {
          const rowWithLetters = showLetters ? team.board[rIdx] : undefined;
          const rowPattern = team.revealedPatterns[rIdx];
          return Array.from({ length: 5 }).map((__, cIdx) => {
            const tile = rowWithLetters?.pattern[cIdx] ?? rowPattern?.[cIdx];
            const ch = showLetters ? (rowWithLetters?.word[cIdx] ?? '') : '';
            const ts = tile !== undefined ? tileCssVars(tile) : undefined;
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                style={{
                  backgroundColor: ts !== undefined ? ts.bg : 'var(--bg-input)',
                  color: ts !== undefined ? ts.fg : 'var(--text-primary)',
                }}
                className={`flex items-center justify-center rounded-[2px] font-mono text-[9px] font-bold ${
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

export function OpponentsRail({ room }: OpponentsRailProps) {
  const voteKick = useGameStore((s) => s.voteKick);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);

  if (round?.teams !== undefined) {
    return (
      <section aria-label="Teams" className="w-full">
        <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible">
          <TeamRailSection room={room} teamId="team_a" />
          <div
            aria-hidden="true"
            className="hidden h-px w-full lg:block"
            style={{ backgroundColor: 'var(--border-subtle)' }}
          />
          <TeamRailSection room={room} teamId="team_b" />
        </div>
      </section>
    );
  }

  const opponents = room.players.filter(
    (p) => p.playerId !== room.you.playerId && p.role === 'player',
  );

  if (opponents.length === 0) {
    return (
      <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
        No opponents racing yet.
      </p>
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
                borderColor: isSolved ? 'var(--border-hover)' : 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
              }}
              className={`min-w-[104px] shrink-0 rounded-[8px] border p-3 transition-colors lg:min-w-0 ${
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
                    className="shrink-0 rounded-[4px] px-1 font-mono text-[10px] font-bold"
                    style={{ backgroundColor: 'var(--tile-c)', color: 'var(--tile-c-fg)' }}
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
                          backgroundColor:
                            tile !== undefined ? tileCssVars(tile).bg : 'var(--bg-input)',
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
                <span className="inline-flex items-center gap-1">
                  <span>{totalRows}/6</span>
                  {!room.settings.hardMode &&
                    room.settings.hints === 'on' &&
                    pr?.hintUsed === true && <HintUsedIcon />}
                </span>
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
                  className="btn-quiet mt-1 h-8 w-full text-center font-mono text-[10px]"
                  style={{ color: hasVoted ? '#f87171' : 'var(--text-muted)' }}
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
