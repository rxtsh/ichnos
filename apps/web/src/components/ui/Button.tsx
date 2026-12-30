import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
}

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  style,
  type = 'button',
  ...props
}: ButtonProps) {
  const variantStyle =
    variant === 'primary'
      ? undefined
      : variant === 'danger'
        ? {
            backgroundColor: 'var(--danger-soft)',
            borderColor: 'var(--danger-border)',
            color: 'var(--danger)',
          }
        : variant === 'ghost'
          ? {
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              color: 'var(--text-secondary)',
            }
          : {
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            };

  return (
    <button
      type={type}
      style={{ ...variantStyle, ...style }}
      className={`ui-focus inline-flex items-center justify-center rounded-md border font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
        variant === 'primary'
          ? 'accent-btn'
          : variant === 'ghost'
            ? 'hover:bg-[var(--bg-inset)] hover:text-[var(--text-primary)]'
            : 'hover:opacity-90'
      } ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}
