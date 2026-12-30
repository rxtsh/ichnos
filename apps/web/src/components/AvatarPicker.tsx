import { useEffect, useRef, useState } from 'react';
import { DEFAULT_AVATARS, isSingleEmoji } from '@ichnos/protocol';
import { IconChevronDown } from './ui/Icons.js';
import { Input } from './ui/Input.js';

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
        className="ui-focus flex h-10 items-center gap-1.5 rounded-md border px-2.5 text-lg transition hover:bg-[var(--bg-inset)]"
        style={{
          borderColor: open ? 'var(--accent)' : 'var(--border-strong)',
          backgroundColor: 'var(--bg-panel)',
          color: 'var(--text-muted)',
        }}
      >
        <span className="leading-none">{value}</span>
        <IconChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose avatar emoji"
          className="absolute left-0 z-40 mt-1.5 w-64 rounded-lg border p-3 shadow-lg"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <p className="mb-2 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Choose avatar
          </p>

          <div className="grid grid-cols-6 gap-1">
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
                  className="ui-focus flex h-9 items-center justify-center rounded-[4px] border text-lg transition hover:bg-[var(--bg-inset)]"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'transparent',
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  }}
                >
                  {emoji}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex flex-col gap-1">
            <Input
              type="text"
              value={custom}
              maxLength={16}
              invalid={error !== null}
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
              className="h-8 w-full px-2.5 text-xs"
            />
            {error !== null && (
              <p
                role="alert"
                className="text-[11px] font-medium"
                style={{ color: 'var(--danger)' }}
              >
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
