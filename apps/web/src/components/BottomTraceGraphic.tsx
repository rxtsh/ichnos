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

type TileCode = 'C' | 'P' | 'A';

function TraceStrip({
  patterns,
  colors,
  direction,
  tileClassName,
}: {
  readonly patterns: readonly (readonly TileCode[])[];
  readonly colors: Readonly<Record<TileCode, string>>;
  readonly direction: 'left' | 'right';
  readonly tileClassName: string;
}) {
  const animClass = direction === 'left' ? 'animate-trace-left' : 'animate-trace-right';

  const renderSet = (keyPrefix: string) =>
    patterns.map((pattern, idx) => (
      <div
        key={`${keyPrefix}-${idx}`}
        className="flex shrink-0 items-center gap-4 pr-4 sm:gap-7 sm:pr-7"
      >
        <div className="flex items-center gap-1">
          {pattern.map((tile, tIdx) => (
            <span
              key={tIdx}
              className={tileClassName}
              style={{
                backgroundColor: colors[tile],
                opacity: tile === 'A' ? 0.35 : 0.85,
              }}
            />
          ))}
        </div>
        <span
          className="h-px w-8 shrink-0 sm:w-12"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />
      </div>
    ));

  return (
    <div className="flex w-full overflow-hidden">
      <div className={`flex w-max shrink-0 items-center ${animClass}`}>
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
      className="pointer-events-none mt-auto w-full overflow-hidden border-t py-4 select-none sm:py-5"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 55%, transparent)',
        maskImage:
          'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%)',
      }}
    >
      <div className="flex flex-col gap-2.5 sm:gap-3">
        <TraceStrip
          patterns={ROW_A}
          colors={colors}
          direction="left"
          tileClassName="block h-2.5 w-5 rounded-[2px] sm:h-3 sm:w-6"
        />
        <TraceStrip
          patterns={ROW_B}
          colors={colors}
          direction="right"
          tileClassName="block h-1.5 w-4 rounded-[2px] sm:h-2 sm:w-5"
        />
      </div>
    </div>
  );
}
