import { ChevronRight, LayoutDashboard, LogOut } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import type { AuthUser } from '../auth'

import { IconButton, ThemeToggle } from './ui'
import { UserAvatar } from './UserAvatar'

export function DashboardHeader({
  busy,
  darkMode,
  onSignOut,
  onToggleTheme,
  user
}: {
  busy: boolean
  darkMode: boolean
  onSignOut: () => void
  onToggleTheme: () => void
  user: Pick<AuthUser, 'email' | 'image' | 'name'>
}) {
  const { pathname } = useLocation()
  const administrator = pathname.startsWith('/dashboard/admin')
  const pageTitle = pathname.endsWith('/users')
    ? 'Users'
    : pathname.endsWith('/feeds')
      ? 'Feeds'
      : pathname.endsWith('/links') || pathname.endsWith('/articles')
        ? 'Injests'
        : pathname.endsWith('/projects')
          ? 'Projects'
          : pathname.endsWith('/settings')
            ? 'Settings'
            : 'Overview'
  const breadcrumbs = [
    { label: 'Dashboard', to: '/dashboard' },
    ...(administrator ? [{ label: 'Administrator', to: '/dashboard/admin/users' }] : []),
    { label: pageTitle, to: pathname }
  ]

  return (
    <header
      aria-label="Dashboard header"
      className="sticky top-0 z-20 grid min-w-0 border-b border-border-subtle bg-background/95 px-6 backdrop-blur-sm md:flex md:min-h-[72px] md:items-center md:justify-between md:gap-6 lg:px-8"
    >
      <nav
        aria-label="Breadcrumb"
        className="order-2 min-w-0 border-t border-border-subtle py-3 md:order-1 md:flex-1 md:border-t-0 md:py-0"
      >
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small">
          {breadcrumbs.map((crumb, index) => (
            <li className="flex min-w-0 items-center gap-2" key={crumb.label}>
              {index > 0 && <ChevronRight aria-hidden className="shrink-0 text-text-tertiary" size={14} />}
              {index === breadcrumbs.length - 1 ? (
                <span aria-current="page" className="font-medium text-text-primary">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  className="inline-flex items-center gap-2 text-text-secondary transition-colors hover:text-link focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-link"
                  to={crumb.to}
                >
                  {index === 0 && <LayoutDashboard aria-hidden className="shrink-0" size={16} />}
                  {crumb.label}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div
        aria-label="Header actions"
        className="order-1 flex min-w-0 items-center justify-end gap-3 py-3 md:order-2 md:shrink-0 md:gap-5"
      >
        <div aria-label="Current user" className="flex min-w-0 flex-1 items-center gap-3 md:flex-none">
          <UserAvatar image={user.image} name={user.name} />
          <div className="grid min-w-0 gap-0.5 md:max-w-56 xl:max-w-72">
            <span className="truncate text-small font-semibold text-text-primary" title={user.name}>
              {user.name}
            </span>
            <span className="truncate text-caption text-text-secondary" title={user.email}>
              {user.email}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 border-l border-border-subtle pl-3 md:pl-5">
          <ThemeToggle darkMode={darkMode} onToggle={onToggleTheme} />
          <IconButton
            className="text-text-secondary hover:bg-background-subtle hover:text-danger"
            icon={LogOut}
            label="Sign out"
            loading={busy}
            onClick={onSignOut}
          />
        </div>
      </div>
    </header>
  )
}
