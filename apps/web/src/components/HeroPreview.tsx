import { motion, useReducedMotion } from 'motion/react';
import { getPalette } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

const TRACE_ROWS = [
  [
    { ch: 'S', tile: 'A' },
    { ch: 'T', tile: 'P' },
    { ch: 'A', tile: 'A' },
    { ch: 'R', tile: 'P' },
    { ch: 'E', tile: 'C' },
  ],
  [
    { ch: 'C', tile: 'P' },
    { ch: 'R', tile: 'P' },
    { ch: 'A', tile: 'A' },
    { ch: 'T', tile: 'P' },
    { ch: 'E', tile: 'C' },
  ],
  [
    { ch: 'T', tile: 'C' },
    { ch: 'R', tile: 'C' },
    { ch: 'A', tile: 'C' },
    { ch: 'C', tile: 'C' },
    { ch: 'E', tile: 'C' },
  ],
] as const;

export function HeroPreview() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const reduceMotion = useReducedMotion() === true;

  return (
    <div className="mx-auto flex w-full max-w-[340px] flex-col gap-5" aria-hidden="true">
      {/* Sample letterpress board */}
      <div className="flex flex-col gap-[6px]">
        {TRACE_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-5 gap-[6px]">
            {row.map((cell, cIdx) => (
              <motion.div
                key={`${paletteId}-${rIdx}-${cIdx}`}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { duration: 0.25, delay: rIdx * 0.09 + cIdx * 0.04 }
                }
                style={{
                  backgroundColor: palette[cell.tile].hex,
                  color: '#ffffff',
                }}
                className="tile-letter flex aspect-square items-center justify-center rounded-[4px] text-2xl select-none"
              >
                {cell.ch}
              </motion.div>
            ))}
          </div>
        ))}
      </div>

      {/* Minimal color key legend */}
      <div
        className="flex items-center justify-between border-t pt-3 text-[11px]"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
      >
        {(['C', 'P', 'A'] as const).map((tile) => (
          <span key={tile} className="flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded-[2px]"
              style={{ backgroundColor: palette[tile].hex }}
            />
            <span className="capitalize">{palette[tile].label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
