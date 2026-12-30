import { motion, useReducedMotion } from 'motion/react';
import { getPalette } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

const DEMO_WORD = [
  { ch: 'T', tile: 'C' },
  { ch: 'R', tile: 'P' },
  { ch: 'A', tile: 'A' },
  { ch: 'C', tile: 'C' },
  { ch: 'E', tile: 'C' },
] as const;

const OPPONENT_SNIPS = [
  {
    name: 'ARIA',
    ping: '24ms',
    rows: [
      ['A', 'P', 'A', 'A', 'C'],
      ['P', 'A', 'C', 'A', 'C'],
      ['C', 'C', 'C', 'C', 'C'],
    ] as const,
    solved: true,
  },
  {
    name: 'KAI',
    ping: '41ms',
    rows: [
      ['A', 'A', 'P', 'A', 'A'],
      ['A', 'C', 'A', 'P', 'C'],
    ] as const,
    solved: false,
  },
] as const;

export function HeroPreview() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const reduceMotion = useReducedMotion() === true;

  return (
    <div className="relative mx-auto flex w-full max-w-sm flex-col items-center gap-4">
      {/* Live-flipping 5-letter hero word strip */}
      <div className="surface-card flex items-center gap-2 rounded-2xl p-3" aria-hidden="true">
        {DEMO_WORD.map((item, idx) => (
          <motion.div
            key={`${paletteId}-${item.ch}`}
            initial={reduceMotion ? false : { rotateX: 90, opacity: 0.4 }}
            animate={{ rotateX: 0, opacity: 1 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.45, delay: idx * 0.12 }}
            className="relative flex h-12 w-12 items-center justify-center rounded-lg font-mono text-xl font-bold text-white shadow-lg sm:h-13 sm:w-13"
            style={{
              backgroundColor: palette[item.tile].hex,
              boxShadow:
                item.tile === 'C'
                  ? `0 8px 24px -8px var(--accent-glow)`
                  : item.tile === 'P'
                    ? `0 8px 24px -8px var(--accent-2-glow)`
                    : 'none',
            }}
          >
            {item.ch}
          </motion.div>
        ))}
      </div>

      {/* Grounded side-by-side mini opponent trace cards */}
      <div className="flex w-full items-start justify-center gap-3" aria-hidden="true">
        {OPPONENT_SNIPS.map((opp) => (
          <div
            key={opp.name}
            className="surface-card w-36 rounded-xl p-2.5"
            style={{
              borderColor: opp.solved ? 'var(--accent-border)' : 'var(--border-subtle)',
            }}
          >
            <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                {opp.name}
              </span>
              <span style={{ color: opp.solved ? 'var(--accent)' : 'var(--text-muted)' }}>
                {opp.solved ? '✓ SOLVED' : opp.ping}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              {opp.rows.map((row, rIdx) => (
                <div key={rIdx} className="grid grid-cols-5 gap-1">
                  {row.map((tile, cIdx) => (
                    <span
                      key={cIdx}
                      className="h-4 rounded-[3px]"
                      style={{ backgroundColor: palette[tile].hex }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
