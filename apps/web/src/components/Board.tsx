import { motion, useReducedMotion } from 'motion/react';
import type { GuessRow } from '@ichnos/protocol';
import { getPalette, type PaletteId } from '../lib/colors.js';

interface BoardProps {
  readonly rows: readonly GuessRow[];
  readonly currentInput: string;
  readonly pendingWord: string | null;
  readonly paletteId: PaletteId;
}

export function Board({ rows, currentInput, pendingWord, paletteId }: BoardProps) {
  const palette = getPalette(paletteId);
  const reduceMotion = useReducedMotion() === true;

  return (
    <div
      className="ui-card grid grid-rows-6 gap-2 rounded-2xl p-3.5 sm:p-4"
      role="grid"
      aria-label="Your board"
    >
      {Array.from({ length: 6 }).map((_, rIdx) => {
        const committed = rows[rIdx];
        const isCurrent = committed === undefined && rIdx === rows.length;
        const word = committed?.word ?? (isCurrent ? (pendingWord ?? currentInput) : '');

        return (
          <div key={rIdx} role="row" className="grid grid-cols-5 gap-2">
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
                      boxShadow: 'inset 0 -3px 0 rgba(0, 0, 0, 0.2)',
                    }
                  : ch.length > 0
                    ? {
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: isPending ? 'var(--accent)' : 'var(--border-strong)',
                        color: 'var(--text-primary)',
                        boxShadow: 'inset 0 -2px 0 rgba(0, 0, 0, 0.14)',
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
                      ? { duration: 0.24, delay: cIdx * 0.14 }
                      : { duration: 0 }
                  }
                  style={inlineStyle}
                  className={`tile-letter flex h-[54px] w-[54px] items-center justify-center rounded-lg border-2 text-[1.75rem] uppercase select-none sm:h-[60px] sm:w-[60px] sm:text-[1.95rem] ${
                    ch.length > 0 && tile === undefined && !reduceMotion ? 'animate-tile-pop' : ''
                  } ${isPending ? 'opacity-70' : ''}`}
                >
                  {ch}
                </motion.div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
