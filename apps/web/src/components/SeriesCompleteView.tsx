import { TEAM_LABELS, type ProjectedRoomState } from '@ichnos/protocol';
import { formatElapsedMs } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { MatchHistoryCard } from './MatchHistoryCard.js';
import { RoundTimeline } from './RoundTimeline.js';

interface SeriesCompleteViewProps {
  readonly room: ProjectedRoomState;
}

interface DetailedStanding {
  readonly playerId: string;
  readonly rank: number;
  readonly totalPoints: number;
  readonly wordsSolved: number;
  readonly roundCount: number;
  readonly totalSolveMs: number;
  readonly avgSolveMs: number | null;
  readonly avgGuesses: number;
}

export function SeriesCompleteView({ room }: SeriesCompleteViewProps) {
  const restartSeries = useGameStore((s) => s.restartSeries);
  const isHost = room.hostId === room.you.playerId;
  const series = room.series;
  const baseStandings = series?.finalStandings ?? [];
  const nameById = new Map(room.players.map((p) => [p.playerId, p.name]));
  const avatarById = new Map(room.players.map((p) => [p.playerId, p.avatar ?? '🐺']));

  const isTeamMode = series?.teams !== undefined;

  const detailed: DetailedStanding[] = baseStandings.map((s) => {
    const rounds = series?.rounds ?? [];
    let wordsSolved = 0;
    let solvedTimeSum = 0;
    let totalGuesses = 0;

    for (const r of rounds) {
      if (isTeamMode && s.teamId !== undefined && r.teams !== undefined) {
        const tr = r.teams[s.teamId];
        totalGuesses += tr.totalRows;
        if (tr.status === 'solved') {
          wordsSolved += 1;
          solvedTimeSum += tr.solveMs ?? tr.board?.[tr.board.length - 1]?.solveMs ?? 0;
        }
        continue;
      }
      const pr = r.players[s.playerId];
      if (pr === undefined) continue;
      totalGuesses += pr.totalRows;
      if (pr.status === 'solved') {
        wordsSolved += 1;
        solvedTimeSum += pr.solveMs ?? pr.ownRows?.[pr.ownRows.length - 1]?.solveMs ?? 0;
      }
    }

    const roundCount = rounds.length;
    return {
      playerId: s.playerId,
      rank: s.rank,
      totalPoints: s.totalPoints,
      wordsSolved,
      roundCount,
      totalSolveMs: s.totalSolveMs,
      avgSolveMs: wordsSolved > 0 ? solvedTimeSum / wordsSolved : null,
      avgGuesses: roundCount > 0 ? totalGuesses / roundCount : 0,
    };
  });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <p
          className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Series Complete
        </p>
        <div className="surface-panel flex flex-col gap-5 p-5">
          <h1
            className="font-mono-wordmark text-center text-3xl font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            Final Standings
          </h1>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-separate border-spacing-y-2 text-left text-xs">
              <thead>
                <tr
                  className="font-mono text-[10px] tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <th className="px-3 pb-1">{isTeamMode ? 'Team' : 'Player'}</th>
                  <th className="px-2 pb-1 text-center">Solved</th>
                  <th className="px-2 pb-1 text-right">Avg Time</th>
                  <th className="px-2 pb-1 text-right">Total Time</th>
                  <th className="px-2 pb-1 text-right">Avg Guesses</th>
                  <th className="px-3 pb-1 text-right">Score</th>
                </tr>
              </thead>
              <tbody>
                {detailed.map((s) => (
                  <tr key={s.playerId} style={{ backgroundColor: 'var(--bg-input)' }}>
                    <td className="rounded-l-[4px] px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-6 font-mono text-sm font-bold"
                          style={{ color: 'var(--accent)' }}
                        >
                          #{s.rank}
                        </span>
                        {!isTeamMode && (
                          <span aria-hidden="true" className="text-lg leading-none">
                            {avatarById.get(s.playerId) ?? '🐺'}
                          </span>
                        )}
                        <span
                          className="text-sm font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {s.playerId === 'team_a' || s.playerId === 'team_b'
                            ? (() => {
                                const raw =
                                  series?.teams?.find((t) => t.teamId === s.playerId)?.label ??
                                  room.teamLabels?.[s.playerId] ??
                                  TEAM_LABELS[s.playerId];
                                if (raw === 'TEAM ■') return TEAM_LABELS.team_a;
                                if (raw === 'TEAM □') return TEAM_LABELS.team_b;
                                return raw;
                              })()
                            : (nameById.get(s.playerId) ?? s.playerId)}
                        </span>
                      </div>
                    </td>
                    <td
                      className="px-2 py-3 text-center font-mono font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {s.wordsSolved}/{s.roundCount}
                    </td>
                    <td
                      className="px-2 py-3 text-right font-mono"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {s.avgSolveMs !== null ? formatElapsedMs(s.avgSolveMs) : '—'}
                    </td>
                    <td
                      className="px-2 py-3 text-right font-mono"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatElapsedMs(s.totalSolveMs)}
                    </td>
                    <td
                      className="px-2 py-3 text-right font-mono"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {s.avgGuesses.toFixed(1)}
                    </td>
                    <td
                      className="rounded-r-[4px] px-3 py-3 text-right font-mono text-sm font-bold"
                      style={{ color: 'var(--accent)' }}
                    >
                      {s.totalPoints.toFixed(2)} pts
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {detailed.some((s, idx) => idx > 0 && s.rank === detailed[idx - 1]?.rank) && (
            <p className="text-center font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Shared placement: scores within ±0.05 tie and break on total elapsed (DNF = 300s),
              then total guesses.
            </p>
          )}

          {series !== undefined && (
            <p
              className="flex flex-wrap justify-center gap-x-4 gap-y-1 border-t pt-3 font-mono text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {series.rounds.map((r) => (
                <span key={r.index}>
                  R{r.index + 1}:{' '}
                  <strong style={{ color: 'var(--accent)' }}>{r.settled?.word ?? '—'}</strong>
                  {r.scoring !== undefined
                    ? ` (Par ${Math.round(r.scoring.referenceMs / 1000)}s)`
                    : ''}
                </span>
              ))}
            </p>
          )}

          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {isHost ? (
              <button
                type="button"
                onClick={restartSeries}
                className="btn-primary h-11 px-5 text-xs focus-visible:outline-2"
              >
                Play again
              </button>
            ) : (
              <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                Waiting for host to restart...
              </span>
            )}
          </div>
        </div>
      </div>

      <div>
        <h2
          className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Round Timelines
        </h2>
        <div className="surface-panel p-5">
          <RoundTimeline code={room.code} compact refreshKey={room.phase} />
        </div>
      </div>

      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
