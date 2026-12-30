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

const LIVE_TRACES = [
  {
    avatar: '🦊',
    name: 'Maya',
    time: '00:28',
    solved: true,
    rows: [
      ['A', 'P', 'A', 'A', 'C'],
      ['P', 'A', 'C', 'A', 'C'],
      ['C', 'C', 'C', 'C', 'C'],
    ] as const,
  },
  {
    avatar: '🦉',
    name: 'Arjun',
    time: '3/6',
    solved: false,
    rows: [
      ['A', 'A', 'P', 'A', 'A'],
      ['A', 'C', 'A', 'P', 'C'],
      ['P', 'C', 'A', 'C', 'C'],
    ] as const,
  },
] as const;

export function HeroPreview() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const reduceMotion = useReducedMotion() === true;

  return (
    <div
      className="ui-card mx-auto flex w-full max-w-[380px] flex-col gap-5 rounded-2xl p-5"
      aria-hidden="true"
    >
      {/* Card header strip */}
      <div
        className="flex items-center justify-between border-b pb-3 text-xs"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <span className="font-display font-bold" style={{ color: 'var(--text-primary)' }}>
          Round 2 · Medium
        </span>
        <span className="font-mono-num font-semibold" style={{ color: 'var(--accent)' }}>
          00:34
        </span>
      </div>

      {/* Main letterpress sample */}
      <div className="flex flex-col gap-2">
        {TRACE_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-5 gap-2">
            {row.map((cell, cIdx) => (
              <motion.div
                key={`${paletteId}-${rIdx}-${cIdx}`}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { duration: 0.22, delay: rIdx * 0.08 + cIdx * 0.03 }
                }
                style={{
                  backgroundColor: palette[cell.tile].hex,
                  color: '#ffffff',
                  boxShadow: 'inset 0 -3px 0 rgba(0, 0, 0, 0.2)',
                }}
                className="tile-letter flex aspect-square items-center justify-center rounded-lg text-2xl select-none"
              >
                {cell.ch}
              </motion.div>
            ))}
          </div>
        ))}
      </div>

      {/* Aligned opponent trace strip */}
      <div
        className="grid grid-cols-2 gap-3 border-t pt-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {LIVE_TRACES.map((opp) => (
          <div
            key={opp.name}
            className="rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: opp.solved ? 'var(--accent-border)' : 'var(--border-subtle)',
            }}
          >
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span
                className="flex items-center gap-1 font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                <span>{opp.avatar}</span>
                {opp.name}
              </span>
              <span
                className="font-mono-num text-[10px] font-bold"
                style={{ color: opp.solved ? 'var(--accent)' : 'var(--text-muted)' }}
              >
                {opp.solved ? `✓ ${opp.time}` : opp.time}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              {opp.rows.map((row, rIdx) => (
                <div key={rIdx} className="grid grid-cols-5 gap-1">
                  {row.map((tile, cIdx) => (
                    <span
                      key={cIdx}
                      className="h-3 rounded-[3px]"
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
