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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Appearance settings"
    >
      <div
        className="surface-panel w-full max-w-sm p-5"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2
            className="font-mono text-[11px] font-bold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="btn-quiet h-8 px-2 text-xs"
          >
            Close
          </button>
        </div>

        <section className="mb-5">
          <p
            className="mb-2 font-mono text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Theme
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {(['dark', 'light'] as const).map((mode) => {
              const active = theme === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  data-active={active}
                  onClick={() => {
                    setTheme(mode);
                  }}
                  className="btn-secondary flex h-8 items-center justify-center gap-1.5 text-xs focus-visible:outline-2"
                >
                  <span aria-hidden="true">{mode === 'dark' ? '☾' : '☀'}</span>
                  <span>{mode === 'dark' ? 'Dark' : 'Light'}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <p
            className="mb-2 font-mono text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Palette
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PALETTE_LIST.map((pal) => {
              const selected = paletteId === pal.id;
              return (
                <button
                  key={pal.id}
                  type="button"
                  aria-pressed={selected}
                  data-active={selected}
                  onClick={() => {
                    setPalette(pal.id);
                  }}
                  className="btn-secondary flex h-11 items-center justify-between gap-2 px-3 text-left focus-visible:outline-2"
                >
                  <span className="min-w-0">
                    <span
                      className="block truncate font-mono text-xs font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {pal.name}
                      {selected ? ' · on' : ''}
                    </span>
                    <span
                      className="block truncate text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {pal.description}
                    </span>
                  </span>
                  <span className="flex shrink-0 gap-1" aria-hidden="true">
                    {(['C', 'P', 'A'] as const).map((tile) => (
                      <span
                        key={tile}
                        className="h-4 w-4 rounded-[2px] border"
                        style={{
                          backgroundColor: pal[tile].hex,
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
