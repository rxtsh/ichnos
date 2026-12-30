import { useEffect, useState } from 'react';
import type { ProjectedRoomState } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';
import { verifyCommitReveal } from '../lib/verify.js';
import { useGameStore } from '../store/game-store.js';

interface RoundSettledViewProps {
  readonly room: ProjectedRoomState;
  readonly paletteId: PaletteId;
}

export function RoundSettledView({ room, paletteId }: RoundSettledViewProps) {
  const skipSettled = useGameStore((s) => s.skipSettled);
  const [verified, setVerified] = useState<boolean | null>(null);
  const palette = getPalette(paletteId);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const settled = round?.settled;
  const isHost = room.hostId === room.you.playerId;

  useEffect(() => {
    if (round === undefined || settled === undefined) return;
    let active = true;
    void verifyCommitReveal(settled.word, settled.salt, round.commitment).then((ok) => {
      if (active) setVerified(ok);
    });
    return () => {
      active = false;
    };
  }, [round, settled]);

  if (round === undefined || settled === undefined || series === undefined) {
    return null;
  }

  const nameById = new Map(room.players.map((p) => [p.playerId, p.name]));
  const avatarById = new Map(room.players.map((p) => [p.playerId, p.avatar ?? '🐺']));

  return (
    <div className="surface-card mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-2xl p-5">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <p className="text-xs tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            Round {round.index + 1} of {series.roundCount} Settled
          </p>
          <p
            className="font-mono-wordmark mt-0.5 text-3xl font-bold tracking-[0.2em]"
            style={{ color: 'var(--accent)' }}
          >
            {settled.word}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
              verified === true
                ? 'border-teal-600/60 bg-teal-950/60 text-teal-300'
                : verified === false
                  ? 'border-red-600/60 bg-red-950/60 text-red-300'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-400'
            }`}
            title={`SHA256(${settled.word}:${settled.salt})`}
          >
            {verified === true
              ? 'commit-reveal verified ✓'
              : verified === false
                ? 'verification failed'
                : 'verifying...'}
          </span>

          {isHost ? (
            <button
              type="button"
              onClick={skipSettled}
              className="accent-btn rounded-lg px-3.5 py-2 text-xs font-semibold focus-visible:outline-2"
            >
              {round.index + 1 < series.roundCount ? 'Next Round →' : 'View Podium →'}
            </button>
          ) : (
            <span
              className="rounded-lg border px-3 py-1.5 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-muted)',
              }}
            >
              Waiting for host...
            </span>
          )}
        </div>
      </div>

      {/* Standings timeline */}
      <div className="space-y-1.5">
        {settled.standings.map((s) => (
          <div
            key={s.playerId}
            className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-input)',
            }}
          >
            <div className="flex items-center gap-2">
              <span className="w-6 font-mono font-bold" style={{ color: 'var(--text-muted)' }}>
                {s.placement !== undefined ? `#${s.placement}` : '—'}
              </span>
              <span aria-hidden="true" className="text-base leading-none">
                {avatarById.get(s.playerId) ?? '🐺'}
              </span>
              <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                {nameById.get(s.playerId) ?? s.playerId}
              </span>
            </div>
            <div
              className="flex items-center gap-3 font-mono"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>{s.solveMs !== undefined ? `${(s.solveMs / 1000).toFixed(2)}s` : 'DNF'}</span>
              <span>{s.guessesUsed}/6</span>
              <span className="w-12 text-right font-bold" style={{ color: 'var(--accent)' }}>
                +{s.points}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* All boards now revealed with letters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {settled.standings.map((s) => {
          const rows = settled.boards[s.playerId] ?? [];
          return (
            <div
              key={s.playerId}
              className="rounded-xl border p-2.5 text-center"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-input)',
              }}
            >
              <p
                className="mb-1.5 truncate text-xs font-medium"
                style={{ color: 'var(--text-primary)' }}
              >
                <span aria-hidden="true" className="mr-1">
                  {avatarById.get(s.playerId) ?? '🐺'}
                </span>
                {nameById.get(s.playerId) ?? s.playerId}
              </p>
              <div className="mx-auto flex w-fit flex-col gap-0.5">
                {rows.map((row, rIdx) => (
                  <div key={rIdx} className="flex gap-0.5">
                    {Array.from(row.word).map((ch, cIdx) => {
                      const tile = row.pattern[cIdx] ?? 'A';
                      return (
                        <span
                          key={cIdx}
                          style={{ backgroundColor: palette[tile].hex }}
                          className="flex h-6 w-6 items-center justify-center rounded-[3px] font-mono text-[11px] font-bold text-white"
                        >
                          {ch}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
