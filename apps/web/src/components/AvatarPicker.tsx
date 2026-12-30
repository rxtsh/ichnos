import { useEffect, useRef, useState } from 'react';
import { DEFAULT_AVATARS, isSingleEmoji } from '@ichnos/protocol';

interface AvatarPickerProps {
  readonly value: string;
  readonly onChange: (emoji: string) => void;
}

export function AvatarPicker({ value, onChange }: AvatarPickerProps) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current !== null && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const applyCustom = (raw: string) => {
    setCustom(raw);
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      setError(null);
      return;
    }
    if (isSingleEmoji(trimmed)) {
      setError(null);
      onChange(trimmed);
    } else {
      setError('Enter a single emoji only');
    }
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setError(null);
        }}
        aria-label={`Selected avatar ${value}. Change avatar`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Choose avatar emoji"
        className="flex h-[42px] items-center gap-1.5 rounded-lg border px-2.5 text-lg transition hover:opacity-90 focus-visible:outline-2"
        style={{
          borderColor: open ? 'var(--accent-border)' : 'var(--border-strong)',
          backgroundColor: open ? 'var(--accent-soft)' : 'var(--bg-input)',
          boxShadow: open ? '0 0 0 2px var(--accent-soft)' : undefined,
        }}
      >
        <span>{value}</span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--text-muted)' }}
        >
          <path
            d="M3 4.5L6 7.5L9 4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose avatar emoji"
          className="absolute left-0 z-40 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border p-3 shadow-2xl backdrop-blur-xl"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span
              className="font-mono text-[10px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Pick an avatar
            </span>
            <span className="text-base" aria-hidden="true">
              {value}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {DEFAULT_AVATARS.map((emoji) => {
              const active = value === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onChange(emoji);
                    setCustom('');
                    setError(null);
                    setOpen(false);
                  }}
                  aria-label={`Choose avatar ${emoji}`}
                  aria-pressed={active}
                  className="flex h-9 items-center justify-center rounded-lg border text-lg transition hover:scale-105 focus-visible:outline-2"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                  }}
                >
                  {emoji}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex flex-col gap-1">
            <input
              type="text"
              value={custom}
              maxLength={16}
              onChange={(e) => {
                applyCustom(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && isSingleEmoji(custom)) {
                  e.preventDefault();
                  setOpen(false);
                }
              }}
              placeholder="Or paste any emoji..."
              aria-label="Custom emoji avatar"
              aria-invalid={error !== null}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
              style={{
                borderColor: error !== null ? '#ef4444' : 'var(--border-subtle)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-primary)',
              }}
            />
            {error !== null && (
              <p role="alert" className="text-[11px] font-medium text-red-400">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
