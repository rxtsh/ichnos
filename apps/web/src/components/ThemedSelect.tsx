import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconChevronDown } from './ui/Icons.js';

export interface SelectOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
}

interface ThemedSelectProps<T extends string | number> {
  readonly value: T;
  readonly options: readonly SelectOption<T>[];
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
  readonly ariaLabel: string;
}

export function ThemedSelect<T extends string | number>({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
}: ThemedSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((opt) => opt.value === value) ?? options[0];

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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
        className="ui-focus flex h-9 w-full items-center justify-between gap-2 rounded-md border px-3 text-left text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          borderColor: open ? 'var(--accent)' : 'var(--border-strong)',
          backgroundColor: 'var(--bg-panel)',
          color: 'var(--text-primary)',
        }}
      >
        <span className="truncate">{selected?.label ?? String(value)}</span>
        <IconChevronDown
          size={14}
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && !disabled && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          className="absolute right-0 left-0 z-40 mt-1 overflow-hidden rounded-md border p-1 shadow-lg"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={String(opt.value)} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-xs font-medium transition hover:bg-[var(--bg-inset)]"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : undefined,
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <span>{opt.label}</span>
                  {active && <IconCheck size={13} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
