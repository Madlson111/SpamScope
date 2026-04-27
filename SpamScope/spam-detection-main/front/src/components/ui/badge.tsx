import { type HTMLAttributes } from 'react';

const variants: Record<string, string> = {
  default: 'bg-accent/10 text-accent border-accent/20',
  youtube: 'bg-red-500/10 text-red-500 dark:text-red-400 border-red-500/20',
  instagram: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20',
  tiktok: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 border-cyan-500/20',
  x: 'bg-bg-tertiary text-txt-secondary border-border-primary',
  unknown: 'bg-bg-tertiary text-txt-tertiary border-border-primary',
};

export function Badge({
  variant = 'default',
  className = '',
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: keyof typeof variants }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${variants[variant] ?? variants.default} ${className}`}
      {...props}
    />
  );
}
