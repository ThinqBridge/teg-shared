import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'

import { LoaderCircle } from 'lucide-react'
import { twMerge } from 'tailwind-merge'

export type ButtonProps = {
  icon?: LucideIcon
  loading?: boolean
  trailingIcon?: LucideIcon
  variant?: 'ghost' | 'primary' | 'secondary'
} & ComponentProps<'button'>

export function Button({
  children,
  className,
  disabled,
  icon: Icon,
  loading = false,
  trailingIcon: TrailingIcon,
  type = 'button',
  variant = 'primary',
  ...props
}: ButtonProps) {
  const variants = {
    ghost: 'bg-transparent text-link hover:text-link-hover hover:bg-background-subtle',
    primary: 'bg-button-primary text-button-text hover:bg-button-primary-hover',
    secondary: 'bg-background-subtle text-text-primary hover:bg-border-subtle'
  }

  return (
    <button
      {...props}
      aria-busy={loading || undefined}
      className={twMerge(
        'inline-flex min-h-11 items-center justify-center gap-2.5 rounded-pill px-6 py-3 text-body font-normal transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-link disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        className
      )}
      disabled={disabled || loading}
      type={type}
    >
      {loading ? (
        <LoaderCircle aria-hidden className="size-4.5 shrink-0 animate-spin motion-reduce:animate-none" />
      ) : Icon ? (
        <Icon aria-hidden className="size-4.5 shrink-0" />
      ) : null}
      {children && <span className="min-w-0 wrap-break-word">{children}</span>}
      {TrailingIcon && <TrailingIcon aria-hidden className="size-4.5 shrink-0" />}
    </button>
  )
}
