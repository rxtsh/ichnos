import { useEffect } from 'react';
import { PALETTE_LIST } from '../lib/colors.js';
import { useGameStore } from '../store/game-store.js';
import { IconCheck, IconMoon, IconSun, IconX } from './ui/Icons.js';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Appearance settings"
    >
      <div
        className="ui-card w-full max-w-sm rounded-2xl"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
            Appearance
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="ui-focus flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-[var(--bg-inset)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <IconX size={16} />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Theme */}
          <section>
            <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Theme
            </p>
            <div
              className="grid grid-cols-2 gap-1 rounded-md border p-1"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-inset)' }}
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
                    className="ui-focus flex h-9 items-center justify-center gap-2 rounded-[4px] text-xs font-semibold transition"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--bg-panel)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-strong)',
                          }
                        : { color: 'var(--text-muted)', border: '1px solid transparent' }
                    }
                  >
                    {mode === 'dark' ? <IconMoon size={14} /> : <IconSun size={14} />}
                    <span>{mode === 'dark' ? 'Dark' : 'Light'}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Palette */}
          <section>
            <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Tile Palette
            </p>
            <div
              className="divide-y overflow-hidden rounded-md border"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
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
                    className="ui-focus flex w-full items-center justify-between px-3.5 py-3 text-left transition"
                    style={{
                      backgroundColor: selected ? 'var(--bg-inset)' : 'var(--bg-panel)',
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex gap-1" aria-hidden="true">
                        <span
                          className="h-5 w-5 rounded-[3px]"
                          style={{ backgroundColor: pal.C.hex }}
                        />
                        <span
                          className="h-5 w-5 rounded-[3px]"
                          style={{ backgroundColor: pal.P.hex }}
                        />
                        <span
                          className="h-5 w-5 rounded-[3px]"
                          style={{ backgroundColor: pal.A.hex }}
                        />
                      </div>
                      <div>
                        <p
                          className="text-xs font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {pal.name}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {pal.description}
                        </p>
                      </div>
                    </div>

                    {selected && (
                      <span style={{ color: pal.C.hex }}>
                        <IconCheck size={16} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
