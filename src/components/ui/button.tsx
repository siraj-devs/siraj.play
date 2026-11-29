import type { ComponentProps } from 'react';
import { cn } from './cn';
import { Spinner } from './spinner';

const variants = {
  primary: 'text-white',
  secondary: 'bg-brand-100 text-brand-800 hover:bg-brand-200',
  outline: 'border border-border bg-card hover:bg-muted',
  ghost: 'hover:bg-muted',
  destructive:
    'bg-destructive text-destructive-foreground hover:bg-destructive/90',
  success: 'bg-success text-success-foreground hover:bg-success/90',
  dark: 'bg-foreground text-background hover:bg-foreground/90',
  discord: 'bg-[#5865F2] text-white hover:bg-[#4752c4]',
} as const;

const sizes = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-base',
  lg: 'h-14 px-7 text-lg',
  xl: 'h-16 px-10 text-2xl',
  icon: 'size-11',
} as const;

/** brand-700 for small text (AA); brand-600 (#119773) for large/bold CTAs. */
const primaryFill: Record<keyof typeof sizes, string> = {
  sm: 'bg-brand-700 hover:bg-brand-800',
  md: 'bg-brand-700 hover:bg-brand-800',
  lg: 'bg-brand-600 hover:bg-brand-700',
  xl: 'bg-brand-600 hover:bg-brand-700',
  icon: 'bg-brand-700 hover:bg-brand-800',
};

export type ButtonProps = ComponentProps<'button'> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className,
}: Pick<ButtonProps, 'variant' | 'size' | 'className'> = {}) {
  return cn(
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition-colors select-none',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    'disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    variant === 'primary' && primaryFill[size],
    sizes[size],
    className,
  );
}

export function Button({
  variant,
  size,
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {loading && <Spinner className="size-5" />}
      {children}
    </button>
  );
}
