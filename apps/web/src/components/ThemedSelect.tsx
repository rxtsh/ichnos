import { useEffect, useRef, useState } from 'react';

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
        data-active={open}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
        className="btn-secondary flex h-8 w-full items-center justify-between gap-2 px-2.5 text-left text-xs focus-visible:outline-2"
      >
        <span className="truncate">{selected?.label ?? String(value)}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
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

      {open && !disabled && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          className="surface-panel absolute right-0 left-0 z-40 mt-1.5 overflow-hidden p-1"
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
                  className="btn-quiet flex h-8 w-full items-center justify-between px-2.5 text-left text-xs"
                  style={{
                    backgroundColor: active ? 'var(--bg-input)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <span>{opt.label}</span>
                  {active && (
                    <span aria-hidden="true" className="text-[11px] font-bold">
                      ✓
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
