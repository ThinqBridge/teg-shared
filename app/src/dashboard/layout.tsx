import { useQuery, useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard, RotateCw, Settings as SettingsIcon } from 'lucide-react'
import { useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'

import { authClient, authErrorMessage } from '../auth'
import { AccountMenu } from '../components/AccountMenu'
import { Brand, Button, Feedback, PageState } from '../components/ui'
import { useTRPC } from '../trpc'

export default function DashboardLayout({ darkMode, onToggleTheme }: { darkMode: boolean; onToggleTheme: () => void }) {
  const trpc = useTRPC()
  const dashboard = useQuery(trpc.dashboard.queryOptions(undefined, { retry: false }))
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const result = await authClient.signOut()
      if (result.error) {
        setError(result.error.message ?? 'We could not sign you out.')
        return
      }
      queryClient.clear()
      navigate('/login', { replace: true })
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  if (dashboard.isPending) return <PageState loading title="Loading dashboard..." />
  if (dashboard.isError) {
    if (dashboard.error.data?.code === 'UNAUTHORIZED') return <Navigate replace to="/login" />
    return (
      <PageState title="Unable to load your dashboard">
        <Button icon={RotateCw} onClick={() => void dashboard.refetch()} variant="secondary">
          Try again
        </Button>
      </PageState>
    )
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 grid-rows-[auto_auto_1fr] bg-background md:grid-cols-[256px_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <aside
        aria-label="Left navigation"
        className="flex min-w-0 flex-col gap-6 border-b border-border-subtle bg-background-subtle px-5 py-6 md:sticky md:top-0 md:row-span-2 md:h-dvh md:self-start md:border-r md:border-b-0"
      >
        <Brand className="mb-2" to="/dashboard" />
        <nav aria-label="Dashboard" className="flex gap-2 md:grid md:gap-1">
          <NavLink
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-lg px-3 text-small no-underline hover:bg-background-elevated ${isActive ? 'bg-background-elevated font-medium text-text-primary' : 'text-text-secondary'}`
            }
            end
            to="/dashboard"
          >
            <LayoutDashboard size={18} /> Overview
          </NavLink>
          <NavLink
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-lg px-3 text-small no-underline hover:bg-background-elevated ${isActive ? 'bg-background-elevated font-medium text-text-primary' : 'text-text-secondary'}`
            }
            to="/dashboard/settings"
          >
            <SettingsIcon size={18} /> Settings
          </NavLink>
        </nav>
        <div className="min-w-0 md:mt-auto">
          <AccountMenu
            busy={busy}
            darkMode={darkMode}
            onSignOut={() => void signOut()}
            onToggleTheme={onToggleTheme}
            user={dashboard.data.user}
          />
        </div>
        {error && <Feedback>{error}</Feedback>}
      </aside>
      <header
        aria-label="Dashboard header"
        className="flex min-h-16 items-center border-b border-border-subtle px-6 py-4 text-small text-text-secondary lg:px-16"
      >
        {location.pathname.startsWith('/dashboard/settings') ? 'Settings' : 'Overview'}
      </header>
      <main className="w-full max-w-content-md px-6 py-12 lg:px-16 lg:py-16">
        <Outlet context={dashboard.data.user} />
      </main>
    </div>
  )
}