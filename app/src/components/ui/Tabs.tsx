import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import * as RadixTabs from '@radix-ui/react-tabs'
import { createPortal } from 'react-dom'

import { useDrawerHeaderSlot } from './DrawerHeaderContext'

export function Tabs({
  disabled = false,
  items,
  label,
  onValueChange,
  value
}: {
  disabled?: boolean
  items: { content: ReactNode; icon?: LucideIcon; label: string; value: string }[]
  label: string
  onValueChange?: (value: string) => void
  value?: string
}) {
  const headerSlot = useDrawerHeaderSlot()
  const tabList = (
    <RadixTabs.List
      aria-label={label}
      className={`${headerSlot ? '' : 'mb-4 rounded-xl border border-border-subtle bg-background-subtle p-2 '}flex min-w-0 flex-nowrap gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
    >
      {items.map((item) => (
        <RadixTabs.Trigger
          className={`${headerSlot ? 'min-h-11 rounded-pill px-5 text-small' : 'min-h-11 rounded-lg px-5 py-2 text-small'} inline-flex shrink-0 items-center gap-2 font-semibold text-text-secondary outline-none hover:bg-background-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-link disabled:opacity-50 data-[state=active]:bg-button-primary data-[state=active]:text-button-text`}
          disabled={disabled}
          key={item.value}
          value={item.value}
        >
          {item.icon && <item.icon aria-hidden className="size-4 shrink-0" />}
          {item.label}
        </RadixTabs.Trigger>
      ))}
    </RadixTabs.List>
  )

  return (
    <RadixTabs.Root defaultValue={items[0]?.value} onValueChange={onValueChange} value={value}>
      {headerSlot ? createPortal(tabList, headerSlot) : tabList}
      {items.map((item) => (
        <RadixTabs.Content
          className="rounded-xl border border-border-subtle bg-background-elevated p-6 outline-none data-[state=inactive]:hidden"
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
