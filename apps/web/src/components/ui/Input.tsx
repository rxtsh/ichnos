import type { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly invalid?: boolean;
}

export function Input({ invalid = false, className = '', style, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: invalid ? 'var(--danger)' : 'var(--border-strong)',
        color: 'var(--text-primary)',
        ...style,
      }}
      className={`ui-focus rounded-md border px-3 text-sm transition placeholder:text-[var(--text-muted)] focus:outline-none ${className}`}
      {...props}
    />
  );
}
