import type { ReactNode } from 'react'

export function FormLabel({
  children,
  htmlFor,
  required = false
}: {
  children: ReactNode
  htmlFor?: string
  required?: boolean
}) {
  const content = (
    <>
      {children}
      {required && <span className="text-danger"> *</span>}
    </>
  )

  if (!htmlFor) return <span className="text-small font-medium text-text-primary">{content}</span>

  return (
    <label className="text-small font-medium text-text-primary" htmlFor={htmlFor}>
      {content}
    </label>
  )
}
