import { useState } from 'react';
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
      {/* Live-flipping 5-letter hero word strip */}
      <motion.div
        onMouseEnter={() => {
          setHovered('strip');
        }}
        whileHover={reduceMotion ? undefined : { y: -3, scale: 1.02 }}
        transition={spring}
        className="surface-card relative z-10 flex cursor-pointer items-center gap-2 rounded-2xl p-3 transition-colors"
        style={{
          borderColor: hovered !== null ? 'var(--accent-border)' : 'var(--border-subtle)',
          boxShadow:
            hovered !== null ? '0 18px 42px -18px var(--accent-glow)' : 'var(--shadow-card)',
        }}
      >
        {DEMO_WORD.map((item, idx) => (
          <motion.div
            key={`${paletteId}-${item.ch}`}
            initial={reduceMotion ? false : { rotateX: 90, opacity: 0.4 }}
            animate={{ rotateX: 0, opacity: 1 }}
            whileHover={reduceMotion ? undefined : { y: -6, scale: 1.08 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.45, delay: idx * 0.08, y: { duration: 0.18 } }
            }
            className="relative flex h-12 w-12 items-center justify-center rounded-lg font-mono text-xl font-bold text-white shadow-lg sm:h-[52px] sm:w-[52px]"
            style={{
              backgroundColor: palette[item.tile].hex,
              boxShadow:
                item.tile === 'C'
                  ? '0 8px 24px -8px var(--accent-glow)'
                  : item.tile === 'P'
                    ? '0 8px 24px -8px var(--accent-2-glow)'
                    : 'none',
            }}
          >
            {item.ch}
          </motion.div>
        ))}
      </motion.div>

      {/* Connected SVG trace paths bridging the word strip and opponent cards */}
      <svg
        viewBox="0 0 328 56"
        className="pointer-events-none -my-px h-14 w-[328px] overflow-visible"
        fill="none"
      >
        {/* Static base rails */}
        {OPPONENT_SNIPS.map((opp) => {
          const active = branchActive(opp.id);
          const strokeHex = opp.solved ? palette.C.hex : palette.P.hex;
          return (
            <g key={opp.id}>
              <path
                d={opp.pathD}
                stroke="var(--border-strong)"
                strokeWidth={active ? 2 : 1.5}
                strokeLinecap="round"
                style={{ opacity: active ? 0.3 : 0.65, transition: 'opacity 180ms ease' }}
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
                  filter: active ? `drop-shadow(0 0 6px ${strokeHex})` : 'none',
                  animationDuration: active ? '0.9s' : '2.2s',
                  transition: 'opacity 180ms ease, stroke-width 180ms ease',
                }}
              />
              {/* Bottom card anchor node */}
              <circle
                cx={opp.nodeX}
                cy={56}
                r={active ? 4.5 : 3.5}
                fill={active ? strokeHex : 'var(--bg-elevated)'}
                stroke={strokeHex}
                strokeWidth="1.75"
                style={{
                  transition: 'r 180ms ease, fill 180ms ease',
                  filter: active ? `drop-shadow(0 0 6px ${strokeHex})` : 'none',
                }}
              />
            </g>
          );
        })}

        {/* Shared top junction node on the TRACE strip */}
        <circle
          cx={164}
          cy={0}
          r={hovered !== null ? 5 : 4}
          fill={hovered !== null ? palette.C.hex : 'var(--bg-elevated)'}
          stroke={palette.C.hex}
          strokeWidth="2"
          style={{
            transition: 'r 180ms ease, fill 180ms ease',
            filter: hovered !== null ? `drop-shadow(0 0 8px ${palette.C.hex})` : 'none',
          }}
        />
      </svg>

      {/* Connected side-by-side mini opponent trace cards */}
      <div className="relative z-10 flex w-[328px] items-start justify-center gap-6">
        {OPPONENT_SNIPS.map((opp) => {
          const active = branchActive(opp.id);
          const isDirect = hovered === opp.id;
          const accentHex = opp.solved ? palette.C.hex : palette.P.hex;
          return (
            <motion.div
              key={opp.id}
              onMouseEnter={() => {
                setHovered(opp.id);
              }}
              whileHover={reduceMotion ? undefined : { y: -5, scale: 1.03 }}
              transition={spring}
              className="surface-card w-[152px] cursor-pointer rounded-xl p-2.5 transition-colors"
              style={{
                borderColor: active
                  ? accentHex
                  : opp.solved
                    ? 'var(--accent-border)'
                    : 'var(--border-subtle)',
                boxShadow: active
                  ? `0 16px 34px -16px color-mix(in srgb, ${accentHex} 55%, transparent)`
                  : 'var(--shadow-card)',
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
                        animate={
                          !reduceMotion && isDirect
                            ? {
                                scale: [1, 1.12, 1],
                              }
                            : { scale: 1 }
                        }
                        transition={{
                          duration: 0.32,
                          delay: isDirect ? rIdx * 0.06 + cIdx * 0.025 : 0,
                        }}
                        className="h-4 rounded-[3px]"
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
