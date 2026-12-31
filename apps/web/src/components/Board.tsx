import type { GuessRow } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';

interface BoardProps {
  readonly rows: readonly GuessRow[];
  readonly currentInput: string;
  readonly pendingWord: string | null;
  readonly paletteId: PaletteId;
  readonly showSubmitter?: boolean;
  readonly playerNames?: ReadonlyMap<string, string>;
}

export function Board({
  rows,
  currentInput,
  pendingWord,
  paletteId,
  showSubmitter = false,
  playerNames,
}: BoardProps) {
  const palette = getPalette(paletteId);

  return (
    <div
      className="surface-card grid grid-rows-6 gap-1.5 rounded-2xl p-2.5 sm:p-3"
      role="grid"
      aria-label={showSubmitter ? 'Team board' : 'Your board'}
    >
      {Array.from({ length: 6 }).map((_, rIdx) => {
        const committed = rows[rIdx];
        const isCurrent = committed === undefined && rIdx === rows.length;
        const word = committed?.word ?? (isCurrent ? (pendingWord ?? currentInput) : '');
        const isWinningRow =
          committed !== undefined && committed.pattern.every((tile) => tile === 'C');
        const submitterHandle =
          committed?.submitterId !== undefined
            ? (playerNames?.get(committed.submitterId) ?? committed.submitterId.slice(0, 6))
            : '';

        return (
          <div key={rIdx} role="row" className="flex items-center gap-2">
            {showSubmitter && (
              <span
                className="w-16 shrink-0 truncate text-right font-mono text-[11px]"
                style={{ color: 'var(--text-muted)' }}
                title={submitterHandle || undefined}
              >
                {submitterHandle}
              </span>
            )}
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }).map((__, cIdx) => {
                const ch = word[cIdx] ?? '';
                const tile = committed?.pattern[cIdx];
                const isPending = isCurrent && pendingWord !== null;
                const isTyped = tile === undefined && ch.length > 0;

                const animClass =
                  tile !== undefined
                    ? isWinningRow
                      ? 'tile-reveal-win'
                      : 'tile-reveal'
                    : isTyped && !isPending
                      ? 'tile-pop'
                      : '';

                const flipDelayMs = cIdx * 95;
                const bounceDelayMs = 5 * 95 + 220 + cIdx * 75;

                const inlineStyle =
                  tile !== undefined
                    ? {
                        backgroundColor: palette[tile].hex,
                        borderColor: palette[tile].hex,
                        color: '#ffffff',
                        boxShadow: tile === 'C' ? '0 4px 14px -4px var(--accent-glow)' : undefined,
                        animationDelay: isWinningRow
                          ? `${flipDelayMs}ms, ${bounceDelayMs}ms`
                          : `${flipDelayMs}ms`,
                      }
                    : ch.length > 0
                      ? {
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: isPending ? 'var(--accent-border)' : 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-tile-empty)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        };

                return (
                  <div
                    key={`${rIdx}-${cIdx}-${tile ?? (ch.length > 0 ? ch : 'empty')}`}
                    role="gridcell"
                    aria-label={
                      ch.length > 0
                        ? tile !== undefined
                          ? `${ch}, ${palette[tile].label}`
                          : ch
                        : 'empty'
                    }
                    style={inlineStyle}
                    className={`relative flex h-12 w-12 items-center justify-center rounded-lg border-2 font-mono text-xl font-bold uppercase select-none sm:h-14 sm:w-14 sm:text-2xl ${animClass} ${
                      isPending ? 'opacity-75' : ''
                    }`}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
