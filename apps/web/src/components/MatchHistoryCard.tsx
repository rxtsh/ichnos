import { useEffect, useState } from 'react';
import type { MatchHistoryEntry } from '@ichnos/protocol';
import { formatClockTime, formatElapsedMs } from '../lib/format-time.js';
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
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <h2
          className="font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Match History ({matches.length})
        </h2>
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
          }}
          aria-expanded={open}
          className="btn-quiet h-8 px-2 font-mono text-[11px]"
        >
          {open ? 'Hide' : 'Show'}
        </button>
      </div>

      {open && (
        <div className="surface-panel space-y-3 p-5">
          {matches.map((match, idx) => {
            const isExpanded = expandedMatchId === match.id;
            return (
              <div
                key={match.id}
                className="surface-inset overflow-hidden"
                style={{
                  outline: isExpanded ? '1px solid var(--border-hover)' : undefined,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedMatchId(isExpanded ? null : match.id);
                  }}
                  aria-expanded={isExpanded}
                  className="btn-quiet w-full p-3 pb-2 text-left no-underline"
                >
                  <div
                    className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b pb-2 font-mono text-[11px]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      Match #{matches.length - idx} · {match.roundCount} round
                      {match.roundCount === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span style={{ color: 'var(--text-muted)' }}>
                        {formatClockTime(match.completedAt)}
                      </span>
                      <span
                        className="font-mono text-[10px] font-semibold"
                        style={{ color: isExpanded ? 'var(--accent)' : 'var(--text-secondary)' }}
                      >
                        {isExpanded ? 'Hide timeline' : 'View timeline'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px]">
                    {match.words.map((word, wIdx) => (
                      <span key={`${match.id}-${wIdx}`} style={{ color: 'var(--accent)' }}>
                        R{wIdx + 1}: {word}
                      </span>
                    ))}
                  </div>
                </button>

                <div
                  onClick={() => {
                    setExpandedMatchId(isExpanded ? null : match.id);
                  }}
                  className="cursor-pointer overflow-x-auto px-3 pb-3"
                >
                  <table className="w-full min-w-[440px] text-left text-[11px]">
                    <thead>
                      <tr
                        className="font-mono text-[10px] uppercase"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <th className="py-1 pr-2">Player</th>
                        <th className="px-2 py-1 text-center">Solved</th>
                        <th className="px-2 py-1 text-right">Avg Time</th>
                        <th className="px-2 py-1 text-right">Total</th>
                        <th className="px-2 py-1 text-right">Avg Guesses</th>
                        <th className="py-1 pl-2 text-right">Pts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {match.standings.map((s) => (
                        <tr key={s.playerId}>
                          <td className="py-1 pr-2">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="font-mono font-bold"
                                style={{ color: 'var(--accent)' }}
                              >
                                #{s.rank}
                              </span>
                              {s.avatar.length > 0 && <span aria-hidden="true">{s.avatar}</span>}
                              <span
                                className="font-medium"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {s.name}
                              </span>
                            </span>
                          </td>
                          <td
                            className="px-2 py-1 text-center font-mono"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {s.wordsSolved}/{s.roundCount}
                          </td>
                          <td
                            className="px-2 py-1 text-right font-mono"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {s.avgSolveMs !== null ? formatElapsedMs(s.avgSolveMs) : '—'}
                          </td>
                          <td
                            className="px-2 py-1 text-right font-mono"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {formatElapsedMs(s.totalSolveMs)}
                          </td>
                          <td
                            className="px-2 py-1 text-right font-mono"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {s.avgGuesses.toFixed(1)}
                          </td>
                          <td
                            className="py-1 pl-2 text-right font-mono font-bold"
                            style={{ color: 'var(--accent)' }}
                          >
                            {s.totalPoints.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {isExpanded && (
                  <div
                    className="border-t p-3"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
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
    </div>
  );
}
