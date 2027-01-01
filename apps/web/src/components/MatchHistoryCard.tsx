import { useEffect, useState } from 'react';
import type { MatchHistoryEntry } from '@ichnos/protocol';
import { formatClockTime, formatHumanDuration, formatOrdinal } from '../lib/format-time.js';
import { RoundTimeline } from './RoundTimeline.js';

interface MatchHistoryCardProps {
  readonly code: string;
  readonly refreshKey?: string | number;
}

export function MatchHistoryCard({ code, refreshKey = 0 }: MatchHistoryCardProps) {
  const [matches, setMatches] = useState<readonly MatchHistoryEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [expandedMatchId, setExpandedMatchId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/rooms/${code}/history`)
      .then(async (res) => {
        if (!res.ok) return { matches: [] as MatchHistoryEntry[] };
        return (await res.json()) as { matches: MatchHistoryEntry[] };
      })
      .then((data) => {
        if (!active) return;
        setMatches(data.matches);
      })
      .catch(() => {
        // ignore transient fetch errors
      });
    return () => {
      active = false;
    };
  }, [code, refreshKey]);

  if (matches.length === 0) return null;

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2
          className="font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Past matches in this room ({matches.length})
        </h2>
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
          }}
          aria-expanded={open}
          className="btn-secondary h-8 px-3 text-xs"
        >
          {open ? 'Hide history' : 'Show history'}
        </button>
      </div>

      {open && (
        <div className="space-y-4">
          {matches.map((match, idx) => {
            const isExpanded = expandedMatchId === match.id;
            const matchNumber = matches.length - idx;
            return (
              <div
                key={match.id}
                className="surface-panel overflow-hidden"
                style={{
                  borderColor: isExpanded ? 'var(--border-hover)' : 'var(--border-subtle)',
                }}
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:p-5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <h3
                      className="text-base font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Match {matchNumber} · {match.roundCount}{' '}
                      {match.roundCount === 1 ? 'round' : 'rounds'}
                    </h3>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Finished at {formatClockTime(match.completedAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setExpandedMatchId(isExpanded ? null : match.id);
                    }}
                    aria-expanded={isExpanded}
                    className="btn-secondary h-9 px-3.5 text-xs font-semibold"
                  >
                    {isExpanded ? 'Hide timeline' : 'View timeline'}
                  </button>
                </div>

                {/* Words list */}
                <div
                  className="flex flex-wrap gap-2 border-b px-4 py-3 sm:px-5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-input)',
                  }}
                >
                  {match.words.map((word, wIdx) => (
                    <span
                      key={`${match.id}-${wIdx}`}
                      className="rounded-[4px] border px-2.5 py-1 font-mono text-xs"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Round {wIdx + 1}: <strong style={{ color: 'var(--accent)' }}>{word}</strong>
                    </span>
                  ))}
                </div>

                {/* Clear readable rows */}
                <div className="space-y-2 p-4 sm:p-5">
                  {match.standings.map((s) => (
                    <div
                      key={s.playerId}
                      className="surface-inset flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="w-10 font-mono text-sm font-bold"
                          style={{
                            color: s.rank === 1 ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {formatOrdinal(s.rank)}
                        </span>
                        {s.avatar.length > 0 && (
                          <span aria-hidden="true" className="text-lg leading-none">
                            {s.avatar}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p
                            className="truncate text-sm font-semibold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {s.name}
                          </p>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            Solved {s.wordsSolved} of {s.roundCount}{' '}
                            {s.roundCount === 1 ? 'word' : 'words'} · Average{' '}
                            {s.avgGuesses.toFixed(1)} guesses
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-right">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Average time:{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {s.avgSolveMs !== null ? formatHumanDuration(s.avgSolveMs) : 'None'}
                          </strong>
                        </span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Total time:{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {formatHumanDuration(s.totalSolveMs)}
                          </strong>
                        </span>
                        <span
                          className="font-mono text-sm font-bold"
                          style={{ color: 'var(--accent)' }}
                        >
                          {s.totalPoints.toFixed(2)} points
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {isExpanded && (
                  <div
                    className="border-t p-4 sm:p-5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-input)',
                    }}
                  >
                    <RoundTimeline code={code} matchId={match.id} compact />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
