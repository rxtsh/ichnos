import { motion, useReducedMotion } from 'motion/react';
import type { GuessRow } from '@ichnos/protocol';
import { getPalette } from '../lib/colors.js';

interface BoardProps {
  readonly rows: readonly GuessRow[];
  readonly currentInput: string;
  readonly pendingWord: string | null;
  readonly colorblind: boolean;
}

export function Board({ rows, currentInput, pendingWord, colorblind }: BoardProps) {
  const palette = getPalette(colorblind);
  const reduceMotion = useReducedMotion() === true;

  return (
    <div className="grid grid-rows-6 gap-1.5" role="grid" aria-label="Your board">
      {Array.from({ length: 6 }).map((_, rIdx) => {
        const committed = rows[rIdx];
        const isCurrent = committed === undefined && rIdx === rows.length;
        const word = committed?.word ?? (isCurrent ? (pendingWord ?? currentInput) : '');

        return (
          <div key={rIdx} role="row" className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 5 }).map((__, cIdx) => {
              const ch = word[cIdx] ?? '';
              const tile = committed?.pattern[cIdx];
              const style =
                tile !== undefined
                  ? `${palette[tile].bg} ${palette[tile].border} text-white`
                  : ch.length > 0
                    ? isCurrent && pendingWord !== null
                      ? 'border-zinc-400 bg-zinc-800 text-zinc-100 opacity-75'
                      : 'border-zinc-500 bg-zinc-900 text-zinc-100'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-100';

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
                  className={`relative flex h-13 w-13 items-center justify-center rounded-md border-2 font-mono text-2xl font-bold uppercase select-none sm:h-14 sm:w-14 ${style}`}
                >
                  {ch}
                  {colorblind && tile !== undefined && (
                    <span className="absolute right-0.5 bottom-0 text-[9px] leading-none text-white/90">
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
