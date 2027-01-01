import { type ProjectedRoomState } from '@ichnos/protocol';
import { formatHumanDuration, formatOrdinal } from '../lib/format-time.js';
import { computeOverallStandings } from '../lib/standings.js';
import { useGameStore } from '../store/game-store.js';
import { MatchHistoryCard } from './MatchHistoryCard.js';
import { RoundTimeline } from './RoundTimeline.js';

interface SeriesCompleteViewProps {
  readonly room: ProjectedRoomState;
}

export function SeriesCompleteView({ room }: SeriesCompleteViewProps) {
  const restartSeries = useGameStore((s) => s.restartSeries);
  const isHost = room.hostId === room.you.playerId;
  const series = room.series;
  const isTeamMode = series?.teams !== undefined;
  const standings = computeOverallStandings(room);
  const winner = standings[0];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 py-2">
      {/* Winner spotlight */}
      <section className="surface-panel flex flex-col items-center gap-4 p-6 text-center sm:p-8">
        <p
          className="font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--accent)' }}
        >
          Match complete
        </p>

        <h1
          className="font-mono-wordmark text-3xl font-bold sm:text-4xl"
          style={{ color: 'var(--text-primary)' }}
        >
          {winner !== undefined ? `${winner.label} wins` : 'Final standings'}
        </h1>

        {winner !== undefined && (
          <div className="flex flex-col items-center gap-1">
            {winner.avatar.length > 0 && (
              <span aria-hidden="true" className="text-4xl leading-none">
                {winner.avatar}
              </span>
            )}
            <p className="font-mono text-lg font-bold" style={{ color: 'var(--accent)' }}>
              {winner.totalPoints.toFixed(2)} points total
            </p>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Solved {winner.wordsSolved} of {winner.roundsPlayed}{' '}
              {winner.roundsPlayed === 1 ? 'word' : 'words'} · Total time{' '}
              {formatHumanDuration(winner.totalTimeMs)}
            </p>
          </div>
        )}

        <div className="pt-2">
          {isHost ? (
            <button
              type="button"
              onClick={restartSeries}
              className="btn-primary h-11 px-6 text-sm focus-visible:outline-2"
            >
              Play again
            </button>
          ) : (
            <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Waiting for the host to start another match...
            </span>
          )}
        </div>
      </section>

      {/* Final standings cards (full words, no cramped abbreviations) */}
      <section>
        <h2
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Final overall standings ({isTeamMode ? 'Teams' : 'Players'})
        </h2>
        <div className="space-y-2.5">
          {standings.map((row) => {
            const isMe =
              row.teamId !== undefined
                ? room.you.teamId === row.teamId
                : row.id === room.you.playerId;
            return (
              <div
                key={row.id}
                className="surface-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                style={{
                  borderColor: isMe ? 'var(--border-hover)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-10 min-w-12 items-center justify-center rounded-[4px] px-2 font-mono text-sm font-bold"
                    style={{
                      backgroundColor: row.rank === 1 ? 'var(--tile-c)' : 'var(--bg-input)',
                      color: row.rank === 1 ? 'var(--tile-c-fg)' : 'var(--text-secondary)',
                    }}
                  >
                    {formatOrdinal(row.rank)}
                  </span>
                  {row.avatar.length > 0 && (
                    <span aria-hidden="true" className="text-2xl leading-none">
                      {row.avatar}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p
                      className="truncate text-base font-semibold sm:text-lg"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {row.label}
                      {isMe ? ' (You)' : ''}
                    </p>
                    <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                      Solved {row.wordsSolved} of {row.roundsPlayed}{' '}
                      {row.roundsPlayed === 1 ? 'word' : 'words'} · Average{' '}
                      {row.avgGuesses.toFixed(1)} guesses
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 border-t pt-3 text-left sm:flex sm:items-center sm:gap-6 sm:border-t-0 sm:pt-0 sm:text-right">
                  <div>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Average time
                    </p>
                    <p
                      className="font-mono text-sm font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {row.avgSolveMs !== null ? formatHumanDuration(row.avgSolveMs) : 'None'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Total time
                    </p>
                    <p
                      className="font-mono text-sm font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatHumanDuration(row.totalTimeMs)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Total score
                    </p>
                    <p className="font-mono text-base font-bold" style={{ color: 'var(--accent)' }}>
                      {row.totalPoints.toFixed(2)} points
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {standings.some((s, idx) => idx > 0 && s.rank === standings[idx - 1]?.rank) && (
          <p className="mt-2.5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Players within 0.05 points share placement. Ties break on total time (did not finish
            counts as 5 minutes), then total guesses.
          </p>
        )}
      </section>

      {/* Words from each round */}
      {series !== undefined && (
        <section>
          <h2
            className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Words in this match
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {series.rounds.map((r) => (
              <div key={r.index} className="surface-panel p-4 text-center">
                <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Round {r.index + 1}
                </p>
                <p
                  className="font-mono-wordmark mt-1 text-2xl font-bold tracking-[0.18em]"
                  style={{ color: 'var(--accent)' }}
                >
                  {r.settled?.word ?? '—'}
                </p>
                {r.scoring !== undefined && (
                  <p className="mt-1 text-xs capitalize" style={{ color: 'var(--text-secondary)' }}>
                    {r.scoring.tier} · Target {formatHumanDuration(r.scoring.referenceMs)}
                  </p>
                )}
                {r.settled?.meaning !== undefined && (
                  <p
                    className="mt-2 text-xs leading-relaxed"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {r.settled.meaning}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Round-by-round timeline */}
      <section>
        <h2
          className="mb-2 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Round-by-round timeline
        </h2>
        <div className="surface-panel p-5">
          <RoundTimeline code={room.code} compact refreshKey={room.phase} />
        </div>
      </section>

      <MatchHistoryCard code={room.code} refreshKey={room.phase} />
    </div>
  );
}
