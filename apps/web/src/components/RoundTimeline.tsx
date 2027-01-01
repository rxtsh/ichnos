import { useEffect, useMemo, useState } from 'react';
import {
  TEAM_LABELS,
  type GuessRow,
  type Pattern,
  type Standing,
  type TeamId,
} from '@ichnos/protocol';
import { getPalette } from '../lib/colors.js';
import {
  formatClockTime,
  formatFailureReason,
  formatHumanDuration,
  formatOrdinal,
} from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';

interface ReplayPlayerMeta {
  readonly name: string;
  readonly avatar: string;
}

interface ReplayEvent {
  readonly seq: number;
  readonly kind: string;
  readonly createdAt: number;
  readonly data: {
    readonly type?: string;
    readonly roundIndex?: number;
    readonly playerId?: string;
    readonly teamId?: TeamId;
    readonly solvedBy?: string;
    readonly from?: string;
    readonly to?: readonly string[];
    readonly amount?: number;
    readonly teams?: readonly { readonly teamId: TeamId; readonly label: string }[];
    readonly word?: string;
    readonly pattern?: Pattern;
    readonly row?: number;
    readonly solveMs?: number;
    readonly startedAt?: number;
    readonly endsAt?: number;
    readonly standings?: readonly Standing[];
    readonly boards?: Readonly<Record<string, readonly GuessRow[]>>;
  };
}

interface RoundSummary {
  readonly roundIndex: number;
  readonly word: string;
  readonly startedAt: number;
  readonly events: readonly ReplayEvent[];
  readonly standings: readonly Standing[];
}

function buildRounds(events: readonly ReplayEvent[]): RoundSummary[] {
  const byRound = new Map<number, ReplayEvent[]>();
  const startTimes = new Map<number, number>();
  const words = new Map<number, string>();
  const standings = new Map<number, readonly Standing[]>();

  for (const ev of events) {
    const t = ev.data.type;
    const r = ev.data.roundIndex;
    if (r === undefined) continue;
    if (
      t === 'round.started' ||
      t === 'guess.accepted' ||
      t === 'player.solved' ||
      t === 'team.solved' ||
      t === 'player.exhausted' ||
      t === 'team.exhausted' ||
      t === 'turn.skipped' ||
      t === 'quota.transferred' ||
      t === 'sudden_death.started' ||
      t === 'round.settled'
    ) {
      const list = byRound.get(r) ?? [];
      list.push(ev);
      byRound.set(r, list);
    }
    if (t === 'round.started' && ev.data.startedAt !== undefined) {
      startTimes.set(r, ev.data.startedAt);
    }
    if (t === 'round.settled') {
      if (ev.data.word !== undefined) words.set(r, ev.data.word);
      if (ev.data.standings !== undefined) standings.set(r, ev.data.standings);
    }
  }

  return [...byRound.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([roundIndex, list]) => ({
      roundIndex,
      word: words.get(roundIndex) ?? '—',
      startedAt: startTimes.get(roundIndex) ?? list[0]?.createdAt ?? 0,
      events: list,
      standings: standings.get(roundIndex) ?? [],
    }));
}

interface RoundTimelineProps {
  readonly code: string;
  readonly matchId?: number;
  readonly compact?: boolean;
  readonly refreshKey?: string | number;
}

