export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Clean static dot-matrix surface, softly faded at the edges */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(var(--border-strong) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          opacity: 0.32,
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 35%, #000 30%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 80% 70% at 50% 35%, #000 30%, transparent 100%)',
        }}
      />

      {/* Quiet overhead hairline light gradient (no glowing orbs) */}
      <div
        className="absolute inset-x-0 top-0 h-72"
        style={{
          background:
            'linear-gradient(to bottom, color-mix(in srgb, var(--text-primary) 3.5%, transparent), transparent)',
        }}
      />

      {/* Subtle matte grain so flat surfaces feel tactile rather than glossy */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.025]" aria-hidden="true">
        <filter id="ichnos-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves="2"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#ichnos-grain)" />
      </svg>
    </div>
  );
}
