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
      <RadixTabs.List aria-label={label} className="mb-6 flex gap-5 border-b border-border-subtle">
        {items.map((item) => (
          <RadixTabs.Trigger
            className="min-h-11 border-b-2 border-transparent px-1 text-small font-medium text-text-secondary outline-none hover:text-text-primary focus-visible:outline-2 focus-visible:outline-link disabled:opacity-50 data-[state=active]:border-link data-[state=active]:text-link"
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
          className="outline-none data-[state=inactive]:hidden"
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
