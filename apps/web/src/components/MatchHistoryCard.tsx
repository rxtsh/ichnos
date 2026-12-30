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
    <div className="ui-card rounded-2xl p-5">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        className="ui-focus flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <span style={{ color: 'var(--text-muted)' }}>
            <IconHistory size={16} />
          </span>
          <h2 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Match History
          </h2>
          <span
            className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            {matches.length}
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 text-xs font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          {open ? 'Hide' : 'View'}
          <IconChevronDown
            size={14}
            className={`transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {open && (
        <div className="mt-4 space-y-3">
          {matches.map((match, idx) => {
            const isExpanded = expandedMatchId === match.id;
            return (
              <div
                key={match.id}
                className="overflow-hidden rounded-xl border transition"
                style={{
                  borderColor: isExpanded ? 'var(--accent-border)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-inset)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedMatchId(isExpanded ? null : match.id);
                  }}
                  aria-expanded={isExpanded}
                  className="ui-focus w-full p-4 text-left transition hover:opacity-95"
                >
                  <div
                    className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span
                      className="font-display font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Match #{matches.length - idx} · {match.roundCount} round
                      {match.roundCount === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className="font-mono-num text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {formatClockTime(match.completedAt)}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: isExpanded ? 'var(--accent-soft)' : 'var(--bg-panel)',
                          color: isExpanded ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {isExpanded ? 'Hide timeline' : 'Timeline'}
                        <IconChevronDown
                          size={12}
                          className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        />
                      </span>
                    </div>
                  </div>

                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {match.words.map((word, wIdx) => (
                      <span
                        key={`${match.id}-${wIdx}`}
                        className="font-mono-num rounded-md border px-2 py-0.5 text-[10px]"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-panel)',
                          color: 'var(--accent)',
                        }}
                      >
                        R{wIdx + 1}: <strong className="font-display">{word}</strong>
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
                                  style={{ color: 'var(--accent)' }}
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
                              style={{ color: 'var(--accent)' }}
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
                    className="border-t p-3.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-panel)',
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
