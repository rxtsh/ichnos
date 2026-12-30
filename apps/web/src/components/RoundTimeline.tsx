import { useEffect, useMemo, useState } from 'react';
import type { GuessRow, Pattern, Standing } from '@ichnos/protocol';
import { getPalette } from '../lib/colors.js';
import { formatClockTime, formatPreciseMs } from '../lib/format-time.js';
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
      t === 'player.exhausted' ||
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

export function RoundTimeline({ code, matchId, refreshKey = 0 }: RoundTimelineProps) {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);

  const [events, setEvents] = useState<readonly ReplayEvent[]>([]);
  const [players, setPlayers] = useState<Readonly<Record<string, ReplayPlayerMeta>>>({});
  const [selectedRound, setSelectedRound] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
          throw new Error(res.status === 409 ? 'Series not complete yet.' : 'Replay not found.');
        }
        return (await res.json()) as {
          players?: Record<string, ReplayPlayerMeta>;
          events: ReplayEvent[];
        };
      })
      .then((data) => {
        if (!active) return;
        setEvents(data.events);
        setPlayers(data.players ?? {});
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

  const getPlayer = (pid: string | undefined): ReplayPlayerMeta => {
    if (pid === undefined) return { name: 'Player', avatar: '🐺' };
    return players[pid] ?? { name: pid.slice(0, 6), avatar: '🐺' };
  };

  if (error !== null) {
    return (
      <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
        {error}
      </p>
    );
  }

  if (loading || activeRound === undefined) {
    return (
      <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
        Loading timeline...
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Minimal underline tabs */}
      <div
        className="flex flex-wrap gap-1 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
        role="tablist"
      >
        {rounds.map((r) => {
          const active = r.roundIndex === activeRound.roundIndex;
          return (
            <button
              key={r.roundIndex}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedRound(r.roundIndex);
              }}
              className="ui-focus -mb-px border-b-2 px-3.5 py-2 text-xs font-semibold transition"
              style={{
                borderColor: active ? 'var(--accent)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Round {r.roundIndex + 1} ·{' '}
              <span className="font-display tracking-wide">{r.word}</span>
            </button>
          );
        })}
      </div>

      {/* Round meta + word */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {Array.from(activeRound.word).map((ch, idx) => (
              <span
                key={idx}
                style={{ backgroundColor: palette.C.hex, color: '#ffffff' }}
                className="tile-letter flex h-8 w-8 items-center justify-center rounded-[3px] text-sm uppercase"
              >
                {ch}
              </span>
            ))}
          </div>
          <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
            Started {formatClockTime(activeRound.startedAt)}
          </span>
        </div>
      </div>

      {/* Round player summary rows */}
      {activeRound.standings.length > 0 && (
        <div
          className="divide-y border-t border-b text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {activeRound.standings.map((s) => {
            const meta = getPlayer(s.playerId);
            return (
              <div key={s.playerId} className="flex items-center justify-between gap-2 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="font-mono-num w-6 font-bold"
                    style={{ color: s.placement === 1 ? 'var(--accent)' : 'var(--text-muted)' }}
                  >
                    {s.placement !== undefined ? `#${s.placement}` : 'DNF'}
                  </span>
                  <span aria-hidden="true" className="text-sm">
                    {meta.avatar}
                  </span>
                  <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {meta.name}
                  </span>
                </div>
                <div
                  className="font-mono-num flex shrink-0 items-center gap-3 text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>{s.solveMs !== undefined ? formatPreciseMs(s.solveMs) : '—'}</span>
                  <span>{s.guessesUsed}/6</span>
                  <span
                    className="w-12 text-right font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {(s.finalScore ?? s.points).toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Chronological color-only timeline */}
      <ol className="divide-y text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
        {activeRound.events.map((ev) => {
          const relMs = Math.max(0, ev.createdAt - activeRound.startedAt);
          const t = ev.data.type;
          const player = getPlayer(ev.data.playerId);

          return (
            <li key={ev.seq} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="font-mono-num w-16 shrink-0 text-[11px] font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  +{formatPreciseMs(relMs)}
                </span>

                {t === 'round.started' && (
                  <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                    Round {activeRound.roundIndex + 1} started
                  </span>
                )}

                {t === 'guess.accepted' && (
                  <>
                    <span aria-hidden="true">{player.avatar}</span>
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {player.name}
                    </span>
                    <span
                      className="font-mono-num text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {(ev.data.row ?? 0) + 1}/6
                    </span>
                    <span className="flex items-center gap-[3px]" aria-label="Color pattern">
                      {(ev.data.pattern ?? []).map((tile, idx) => (
                        <span
                          key={idx}
                          style={{ backgroundColor: palette[tile].hex }}
                          className="inline-block h-4 w-4 rounded-[2px]"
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
                      {player.name} solved in {formatPreciseMs(ev.data.solveMs ?? relMs)} (
                      {(ev.data.row ?? 0) + 1}/6)
                    </span>
                  </>
                )}

                {t === 'player.exhausted' && (
                  <>
                    <span aria-hidden="true">{player.avatar}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {player.name} out of guesses (6/6)
                    </span>
                  </>
                )}

                {t === 'sudden_death.started' && (
                  <span className="font-bold" style={{ color: 'var(--accent-2)' }}>
                    Sudden death started
                  </span>
                )}

                {t === 'round.settled' && (
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Settled — word was{' '}
                    <span className="font-display tracking-wide" style={{ color: 'var(--accent)' }}>
                      {ev.data.word}
                    </span>
                  </span>
                )}
              </div>

              <span className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {formatClockTime(ev.createdAt)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
