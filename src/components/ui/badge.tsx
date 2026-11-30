import type { ComponentProps } from 'react';
import { cn } from './cn';

const variants = {
  /** Small white text: brand-800+ for AA on this palette. */
  default: 'bg-brand-800 text-white',
  secondary: 'bg-brand-100 text-brand-1000',
  outline: 'border border-border text-foreground',
  success: 'bg-success text-success-foreground',
  destructive: 'bg-destructive text-destructive-foreground',
} as const;

export function Badge({
  variant = 'default',
  className,
  ...props
}: ComponentProps<'span'> & { variant?: keyof typeof variants }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
