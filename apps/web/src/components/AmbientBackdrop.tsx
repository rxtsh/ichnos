import type { CSSProperties } from 'react';
import { getPalette } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

interface FloatingCluster {
  readonly className: string;
  readonly style: CSSProperties;
  readonly rows: readonly (readonly ('C' | 'P' | 'A' | null)[])[];
  readonly delay: string;
}

const CLUSTERS: readonly FloatingCluster[] = [
  {
    className: 'top-[14%] left-[4%] hidden sm:block animate-float-slow',
    style: { '--r': '-7deg' } as CSSProperties,
    delay: '0s',
    rows: [
      ['A', 'P', 'A', 'A', 'C'],
      ['P', 'A', 'C', 'A', 'C'],
      ['C', 'C', 'C', 'C', 'C'],
    ],
  },
  {
    className: 'top-[22%] right-[5%] hidden sm:block animate-float-drift',
    style: { '--r': '8deg' } as CSSProperties,
    delay: '-3s',
    rows: [
      ['A', 'A', 'P', 'A', 'A'],
      ['A', 'C', 'P', 'A', 'P'],
      ['C', 'C', 'C', 'P', 'A'],
    ],
  },
  {
    className: 'bottom-[14%] left-[7%] hidden md:block animate-float-drift',
    style: { '--r': '6deg' } as CSSProperties,
    delay: '-5s',
    rows: [
      ['P', 'A', 'A', 'C', 'A'],
      ['C', 'A', 'P', 'C', 'A'],
    ],
  },
  {
    className: 'bottom-[16%] right-[6%] hidden md:block animate-float-slow',
    style: { '--r': '-9deg' } as CSSProperties,
    delay: '-2s',
    rows: [
      ['A', 'P', 'A', 'P', 'A'],
      ['A', 'C', 'C', 'A', 'C'],
      ['C', 'C', 'C', 'C', 'C'],
    ],
  },
];

const FLOATING_GLYPHS = [
  {
    symbol: '●',
    className: 'top-[48%] left-[12%] text-xl animate-float-slow hidden lg:block',
    color: 'var(--accent)',
    delay: '-1s',
  },
  {
    symbol: '▲',
    className: 'top-[38%] right-[14%] text-lg animate-float-drift hidden lg:block',
    color: 'var(--accent-2)',
    delay: '-4s',
  },
  {
    symbol: '■',
    className: 'bottom-[28%] left-[22%] text-sm animate-float-slow hidden lg:block',
    color: 'var(--text-muted)',
    delay: '-6s',
  },
  {
    symbol: '●',
    className: 'bottom-[34%] right-[20%] text-base animate-float-drift hidden lg:block',
    color: 'var(--accent)',
    delay: '-2.5s',
  },
] as const;

export function AmbientBackdrop() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle architectural grid with radial fade */}
      <div className="bg-grid-pattern absolute inset-0" />

      {/* Dual ambient palette-driven radial glows */}
      <div
        className="animate-orb-pulse absolute -top-36 -left-24 h-[460px] w-[460px] rounded-full blur-[110px]"
        style={{ background: 'var(--accent-glow)' }}
      />
      <div
        className="animate-orb-pulse absolute -right-28 bottom-[-120px] h-[440px] w-[440px] rounded-full blur-[120px]"
        style={{ background: 'var(--accent-2-glow)', animationDelay: '-6s' }}
      />

      {/* Concentric subtle radar rings */}
      <svg
        className="absolute top-1/2 left-1/2 h-[760px] w-[760px] -translate-x-1/2 -translate-y-1/2 opacity-[0.07]"
        viewBox="0 0 800 800"
        fill="none"
      >
        <circle cx="400" cy="400" r="190" stroke="currentColor" strokeDasharray="4 8" />
        <circle cx="400" cy="400" r="290" stroke="currentColor" strokeDasharray="2 10" />
        <circle cx="400" cy="400" r="385" stroke="currentColor" strokeWidth="0.75" />
        <line x1="400" y1="15" x2="400" y2="75" stroke="currentColor" strokeWidth="1" />
        <line x1="400" y1="725" x2="400" y2="785" stroke="currentColor" strokeWidth="1" />
        <line x1="15" y1="400" x2="75" y2="400" stroke="currentColor" strokeWidth="1" />
        <line x1="725" y1="400" x2="785" y2="400" stroke="currentColor" strokeWidth="1" />
      </svg>

      {/* Floating translucent trace-grid cards */}
      {CLUSTERS.map((cluster, idx) => (
        <div
          key={idx}
          className={`absolute rounded-xl p-2.5 opacity-[0.26] backdrop-blur-sm ${cluster.className}`}
          style={{
            ...cluster.style,
            animationDelay: cluster.delay,
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div className="mb-1.5 flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: palette.C.hex }} />
            <span
              className="h-1 w-8 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="flex flex-col gap-1">
            {cluster.rows.map((row, rIdx) => (
              <div key={rIdx} className="flex gap-1">
                {row.map((cell, cIdx) => (
                  <span
                    key={cIdx}
                    className="h-3.5 w-3.5 rounded-[3px]"
                    style={{
                      backgroundColor: cell === null ? 'var(--bg-tile-empty)' : palette[cell].hex,
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Floating geometric glyph chips */}
      {FLOATING_GLYPHS.map((g, i) => (
        <span
          key={i}
          className={`absolute font-mono opacity-25 ${g.className}`}
          style={{ color: g.color, animationDelay: g.delay }}
        >
          {g.symbol}
        </span>
      ))}
    </div>
  );
}