export function RoundTimeline({
  code,
  matchId,
  compact = false,
  refreshKey = 0,
}: RoundTimelineProps) {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);

  const [events, setEvents] = useState<readonly ReplayEvent[]>([]);
  const [players, setPlayers] = useState<Readonly<Record<string, ReplayPlayerMeta>>>({});
  const [teamLabels, setTeamLabels] = useState<Readonly<Record<string, string>>>({});
  const [selectedRound, setSelectedRound] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSelectedRound(0);
  }, [code, matchId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const url =
      matchId !== undefined
        ? `/api/rooms/${code}/replay?matchId=${matchId}`
        : `/api/rooms/${code}/replay`;
    fetch(url)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(
            res.status === 409 ? 'Match is not finished yet.' : 'Timeline not found.',
          );
        }
        return (await res.json()) as {
          players?: Record<string, ReplayPlayerMeta>;
          teamLabels?: Record<string, string>;
          events: ReplayEvent[];
        };
      })
      .then((data) => {
        if (!active) return;
        const derivedLabels: Record<string, string> = { ...(data.teamLabels ?? {}) };
        for (const ev of data.events) {
          if (ev.data.type === 'teams.assigned' && ev.data.teams !== undefined) {
            for (const t of ev.data.teams) {
              if (t.teamId.length > 0 && t.label.length > 0) {
                derivedLabels[t.teamId] =
                  t.label === 'TEAM ■'
                    ? TEAM_LABELS.team_a
                    : t.label === 'TEAM □'
                      ? TEAM_LABELS.team_b
                      : t.label;
              }
            }
          }
        }
        setEvents(data.events);
        setPlayers(data.players ?? {});
        setTeamLabels(derivedLabels);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load timeline.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code, matchId, refreshKey]);

  const rounds = useMemo(() => buildRounds(events), [events]);
  const activeRound = rounds.find((r) => r.roundIndex === selectedRound) ?? rounds[0];

  const getTeamLabel = (tid: TeamId): string => teamLabels[tid] ?? TEAM_LABELS[tid];

  const getPlayer = (pid: string | undefined): ReplayPlayerMeta => {
    if (pid === undefined) return { name: 'Player', avatar: '🐺' };
    if (pid === 'team_a' || pid === 'team_b') {
      return { name: getTeamLabel(pid), avatar: '' };
    }
    return players[pid] ?? { name: pid.slice(0, 6), avatar: '🐺' };
  };

  if (error !== null) {
    return (
      <p className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        {error}
      </p>
    );
  }

  if (loading || activeRound === undefined) {
    return (
      <p className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        Loading round timeline...
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Round selector tabs */}
      <div className="flex flex-wrap gap-2">
        {rounds.map((r) => {
          const active = r.roundIndex === activeRound.roundIndex;
          return (
            <button
              key={r.roundIndex}
              type="button"
              data-active={active}
              onClick={() => {
                setSelectedRound(r.roundIndex);
              }}
              className="btn-secondary h-9 px-3.5 text-xs font-semibold"
            >
              Round {r.roundIndex + 1} · {r.word}
            </button>
          );
        })}
      </div>

      {/* Round summary + chronological timeline */}
      <div className={compact ? 'surface-inset p-4 sm:p-5' : 'surface-panel p-5 sm:p-6'}>
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Round {activeRound.roundIndex + 1} hidden word
            </p>
            <p
              className="font-mono-wordmark mt-0.5 text-2xl font-bold tracking-[0.2em]"
              style={{ color: 'var(--accent)' }}
            >
              {activeRound.word}
            </p>
          </div>
          <div className="text-right text-xs" style={{ color: 'var(--text-muted)' }}>
            <p>Started at</p>
            <p className="font-mono text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              {formatClockTime(activeRound.startedAt)}
            </p>
          </div>
        </div>

        {/* Per-player round summary */}
        {activeRound.standings.length > 0 && (
          <div className="mb-5 grid gap-2.5 sm:grid-cols-2">
            {activeRound.standings.map((s) => {
              const meta = getPlayer(s.playerId);
              return (
                <div
                  key={s.playerId}
                  className="flex items-center justify-between gap-3 rounded-[4px] px-3.5 py-2.5 text-sm"
                  style={{
                    backgroundColor: compact ? 'var(--bg-surface)' : 'var(--bg-input)',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono font-bold" style={{ color: 'var(--accent)' }}>
                      {s.placement !== undefined ? formatOrdinal(s.placement) : '—'}
                    </span>
                    {meta.avatar.length > 0 && (
                      <span aria-hidden="true" className="text-lg">
                        {meta.avatar}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p
                        className="truncate font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {meta.name}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {s.solveMs !== undefined
                          ? `Solved in ${formatHumanDuration(s.solveMs)}`
                          : formatFailureReason(s.failureReason)}
                      </p>
                    </div>
                  </div>
                  <div
                    className="shrink-0 text-right text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <p className="font-mono text-sm font-bold" style={{ color: 'var(--accent)' }}>
                      {(s.finalScore ?? s.points).toFixed(2)} points
                    </p>
                    <p>{s.guessesUsed} of 6 guesses</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <h3
          className="mb-3 font-mono text-xs font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Events in order
        </h3>

        <ol
          className="relative ml-2 space-y-3 border-l pl-5"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {activeRound.events.map((ev) => {
            const relMs = Math.max(0, ev.createdAt - activeRound.startedAt);
            const t = ev.data.type;
            const player = getPlayer(ev.data.playerId);

            return (
              <li key={ev.seq} className="relative text-sm">
                <span
                  className="absolute top-2.5 -left-[25px] h-2.5 w-2.5 rounded-[2px] border-2"
                  style={{
                    backgroundColor:
                      t === 'player.solved' || t === 'team.solved'
                        ? palette.C.hex
                        : t === 'sudden_death.started' || t === 'quota.transferred'
                          ? palette.P.hex
                          : 'var(--bg-elevated)',
                    borderColor:
                      t === 'player.solved' || t === 'team.solved'
                        ? palette.C.hex
                        : t === 'sudden_death.started' || t === 'quota.transferred'
                          ? palette.P.hex
                          : 'var(--border-strong)',
                  }}
                  aria-hidden="true"
                />

                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] px-3.5 py-2.5"
                  style={{
                    backgroundColor: compact ? 'var(--bg-surface)' : 'var(--bg-input)',
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-[4px] px-2 py-0.5 font-mono text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-key)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {relMs < 1000 ? 'Start' : formatHumanDuration(relMs)}
                    </span>

                    {t === 'round.started' && (
                      <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        Round {activeRound.roundIndex + 1} started
                      </span>
                    )}

                    {t === 'guess.accepted' && (
                      <>
                        {ev.data.teamId !== undefined && (
                          <span
                            className="text-xs font-semibold"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {getTeamLabel(ev.data.teamId)} ·
                          </span>
                        )}
                        <span aria-hidden="true">{player.avatar}</span>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {player.name}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          Guess {(ev.data.row ?? 0) + 1} of 6
                        </span>
                        <span className="flex items-center gap-1" aria-label="Color pattern">
                          {(ev.data.pattern ?? []).map((tile, idx) => (
                            <span
                              key={idx}
                              style={{ backgroundColor: palette[tile].hex }}
                              className="inline-block h-5 w-5 rounded-[3px]"
                              title={palette[tile].label}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                      </>
                    )}

                    {t === 'player.solved' && (
                      <>
                        <span aria-hidden="true">{player.avatar}</span>
                        <span className="font-bold" style={{ color: 'var(--accent)' }}>
                          {player.name} solved the word in{' '}
                          {formatHumanDuration(ev.data.solveMs ?? relMs)} ({(ev.data.row ?? 0) + 1}{' '}
                          of 6 guesses)
                        </span>
                      </>
                    )}

                    {t === 'team.solved' && (
                      <span className="font-bold" style={{ color: 'var(--accent)' }}>
                        {ev.data.teamId !== undefined ? getTeamLabel(ev.data.teamId) : 'Team'}{' '}
                        solved the word (by {getPlayer(ev.data.solvedBy).name}) in{' '}
                        {formatHumanDuration(ev.data.solveMs ?? relMs)} ({(ev.data.row ?? 0) + 1} of
                        6 guesses)
                      </span>
                    )}

                    {t === 'turn.skipped' && (
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {player.name}&apos;s turn timed out (guesses kept)
                      </span>
                    )}

                    {t === 'quota.transferred' && (
                      <span style={{ color: palette.P.hex }}>
                        {getPlayer(ev.data.from).name} left the round — {ev.data.amount ?? 0}{' '}
                        {ev.data.amount === 1 ? 'guess' : 'guesses'} passed to teammates
                      </span>
                    )}

                    {t === 'player.exhausted' && (
                      <>
                        <span aria-hidden="true">{player.avatar}</span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {player.name} ran out of guesses (all 6 used)
                        </span>
                      </>
                    )}

                    {t === 'team.exhausted' && (
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {ev.data.teamId !== undefined ? getTeamLabel(ev.data.teamId) : 'Team'} ran
                        out of guesses (all 6 used)
                      </span>
                    )}

                    {t === 'sudden_death.started' && (
                      <span className="font-bold" style={{ color: palette.P.hex }}>
                        Sudden death countdown started
                      </span>
                    )}

                    {t === 'round.settled' && (
                      <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                        Round finished — the word was {ev.data.word}
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                    {formatClockTime(ev.createdAt)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
