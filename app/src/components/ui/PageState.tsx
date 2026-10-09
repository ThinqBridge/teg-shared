import type { ReactNode } from 'react'

import { LoaderCircle } from 'lucide-react'

export function PageState({
  children,
  loading = false,
  title
}: {
  children?: ReactNode
  loading?: boolean
  title: string
}) {
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-background px-6 py-12 text-center"
      role={loading ? 'status' : undefined}
    >
      {loading ? (
        <>
          <LoaderCircle aria-hidden className="size-6 animate-spin text-text-secondary motion-reduce:animate-none" />
          <p className="text-body text-text-secondary">{title}</p>
        </>
      ) : (
        <h1 className="text-heading-md font-semibold">{title}</h1>
      )}
      {children}
    </main>
  )
}