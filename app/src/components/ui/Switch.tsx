import { useId } from 'react'

export function Switch({
  checked,
  description,
  disabled = false,
  label,
  onCheckedChange
}: {
  checked: boolean
  description?: string
  disabled?: boolean
  label: string
  onCheckedChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex min-h-13 min-w-0 items-center justify-between gap-4 rounded-control border border-border bg-background-elevated px-4 py-3 transition-[border-color,box-shadow] focus-within:border-link focus-within:ring-3 focus-within:ring-link/15">
      <div className="grid min-w-0 gap-1">
        <label className="text-small font-medium" htmlFor={id}>
          {label}
        </label>
        {description && (
          <p className="text-small text-text-secondary" id={`${id}-description`}>
            {description}
          </p>
        )}
      </div>
      <button
        aria-checked={checked}
        aria-describedby={description ? `${id}-description` : undefined}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-link disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'bg-button-primary' : 'bg-border'}`}
        disabled={disabled}
        id={id}
        onClick={() => onCheckedChange(!checked)}
        role="switch"
        type="button"
      >
        <span
          className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </button>
    </div>
  )
}
