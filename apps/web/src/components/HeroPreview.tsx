import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getPalette, tileCssVars } from '../lib/colors.js';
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
    id: 'ARIA',
    name: 'ARIA',
    ping: '24ms',
    rows: [
      ['A', 'P', 'A', 'A', 'C'],
      ['P', 'A', 'C', 'A', 'C'],
      ['C', 'C', 'C', 'C', 'C'],
    ] as const,
    solved: true,
    nodeX: 76,
    pathD: 'M 164 0 C 164 30, 76 24, 76 56',
  },
  {
    id: 'KAI',
    name: 'KAI',
    ping: '41ms',
    rows: [
      ['A', 'A', 'P', 'A', 'A'],
      ['A', 'C', 'A', 'P', 'C'],
    ] as const,
    solved: false,
    nodeX: 252,
    pathD: 'M 164 0 C 164 30, 252 24, 252 56',
  },
] as const;

type HoveredTarget = 'strip' | 'ARIA' | 'KAI' | null;

export function HeroPreview() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const reduceMotion = useReducedMotion() === true;
  const [hovered, setHovered] = useState<HoveredTarget>(null);

  const spring = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 380, damping: 24 };

  const branchActive = (id: 'ARIA' | 'KAI') => hovered === 'strip' || hovered === id;

  return (
    <div
      className="relative mx-auto flex w-[328px] max-w-full flex-col items-center"
      aria-hidden="true"
      onMouseLeave={() => {
        setHovered(null);
      }}
    >
      {/* Flat value-stepped strip (zero shadow, zero glow) */}
      <motion.div
        onMouseEnter={() => {
          setHovered('strip');
        }}
        whileHover={reduceMotion ? undefined : { y: -3 }}
        transition={spring}
        className="relative z-10 flex cursor-pointer items-center gap-2 rounded-[8px] p-3"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        {DEMO_WORD.map((item, idx) => (
          <motion.div
            key={`${paletteId}-${item.ch}`}
            initial={reduceMotion ? false : { rotateX: 90, opacity: 0.4 }}
            animate={{ rotateX: 0, opacity: 1 }}
            whileHover={reduceMotion ? undefined : { y: -4 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.45, delay: idx * 0.08, y: { duration: 0.14 } }
            }
            className="relative flex h-12 w-12 items-center justify-center rounded-[4px] font-mono text-xl font-bold sm:h-[52px] sm:w-[52px]"
            style={{
              backgroundColor: tileCssVars(item.tile).bg,
              color: tileCssVars(item.tile).fg,
            }}
          >
            {item.ch}
          </motion.div>
        ))}
      </motion.div>

      {/* Connected flat SVG trace paths (no glow/drop-shadow) */}
      <svg
        viewBox="0 0 328 56"
        className="pointer-events-none -my-px h-14 w-[328px] overflow-visible"
        fill="none"
      >
        {OPPONENT_SNIPS.map((opp) => {
          const active = branchActive(opp.id);
          const strokeHex = opp.solved ? palette.C.hex : palette.P.hex;
          return (
            <g key={opp.id}>
              <path
                d={opp.pathD}
                stroke="var(--border-subtle)"
                strokeWidth={active ? 2 : 1.5}
                strokeLinecap="round"
                style={{ opacity: active ? 0.4 : 0.9, transition: 'opacity 180ms ease' }}
              />
              <path
                d={opp.pathD}
                stroke={strokeHex}
                strokeWidth={active ? 2.5 : 1.5}
                strokeLinecap="round"
                strokeDasharray="6 8"
                className={reduceMotion ? '' : 'animate-trace-dash'}
                style={{
                  opacity: active ? 1 : 0.45,
                  animationDuration: active ? '0.9s' : '2.2s',
                  transition: 'opacity 180ms ease, stroke-width 180ms ease',
                }}
              />
              <circle
                cx={opp.nodeX}
                cy={56}
                r={active ? 4.5 : 3.5}
                fill={active ? strokeHex : 'var(--bg-surface)'}
                stroke={strokeHex}
                strokeWidth="1.75"
                style={{ transition: 'r 180ms ease, fill 180ms ease' }}
              />
            </g>
          );
        })}

        <circle
          cx={164}
          cy={0}
          r={hovered !== null ? 5 : 4}
          fill={hovered !== null ? palette.C.hex : 'var(--bg-surface)'}
          stroke={palette.C.hex}
          strokeWidth="2"
          style={{ transition: 'r 180ms ease, fill 180ms ease' }}
        />
      </svg>

      {/* Borderless value-ramp opponent trace cards (keeps HomePage within 3 bordered surfaces) */}
      <div className="relative z-10 flex w-[328px] items-start justify-center gap-6">
        {OPPONENT_SNIPS.map((opp) => {
          const active = branchActive(opp.id);
          const isDirect = hovered === opp.id;
          return (
            <motion.div
              key={opp.id}
              onMouseEnter={() => {
                setHovered(opp.id);
              }}
              whileHover={reduceMotion ? undefined : { y: -3 }}
              transition={spring}
              className="w-[152px] cursor-pointer rounded-[8px] p-3"
              style={{
                backgroundColor: active ? 'var(--bg-surface-hover)' : 'var(--bg-surface)',
              }}
            >
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  {opp.name}
                </span>
                <span
                  style={{
                    color: opp.solved
                      ? 'var(--accent)'
                      : active
                        ? palette.P.hex
                        : 'var(--text-muted)',
                  }}
                >
                  {opp.solved ? '✓ SOLVED' : opp.ping}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {opp.rows.map((row, rIdx) => (
                  <div key={rIdx} className="grid grid-cols-5 gap-1">
                    {row.map((tile, cIdx) => (
                      <motion.span
                        key={cIdx}
                        animate={!reduceMotion && isDirect ? { y: [0, -2, 0] } : { y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: isDirect ? rIdx * 0.05 + cIdx * 0.02 : 0,
                        }}
                        className="h-4 rounded-[2px]"
                        style={{
                          backgroundColor: palette[tile].hex,
                          opacity: tile === 'A' && !active ? 0.65 : 1,
                        }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
