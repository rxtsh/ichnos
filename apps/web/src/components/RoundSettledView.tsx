import type { ProjectedRoomState } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';
import { Button } from './ui/Button.js';
import { IconArrowRight } from './ui/Icons.js';

interface RoundSettledViewProps {
  readonly room: ProjectedRoomState;
  readonly paletteId: PaletteId;
}

export function RoundSettledView({ room, paletteId }: RoundSettledViewProps) {
  const skipSettled = useGameStore((s) => s.skipSettled);
  const palette = getPalette(paletteId);
  const series = room.series;
  const round = series?.rounds.find((r) => r.index === series.current);
  const settled = round?.settled;
  const isHost = room.hostId === room.you.playerId;

  if (round === undefined || settled === undefined || series === undefined) {
    return null;
  }

  const nameById = new Map(room.players.map((p) => [p.playerId, p.name]));
  const avatarById = new Map(room.players.map((p) => [p.playerId, p.avatar ?? '🐺']));

  return (
    <div className="ui-card mx-auto flex w-full max-w-3xl flex-col gap-5 rounded-2xl p-6">
      <div
        className="flex flex-wrap items-center justify-between gap-4 border-b pb-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Round {round.index + 1} of {series.roundCount} Settled
            {round.scoring !== undefined
              ? ` · ${round.scoring.tier} · Par ${Math.round(round.scoring.referenceMs / 1000)}s`
              : ''}
          </p>
          <div className="mt-2 flex gap-1.5" aria-label={`The word was ${settled.word}`}>
            {Array.from(settled.word).map((ch, i) => (
              <span
                key={i}
                style={{
                  backgroundColor: palette.C.hex,
                  color: '#ffffff',
                  boxShadow: 'inset 0 -3px 0 rgba(0, 0, 0, 0.2)',
                }}
                className="tile-letter flex h-11 w-11 items-center justify-center rounded-lg text-xl uppercase sm:h-12 sm:w-12 sm:text-2xl"
              >
                {ch}
              </span>
            ))}
          </div>
        </div>

        {isHost ? (
          <Button variant="primary" size="md" className="rounded-xl" onClick={skipSettled}>
            <span>{round.index + 1 < series.roundCount ? 'Next Round' : 'View Podium'}</span>
            <IconArrowRight size={15} />
          </Button>
        ) : (
          <span
            className="rounded-xl border px-3.5 py-2 text-xs font-medium"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-inset)',
              color: 'var(--text-muted)',
            }}
          >
            Waiting for host...
          </span>
        )}
      </div>

      {/* Standings rows with guess/time breakdown bars */}
      <div className="space-y-2.5">
        {settled.standings.map((s) => {
          const isMe = s.playerId === room.you.playerId;
          const finalScore = s.finalScore ?? s.points;
          const guessWeight = round.scoring?.guessWeight ?? 0.5;
          const timeWeight = round.scoring?.timeWeight ?? 0.5;
          const guessContrib = (s.guessScore ?? 0) * guessWeight;
          const timeContrib = (s.timeScore ?? 0) * timeWeight;
          const isAbandoned = s.failureReason === 'abandoned';

          return (
            <div
              key={s.playerId}
              className="flex flex-col gap-2 rounded-xl border px-4 py-3 text-xs"
              style={{
                borderColor: isMe ? 'var(--accent-border)' : 'var(--border-subtle)',
                backgroundColor: isMe ? 'var(--accent-soft)' : 'var(--bg-inset)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="font-mono-num w-6 font-bold"
                    style={{ color: s.placement === 1 ? 'var(--accent)' : 'var(--text-muted)' }}
                  >
                    {s.placement !== undefined ? `#${s.placement}` : '—'}
                  </span>
                  <span aria-hidden="true" className="text-base leading-none">
                    {avatarById.get(s.playerId) ?? '🐺'}
                  </span>
                  <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {nameById.get(s.playerId) ?? s.playerId}
                  </span>
                  {isMe && s.rttCreditMs !== undefined && s.rttCreditMs > 0 && (
                    <span className="font-mono-num text-[10px]" style={{ color: 'var(--accent)' }}>
                      (-{Math.round(s.rttCreditMs)}ms credit)
                    </span>
                  )}
                </div>

                <div
                  className="font-mono-num flex items-center gap-4"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>
                    {s.solveMs !== undefined
                      ? `${(s.solveMs / 1000).toFixed(2)}s`
                      : `DNF${s.failureReason !== undefined ? ` (${s.failureReason})` : ''}`}
                  </span>
                  <span>{s.guessesUsed}/6</span>
                  <span
                    className="w-16 text-right text-sm font-bold"
                    style={{ color: 'var(--accent)' }}
                  >
                    {finalScore.toFixed(2)}
                  </span>
                </div>
              </div>

              {s.status === 'solved' ? (
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-2 flex-1 overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-panel)' }}
                    aria-label={`Guess contribution ${guessContrib.toFixed(2)}, time contribution ${timeContrib.toFixed(2)}`}
                  >
                    <div
                      style={{
                        width: `${Math.min(100, guessContrib)}%`,
                        backgroundColor: palette.C.hex,
                      }}
                    />
                    <div
                      style={{
                        width: `${Math.min(100, timeContrib)}%`,
                        backgroundColor: palette.P.hex,
                      }}
                    />
                  </div>
                  <span
                    className="font-mono-num shrink-0 text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    G {guessContrib.toFixed(2)} · T {timeContrib.toFixed(2)}
                  </span>
                </div>
              ) : isAbandoned ? (
                <p className="text-[11px] italic" style={{ color: 'var(--text-muted)' }}>
                  The clock kept running while you were away.
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Revealed boards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {settled.standings.map((s) => {
          const rows = settled.boards[s.playerId] ?? [];
          return (
            <div
              key={s.playerId}
              className="rounded-xl border p-3 text-center"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-inset)',
              }}
            >
              <p
                className="mb-2 truncate text-xs font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                <span aria-hidden="true" className="mr-1.5">
                  {avatarById.get(s.playerId) ?? '🐺'}
                </span>
                {nameById.get(s.playerId) ?? s.playerId}
              </p>
              <div className="mx-auto flex w-fit flex-col gap-[3px]">
                {rows.map((row, rIdx) => (
                  <div key={rIdx} className="flex gap-[3px]">
                    {Array.from(row.word).map((ch, cIdx) => {
                      const tile = row.pattern[cIdx] ?? 'A';
                      return (
                        <span
                          key={cIdx}
                          style={{ backgroundColor: palette[tile].hex, color: '#ffffff' }}
                          className="tile-letter flex h-6 w-6 items-center justify-center rounded-[3px] text-[11px] uppercase"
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
