import { ChevronDown, Info } from 'lucide-react'

export function MetadataFields({ title, values }: { title?: string; values: object }) {
  const fields = (
    <dl className="grid gap-2 pt-3">
      {Object.entries(values).map(([field, value]) => (
        <div className="grid grid-cols-[minmax(96px,0.8fr)_minmax(0,1.2fr)] items-baseline gap-4" key={field}>
          <dt className="text-caption text-text-secondary">
            {field.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}
          </dt>
          <dd className="min-w-0 wrap-break-word text-caption font-medium text-text-primary">
            {value === null || value === undefined
              ? 'Not recorded'
              : typeof value === 'boolean'
                ? value
                  ? 'Yes'
                  : 'No'
                : /At$/.test(field)
                  ? new Date(value).toLocaleString()
                  : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  )

  if (!title) return fields

  return (
    <details className="group border-b border-border-subtle pb-4" open>
      <summary className="flex cursor-pointer list-none items-center gap-2 text-small font-semibold [&::-webkit-details-marker]:hidden">
        <Info aria-hidden className="size-4 text-text-secondary" />
        <span>{title}</span>
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 text-text-secondary transition-transform group-open:rotate-180"
        />
      </summary>
      {fields}
    </details>
  )
}
