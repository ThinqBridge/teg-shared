import type { ReactNode } from 'react'

import * as RadixTabs from '@radix-ui/react-tabs'

export function Tabs({
  disabled = false,
  items,
  label,
  onValueChange,
  value
}: {
  disabled?: boolean
  items: { content: ReactNode; label: string; value: string }[]
  label: string
  onValueChange?: (value: string) => void
  value?: string
}) {
  return (
    <RadixTabs.Root defaultValue={items[0]?.value} onValueChange={onValueChange} value={value}>
      <RadixTabs.List
        aria-label={label}
        className="mb-4 flex flex-wrap gap-2 rounded-xl border border-border-subtle bg-background-subtle p-2"
      >
        {items.map((item) => (
          <RadixTabs.Trigger
            className="min-h-11 rounded-lg px-5 py-2 text-small font-semibold text-text-secondary outline-none hover:bg-background-elevated hover:text-text-primary focus-visible:outline-2 focus-visible:outline-link disabled:opacity-50 data-[state=active]:bg-button-primary data-[state=active]:text-button-text"
            disabled={disabled}
            key={item.value}
            value={item.value}
          >
            {item.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {items.map((item) => (
        <RadixTabs.Content
          className="rounded-xl border border-link/10 bg-link/5 p-6 outline-none data-[state=inactive]:hidden"
          forceMount
          key={item.value}
          value={item.value}
        >
          {item.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  )
}
