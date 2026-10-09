import type { ReactNode } from 'react'

import { twMerge } from 'tailwind-merge'

export function PageHeading({
  children,
  className,
  eyebrow,
  id,
  title
}: {
  children?: ReactNode
  className?: string
  eyebrow?: string
  id?: string
  title: string
}) {
  return (
    <header className={twMerge('space-y-3', className)}>
      {eyebrow && <p className="text-small font-medium text-text-secondary">{eyebrow}</p>}
      <h1 className="text-heading-lg font-semibold text-text-primary wrap-break-word" id={id}>
        {title}
      </h1>
      {children && <div className="text-body text-text-secondary wrap-break-word">{children}</div>}
    </header>
  )
}
