import { getPalette } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

const ROW_A = [
  ['A', 'P', 'A', 'A', 'C'],
  ['C', 'A', 'P', 'A', 'A'],
  ['A', 'A', 'C', 'P', 'C'],
  ['P', 'C', 'A', 'C', 'A'],
  ['C', 'C', 'C', 'C', 'C'],
  ['A', 'P', 'A', 'P', 'A'],
  ['P', 'A', 'C', 'A', 'C'],
  ['A', 'C', 'P', 'A', 'A'],
] as const;

const ROW_B = [
  ['C', 'A', 'A', 'P', 'A'],
  ['A', 'P', 'C', 'A', 'A'],
  ['P', 'A', 'A', 'C', 'C'],
  ['A', 'A', 'P', 'A', 'P'],
  ['A', 'C', 'A', 'C', 'A'],
  ['C', 'P', 'A', 'A', 'C'],
  ['A', 'P', 'P', 'C', 'A'],
  ['C', 'C', 'A', 'C', 'C'],
] as const;

const ROW_C = [
  ['A', 'A', 'C', 'A', 'P'],
  ['P', 'A', 'C', 'C', 'A'],
  ['A', 'C', 'A', 'A', 'C'],
  ['C', 'P', 'P', 'A', 'A'],
  ['A', 'A', 'A', 'C', 'A'],
  ['P', 'C', 'A', 'P', 'C'],
  ['A', 'A', 'P', 'C', 'A'],
  ['C', 'A', 'P', 'A', 'C'],
] as const;

const ROW_D = [
  ['P', 'A', 'A', 'C', 'A'],
  ['A', 'C', 'A', 'P', 'A'],
  ['C', 'A', 'A', 'A', 'C'],
  ['A', 'P', 'C', 'A', 'P'],
  ['A', 'A', 'C', 'P', 'A'],
  ['C', 'P', 'A', 'A', 'A'],
  ['A', 'A', 'P', 'A', 'C'],
  ['P', 'A', 'C', 'A', 'A'],
] as const;

type TileCode = 'C' | 'P' | 'A';

function TraceStrip({
  patterns,
  colors,
  direction,
  durationS,
  tileClassName,
  activeOpacity,
  absentOpacity,
  connectorClassName,
  className = '',
}: {
  readonly patterns: readonly (readonly TileCode[])[];
  readonly colors: Readonly<Record<TileCode, string>>;
  readonly direction: 'left' | 'right';
  readonly durationS: number;
  readonly tileClassName: string;
  readonly activeOpacity: number;
  readonly absentOpacity: number;
  readonly connectorClassName: string;
  readonly className?: string;
}) {
  const animClass = direction === 'left' ? 'animate-trace-left' : 'animate-trace-right';

  const renderSet = (keyPrefix: string) =>
    patterns.map((pattern, idx) => (
      <div
        key={`${keyPrefix}-${idx}`}
        className="flex shrink-0 items-center gap-4 pr-4 sm:gap-7 sm:pr-7"
      >
        <div className="flex items-center gap-1 sm:gap-1.5">
          {pattern.map((tile, tIdx) => (
            <span
              key={tIdx}
              className={tileClassName}
              style={{
                backgroundColor: colors[tile],
                opacity: tile === 'A' ? absentOpacity : activeOpacity,
              }}
            />
          ))}
        </div>
        <span className={connectorClassName} style={{ backgroundColor: 'var(--border-strong)' }} />
      </div>
    ));

  return (
    <div className={`flex w-full overflow-hidden ${className}`}>
      <div
        className={`flex w-max shrink-0 items-center ${animClass}`}
        style={{ animationDuration: `${durationS}s` }}
      >
        <div className="flex items-center">{renderSet('a')}</div>
        <div className="flex items-center" aria-hidden="true">
          {renderSet('b')}
        </div>
      </div>
    </div>
  );
}

export function BottomTraceGraphic() {
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const colors: Record<TileCode, string> = {
    C: palette.C.hex,
    P: palette.P.hex,
    A: palette.A.hex,
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative mt-auto w-full overflow-hidden border-t py-4 select-none sm:py-7 lg:py-10"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 55%, transparent)',
        maskImage: 'linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%)',
      }}
    >
      {/* Subtle 2D architectural tick baseline visible on desktop */}
      <div
        className="absolute inset-0 hidden sm:block"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to right, var(--border-subtle) 0 1px, transparent 1px 64px)',
          opacity: 0.55,
          maskImage: 'linear-gradient(to bottom, transparent 0%, #000 55%, #000 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 55%, #000 100%)',
        }}
      />

      <div className="relative flex flex-col gap-2.5 sm:gap-3.5 lg:gap-4">
        {/* Desktop top hairline micro-lane */}
        <TraceStrip
          patterns={ROW_C}
          colors={colors}
          direction="right"
          durationS={56}
          tileClassName="block h-1.5 w-3 rounded-[2px] lg:h-2 lg:w-5"
          activeOpacity={0.42}
          absentOpacity={0.18}
          connectorClassName="h-px w-10 shrink-0 lg:w-20"
          className="hidden sm:flex"
        />

        {/* Primary lane (mobile + desktop) */}
        <TraceStrip
          patterns={ROW_A}
          colors={colors}
          direction="left"
          durationS={30}
          tileClassName="block h-2.5 w-5 rounded-[2px] sm:h-3.5 sm:w-8 lg:h-4 lg:w-10 lg:rounded-[3px]"
          activeOpacity={0.85}
          absentOpacity={0.34}
          connectorClassName="h-px w-8 shrink-0 sm:w-12 lg:w-16"
        />

        {/* Secondary lane (mobile + desktop) */}
        <TraceStrip
          patterns={ROW_B}
          colors={colors}
          direction="right"
          durationS={38}
          tileClassName="block h-1.5 w-4 rounded-[2px] sm:h-2.5 sm:w-6 lg:h-3 lg:w-8 lg:rounded-[3px]"
          activeOpacity={0.68}
          absentOpacity={0.26}
          connectorClassName="h-px w-8 shrink-0 sm:w-14 lg:w-20"
        />

        {/* Desktop bottom slow anchor lane */}
        <TraceStrip
          patterns={ROW_D}
          colors={colors}
          direction="left"
          durationS={48}
          tileClassName="block h-1.5 w-4 rounded-[2px] lg:h-2 lg:w-6"
          activeOpacity={0.38}
          absentOpacity={0.16}
          connectorClassName="h-px w-12 shrink-0 lg:w-24"
          className="hidden lg:flex"
        />
      </div>
    </div>
  );
}
