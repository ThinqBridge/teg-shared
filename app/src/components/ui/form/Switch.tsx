import { useId } from 'react'

import { FieldHelp } from './FieldHelp'
import { FormLabel } from './FormLabel'

export function Switch({
  checked,
  checkedLabel = 'On',
  description,
  disabled = false,
  error,
  label,
  onCheckedChange,
  uncheckedLabel = 'Off'
}: {
  checked: boolean
  checkedLabel?: string
  description?: string
  disabled?: boolean
  error?: string
  label: string
  onCheckedChange: (checked: boolean) => void
  uncheckedLabel?: string
}) {
  const id = useId()
  const messageId = `${id}-message`
  return (
    <div className="grid min-w-0 gap-2">
      <FormLabel htmlFor={id}>{label}</FormLabel>
      <FieldHelp description={description} error={error} id={messageId} />
      <div
        aria-describedby={error || description ? messageId : undefined}
        aria-invalid={Boolean(error)}
        className={`grid grid-cols-2 rounded-control border bg-background-subtle p-1 transition-[border-color,box-shadow] focus-within:ring-3 ${error ? 'border-danger focus-within:ring-danger/15' : 'border-border focus-within:border-link focus-within:ring-link/15'}`}
        role="group"
      >
        <button
          aria-pressed={checked}
          className={`min-h-11 rounded-lg px-4 text-small font-medium transition-colors focus-visible:outline-2 focus-visible:outline-link disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'bg-background-elevated text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
          disabled={disabled}
          id={id}
          onClick={() => onCheckedChange(true)}
          type="button"
        >
          {checkedLabel}
        </button>
        <button
          aria-pressed={!checked}
          className={`min-h-11 rounded-lg px-4 text-small font-medium transition-colors focus-visible:outline-2 focus-visible:outline-link disabled:cursor-not-allowed disabled:opacity-50 ${!checked ? 'bg-background-elevated text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
          disabled={disabled}
          onClick={() => onCheckedChange(false)}
          type="button"
        >
          {uncheckedLabel}
        </button>
      </div>
    </div>
  )
}
