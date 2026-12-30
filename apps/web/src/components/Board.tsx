import { motion, useReducedMotion } from 'motion/react';
import type { GuessRow } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';

interface BoardProps {
  readonly rows: readonly GuessRow[];
  readonly currentInput: string;
  readonly pendingWord: string | null;
  readonly paletteId: PaletteId;
  readonly colorblind: boolean;
}

export function Board({ rows, currentInput, pendingWord, paletteId, colorblind }: BoardProps) {
  const palette = getPalette(paletteId);
  const reduceMotion = useReducedMotion() === true;

  return (
    <div
      className="surface-card grid grid-rows-6 gap-1.5 rounded-2xl p-3"
      role="grid"
      aria-label="Your board"
    >
      {Array.from({ length: 6 }).map((_, rIdx) => {
        const committed = rows[rIdx];
        const isCurrent = committed === undefined && rIdx === rows.length;
        const word = committed?.word ?? (isCurrent ? (pendingWord ?? currentInput) : '');

        return (
          <div key={rIdx} role="row" className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 5 }).map((__, cIdx) => {
              const ch = word[cIdx] ?? '';
              const tile = committed?.pattern[cIdx];
              const isPending = isCurrent && pendingWord !== null;

              const inlineStyle =
                tile !== undefined
                  ? {
                      backgroundColor: palette[tile].hex,
                      borderColor: palette[tile].hex,
                      color: '#ffffff',
                      boxShadow: tile === 'C' ? '0 4px 16px -4px var(--accent-glow)' : undefined,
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
                <motion.div
                  key={`${rIdx}-${cIdx}-${tile ?? 'empty'}`}
                  role="gridcell"
                  aria-label={
                    ch.length > 0
                      ? tile !== undefined
                        ? `${ch}, ${palette[tile].label}`
                        : ch
                      : 'empty'
                  }
                  initial={tile !== undefined && !reduceMotion ? { rotateX: 90 } : false}
                  animate={tile !== undefined ? { rotateX: 0 } : undefined}
                  transition={
                    tile !== undefined && !reduceMotion
                      ? { duration: 0.25, delay: cIdx * 0.25 }
                      : { duration: 0 }
                  }
                  style={inlineStyle}
                  className={`relative flex h-13 w-13 items-center justify-center rounded-lg border-2 font-mono text-2xl font-bold uppercase select-none sm:h-14 sm:w-14 ${
                    isPending ? 'opacity-75' : ''
                  }`}
                >
                  {ch}
                  {colorblind && tile !== undefined && (
                    <span className="absolute right-1 bottom-0.5 text-[9px] leading-none text-white/90">
                      {palette[tile].symbol}
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
