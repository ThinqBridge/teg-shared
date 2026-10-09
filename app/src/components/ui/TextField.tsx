import type { ComponentProps } from 'react'

import { useId } from 'react'
import { twMerge } from 'tailwind-merge'

type TextFieldProps = { description?: string; error?: string; label: string } & ComponentProps<'input'>

export function TextField({ className, description, error, id, label, ...props }: TextFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const messageId = `${inputId}-message`
  return (
    <div className="grid min-w-0 gap-2">
      <label className="text-small font-medium text-text-primary" htmlFor={inputId}>
        {label}
      </label>
      <input
        {...props}
        aria-describedby={
          [props['aria-describedby'], error || description ? messageId : undefined].filter(Boolean).join(' ') ||
          undefined
        }
        aria-invalid={error ? true : props['aria-invalid']}
        className={twMerge(
          'h-13 w-full min-w-0 rounded-control border border-border bg-background-elevated px-4 text-body text-text-primary outline-none transition-[border-color,box-shadow] placeholder:text-text-tertiary focus:border-link focus:ring-3 focus:ring-link/15 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger aria-invalid:focus:ring-danger/15',
          className
        )}
        id={inputId}
      />
      {(error || description) && (
        <p className={error ? 'text-small text-danger' : 'text-small text-text-secondary'} id={messageId}>
          {error || description}
        </p>
      )}
    </div>
  )
}