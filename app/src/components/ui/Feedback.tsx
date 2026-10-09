import type { ReactNode } from 'react'

import { twMerge } from 'tailwind-merge'

export function Feedback({
  children,
  className,
  variant = 'error'
}: {
  children: ReactNode
  className?: string
  variant?: 'error' | 'info' | 'success'
}) {
  const variants = { error: 'text-danger', info: 'text-text-secondary', success: 'text-success' }
  return (
    <p
      className={twMerge('text-small wrap-break-word', variants[variant], className)}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      {children}
    </p>
  )
}
