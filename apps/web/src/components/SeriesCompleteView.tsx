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
      <div className="surface-card flex flex-col gap-5 rounded-2xl p-6">
        <div className="text-center">
          <p
            className="font-mono text-xs tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Series Complete
          </p>
          <h1
            className="font-mono-wordmark mt-1 text-3xl font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            Final Standings
          </h1>
        </div>

        {/* Responsive standings table with human-readable metrics */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-separate border-spacing-y-2 text-left text-xs">
            <thead>
              <tr
                className="font-mono text-[10px] tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                <th className="px-3 pb-1">Player</th>
                <th className="px-2 pb-1 text-center">Solved</th>
                <th className="px-2 pb-1 text-right">Avg Time</th>
                <th className="px-2 pb-1 text-right">Total Time</th>
                <th className="px-2 pb-1 text-right">Avg Guesses</th>
                <th className="px-3 pb-1 text-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {detailed.map((s) => (
                <tr
                  key={s.playerId}
                  style={{
                    backgroundColor: s.rank === 1 ? 'var(--accent-soft)' : 'var(--bg-input)',
                  }}
                >
                  <td
                    className="rounded-l-xl border-y border-l px-3 py-3"
                    style={{
                      borderColor: s.rank === 1 ? 'var(--accent-border)' : 'var(--border-subtle)',
                    }}
                  >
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
                          ? TEAM_LABELS[s.playerId]
                          : (nameById.get(s.playerId) ?? s.playerId)}
                      </span>
                    </div>
                  </td>
                  <td
                    className="border-y px-2 py-3 text-center font-mono font-semibold"
                    style={{
                      borderColor: s.rank === 1 ? 'var(--accent-border)' : 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {s.wordsSolved}/{s.roundCount}
                  </td>
                  <td
                    className="border-y px-2 py-3 text-right font-mono"
                    style={{
                      borderColor: s.rank === 1 ? 'var(--accent-border)' : 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {s.avgSolveMs !== null ? formatElapsedMs(s.avgSolveMs) : '—'}
                  </td>
                  <td
                    className="border-y px-2 py-3 text-right font-mono"
                    style={{
                      borderColor: s.rank === 1 ? 'var(--accent-border)' : 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {formatElapsedMs(s.totalSolveMs)}
                  </td>
                  <td
                    className="border-y px-2 py-3 text-right font-mono"
                    style={{
                      borderColor: s.rank === 1 ? 'var(--accent-border)' : 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {s.avgGuesses.toFixed(1)}
                  </td>
                  <td
                    className="rounded-r-xl border-y border-r px-3 py-3 text-right font-mono text-sm font-bold"
                    style={{
                      borderColor: s.rank === 1 ? 'var(--accent-border)' : 'var(--border-subtle)',
                      color: 'var(--accent)',
                    }}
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
            Shared placement: scores within ±0.05 tie and break on total elapsed (DNF = 300s), then
            total guesses.
          </p>
        )}

        {series !== undefined && (
          <div
            className="flex flex-wrap justify-center gap-2 border-t pt-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {series.rounds.map((r) => (
              <span
                key={r.index}
                className="rounded-lg border px-2.5 py-1 font-mono text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-secondary)',
                }}
              >
                R{r.index + 1}:{' '}
                <strong style={{ color: 'var(--accent)' }}>{r.settled?.word ?? '—'}</strong>
                {r.scoring !== undefined
                  ? ` (Par ${Math.round(r.scoring.referenceMs / 1000)}s)`
                  : ''}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {isHost ? (
            <button
              type="button"
              onClick={restartSeries}
              className="accent-btn rounded-xl px-5 py-2.5 text-xs font-semibold focus-visible:outline-2"
            >
              Back to Lobby (New Game)
            </button>
          ) : (
            <span
              className="flex items-center rounded-xl border px-3.5 py-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-muted)',
              }}
            >
              Waiting for host to restart...
            </span>
          )}
        </div>
      </div>

      {/* Full round-by-round timeline directly on the end-game dashboard */}
      <div className="surface-card rounded-2xl p-5">
        <h2
          className="mb-3 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Round Timelines
        </h2>
        <RoundTimeline code={room.code} compact refreshKey={room.phase} />
      </div>

      {/* Room match history visible to everyone in the room */}
      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
