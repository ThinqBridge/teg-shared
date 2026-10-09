import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ChevronsUpDown, LoaderCircle, LogOut, Moon, Settings, Sun } from 'lucide-react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'

import type { AuthUser } from '../auth'

interface AccountMenuProps {
  busy: boolean
  darkMode: boolean
  onSignOut: () => void
  onToggleTheme: () => void
  user: Pick<AuthUser, 'email' | 'firstName' | 'lastName' | 'name'>
}

export function AccountMenu({ busy, darkMode, onSignOut, onToggleTheme, user }: AccountMenuProps) {
  const itemClass =
    'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-small text-text-primary outline-none data-highlighted:bg-background-subtle data-disabled:pointer-events-none data-disabled:opacity-50'

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          aria-label={`Account menu for ${user.name}`}
          className="flex w-full min-w-0 items-center gap-3 rounded-lg p-2 text-left outline-none hover:bg-background-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link disabled:opacity-50"
          disabled={busy}
          type="button"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-border-subtle text-small font-medium uppercase">
            {user.firstName.slice(0, 1)}
            {user.lastName.slice(0, 1)}
          </span>
          <span className="grid min-w-0 flex-1 gap-1">
            <strong className="text-small font-medium wrap-break-word">{user.name}</strong>
            <span className="text-caption text-text-secondary wrap-break-word">{user.email}</span>
          </span>
          {busy ? (
            <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />
          ) : (
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-text-secondary" />
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-[var(--radix-dropdown-menu-trigger-width)] min-w-56 max-w-[calc(100vw-32px)] overflow-y-auto rounded-lg border border-border-subtle bg-background-elevated p-1.5 text-text-primary shadow-elevated"
          collisionPadding={16}
          side="top"
          sideOffset={8}
        >
          <DropdownMenu.Item asChild className={itemClass}>
            <Link to="/dashboard/settings">
              <Settings aria-hidden size={18} /> Settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={itemClass} onSelect={onToggleTheme}>
            {darkMode ? <Sun aria-hidden size={18} /> : <Moon aria-hidden size={18} />} Switch to{' '}
            {darkMode ? 'light' : 'dark'} mode
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />
          <DropdownMenu.Item className={twMerge(itemClass, 'text-danger')} disabled={busy} onSelect={onSignOut}>
            <LogOut aria-hidden size={18} /> Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
