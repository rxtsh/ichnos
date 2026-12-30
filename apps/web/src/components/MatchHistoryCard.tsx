import { useEffect, useState } from 'react';
import type { MatchHistoryEntry } from '@ichnos/protocol';
import { formatClockTime, formatElapsedMs } from '../lib/format-time.js';
import { RoundTimeline } from './RoundTimeline.js';
import { IconChevronDown, IconHistory } from './ui/Icons.js';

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
    <section className="border-t pt-5" style={{ borderColor: 'var(--border-subtle)' }}>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        className="ui-focus flex w-full items-center justify-between py-1 text-left"
      >
        <div className="flex items-center gap-2">
          <span style={{ color: 'var(--text-muted)' }}>
            <IconHistory size={15} />
          </span>
          <h2 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Match History
          </h2>
          <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
            ({matches.length})
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 text-xs font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          {open ? 'Hide' : 'Show'}
          <IconChevronDown
            size={14}
            className={`transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {open && (
        <div
          className="mt-3 divide-y border-t border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {matches.map((match, idx) => {
            const isExpanded = expandedMatchId === match.id;
            return (
              <div key={match.id} className="py-3">
                <button
                  type="button"
                  onClick={() => {
                    setExpandedMatchId(isExpanded ? null : match.id);
                  }}
                  aria-expanded={isExpanded}
                  className="ui-focus w-full rounded-md py-1 text-left transition hover:opacity-90"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-display font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Match #{matches.length - idx}
                      </span>
                      <span
                        className="font-mono-num text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {match.roundCount} {match.roundCount === 1 ? 'round' : 'rounds'} ·{' '}
                        {formatClockTime(match.completedAt)}
                      </span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-semibold"
                      style={{ color: isExpanded ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      {isExpanded ? 'Hide timeline' : 'View timeline'}
                      <IconChevronDown
                        size={13}
                        className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </div>

                  <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 font-mono-num text-[11px]">
                    {match.words.map((word, wIdx) => (
                      <span key={`${match.id}-${wIdx}`} style={{ color: 'var(--text-muted)' }}>
                        R{wIdx + 1}:{' '}
                        <strong className="font-display" style={{ color: 'var(--text-primary)' }}>
                          {word}
                        </strong>
                      </span>
                    ))}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[440px] text-left text-[11px]">
                      <thead>
                        <tr style={{ color: 'var(--text-muted)' }}>
                          <th className="py-1 pr-2 font-medium">Player</th>
                          <th className="px-2 py-1 text-center font-medium">Solved</th>
                          <th className="px-2 py-1 text-right font-medium">Avg Time</th>
                          <th className="px-2 py-1 text-right font-medium">Total</th>
                          <th className="px-2 py-1 text-right font-medium">Avg Guesses</th>
                          <th className="py-1 pl-2 text-right font-medium">Score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {match.standings.map((s) => (
                          <tr key={s.playerId}>
                            <td className="py-1 pr-2">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="font-mono-num font-bold"
                                  style={{
                                    color: s.rank === 1 ? 'var(--accent)' : 'var(--text-muted)',
                                  }}
                                >
                                  #{s.rank}
                                </span>
                                <span aria-hidden="true">{s.avatar}</span>
                                <span
                                  className="font-medium"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {s.name}
                                </span>
                              </span>
                            </td>
                            <td
                              className="font-mono-num px-2 py-1 text-center"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {s.wordsSolved}/{s.roundCount}
                            </td>
                            <td
                              className="font-mono-num px-2 py-1 text-right"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {s.avgSolveMs !== null ? formatElapsedMs(s.avgSolveMs) : '—'}
                            </td>
                            <td
                              className="font-mono-num px-2 py-1 text-right"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {formatElapsedMs(s.totalSolveMs)}
                            </td>
                            <td
                              className="font-mono-num px-2 py-1 text-right"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {s.avgGuesses.toFixed(1)}
                            </td>
                            <td
                              className="font-mono-num py-1 pl-2 text-right font-bold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {s.totalPoints.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </button>

                {isExpanded && (
                  <div
                    className="mt-3 border-t pt-3 pl-3"
                    style={{ borderColor: 'var(--border-subtle)' }}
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
