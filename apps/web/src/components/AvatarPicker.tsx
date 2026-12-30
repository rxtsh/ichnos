import { useState } from 'react';
import { DEFAULT_AVATARS } from '@ichnos/protocol';

interface AvatarPickerProps {
  readonly value: string;
  readonly onChange: (emoji: string) => void;
}

export function AvatarPicker({ value, onChange }: AvatarPickerProps) {
  const [custom, setCustom] = useState('');

  const applyCustom = (raw: string) => {
    setCustom(raw);
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      // Take the first grapheme cluster if Intl.Segmenter is available.
      const segmenter =
        typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
          ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
          : undefined;
      const first =
        segmenter !== undefined
          ? Array.from(segmenter.segment(trimmed))[0]?.segment
          : trimmed.slice(0, 4);
      if (first !== undefined && first.length > 0) {
        onChange(first);
      }
    }
  };

  return (
    <div className="flex flex-col gap-2 text-left text-xs">
      <div className="flex items-center justify-between">
        <span
          className="font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Avatar Emoji
        </span>
        <span
          className="flex h-8 w-8 items-center justify-center rounded-lg border text-xl"
          style={{
            borderColor: 'var(--accent-border)',
            backgroundColor: 'var(--accent-soft)',
          }}
          aria-label={`Selected avatar ${value}`}
        >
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

      <input
        type="text"
        value={custom}
        maxLength={16}
        onChange={(e) => {
          applyCustom(e.target.value);
        }}
        placeholder="Or paste any emoji..."
        aria-label="Custom emoji avatar"
        className="rounded-lg border px-3 py-1.5 text-xs focus:outline-none"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-input)',
          color: 'var(--text-primary)',
        }}
      />
    </div>
  );
}
