import type { LucideIcon } from 'lucide-react'

import {
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Copy,
  Hash,
  Info,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound
} from 'lucide-react'
import { useState } from 'react'

export function MetadataFields({ title, values }: { title?: string; values: object }) {
  const [copiedField, setCopiedField] = useState<null | string>(null)
  const entries = Object.entries(values).filter(([, value]) => value !== undefined)

  const description = defaultDescriptions[title ?? ''] ?? 'Key information about this item.'

  const handleCopy = async (field: string, value: unknown) => {
    const nextValue = value === null || value === undefined ? 'Not recorded' : String(value)

    if (!navigator.clipboard) {
      return
    }

    await navigator.clipboard.writeText(nextValue)
    setCopiedField(field)
    window.setTimeout(() => setCopiedField(null), 1200)
  }

  const fields = (
    <dl className="divide-y divide-border-subtle">
      {entries.map(([field, value]) => {
        const Icon = getFieldIcon(field)
        const formatted = formatValue(field, value)
        const isRole = /role/i.test(field) && typeof value === 'string'

        return (
          <div
            className="grid gap-3 py-3 sm:grid-cols-[minmax(160px,220px)_minmax(0,1fr)_44px] sm:items-center"
            key={field}
          >
            <dt className="flex min-w-0 items-center gap-3 text-small font-medium text-text-primary">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-background-subtle text-text-secondary">
                <Icon aria-hidden className="size-4" />
              </span>
              <span className="min-w-0 truncate">{labelFromField(field)}</span>
            </dt>
            <dd className="min-w-0 text-small font-medium text-text-primary">
              {isRole ? (
                <span className="inline-flex rounded-full bg-background-subtle px-2.5 py-1 text-caption font-semibold uppercase tracking-[0.08em] text-link">
                  {formatted}
                </span>
              ) : (
                <span className="block min-w-0 break-words">{formatted}</span>
              )}
            </dd>
            <div className="flex justify-end sm:justify-center">
              <button
                aria-label={`Copy ${labelFromField(field)}`}
                className="inline-flex size-9 items-center justify-center rounded-lg border border-border-subtle bg-background-subtle text-text-secondary transition-colors hover:bg-border-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
                onClick={() => void handleCopy(field, value)}
                type="button"
              >
                {copiedField === field ? (
                  <Check aria-hidden className="size-4" />
                ) : (
                  <Copy aria-hidden className="size-4" />
                )}
              </button>
            </div>
          </div>
        )
      })}
    </dl>
  )

  if (!title) return fields

  return (
    <section className="overflow-hidden bg-transparent">
      <header className="border-b border-border-subtle pb-5">
        <h3 className="text-lead font-semibold text-text-primary">{title}</h3>
        <p className="mt-1 text-small text-text-secondary">{description}</p>
      </header>
      <div className="pt-3">{fields}</div>
    </section>
  )
}

const defaultDescriptions: Record<string, string> = {
  'Account details': 'Key information about this account.',
  'Membership details': 'Key information about this membership.',
  'Passkey details': 'Key information about this passkey.',
  'Project details': 'Key information about this project.',
  'Session details': 'Key information about this session.',
  'User details': 'Key information about this user.'
}

function formatValue(field: string, value: unknown) {
  if (value === null || value === undefined) {
    return 'Not recorded'
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No'
  }

  if (field.endsWith('At')) {
    const date = new Date(value as Date | number | string)
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
  }

  if (typeof value === 'string' && /^(OWNER|USER|ADMIN|SUPERUSER|MEMBER|ACTIVE|INACTIVE)$/i.test(value.trim())) {
    return value
  }

  return String(value)
}

function getFieldIcon(field: string): LucideIcon {
  const lower = field.toLowerCase()

  if (lower.includes('email')) return Mail
  if (lower.includes('id') || lower.includes('uuid')) return Hash
  if (lower.includes('role') || lower.includes('status')) return ShieldCheck
  if (lower.includes('date') || lower.includes('at') || lower.includes('time')) return CalendarDays
  if (lower.includes('name') || lower.includes('owner') || lower.includes('user')) return UserRound
  if (lower.includes('count') || lower.includes('total')) return BriefcaseBusiness
  if (lower.includes('lock') || lower.includes('locked')) return LockKeyhole
  return Info
}

function labelFromField(field: string) {
  return field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}
