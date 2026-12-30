import { useEffect } from 'react';
import { PALETTE_LIST } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';

interface SettingsModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const theme = useGameStore((s) => s.theme);
  const setTheme = useGameStore((s) => s.setTheme);
  const paletteId = useGameStore((s) => s.paletteId);
  const setPalette = useGameStore((s) => s.setPalette);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Appearance settings"
    >
      <div
        className="surface-card w-full max-w-sm rounded-2xl p-5"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2
              className="font-mono-wordmark text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Settings
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Appearance & color palette
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition hover:opacity-80 focus-visible:outline-2"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
              backgroundColor: 'var(--bg-input)',
            }}
          >
            ✕
          </button>
        </div>

        {/* Theme mode */}
        <section className="mb-5">
          <p
            className="mb-2 text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Theme
          </p>
          <div
            className="grid grid-cols-2 gap-1.5 rounded-xl border p-1"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
          >
            {(['dark', 'light'] as const).map((mode) => {
              const active = theme === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTheme(mode);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition focus-visible:outline-2 ${
                    active ? 'accent-btn' : ''
                  }`}
                  style={active ? undefined : { color: 'var(--text-secondary)' }}
                >
                  <span aria-hidden="true">{mode === 'dark' ? '☾' : '☀'}</span>
                  <span>{mode === 'dark' ? 'Dark' : 'Light'}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Color Palettes */}
        <section>
          <p
            className="mb-2 text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Color Palette
          </p>
          <div className="flex flex-col gap-2">
            {PALETTE_LIST.map((pal) => {
              const selected = paletteId === pal.id;
              return (
                <button
                  key={pal.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setPalette(pal.id);
                  }}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline-2"
                  style={{
                    borderColor: selected ? pal.C.hex : 'var(--border-subtle)',
                    backgroundColor: selected
                      ? `color-mix(in srgb, ${pal.C.hex} 12%, var(--bg-input))`
                      : 'var(--bg-input)',
                  }}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="font-mono text-xs font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {pal.name}
                      </span>
                      {selected && (
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
                          style={{ backgroundColor: pal.C.hex }}
                        >
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {pal.description}
                    </p>
                  </div>

                  {/* Mini swatch preview */}
                  <div className="flex gap-1" aria-hidden="true">
                    {(['C', 'P', 'A'] as const).map((tile) => (
                      <span
                        key={tile}
                        className="h-5 w-5 rounded-[4px]"
                        style={{ backgroundColor: pal[tile].hex }}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
