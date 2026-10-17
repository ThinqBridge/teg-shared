import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Link2,
  RotateCw,
  Rss,
  Settings as SettingsIcon,
  Shield,
  Users
} from 'lucide-react'
import { useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'

import { DashboardHeader } from '../components/DashboardHeader'
import { Brand, Button, PageState } from '../components/ui'
import { useTRPC } from '../trpc'
import { runAsyncAction } from '../utils/async'
import { signOutAndRedirect } from '../utils/auth'
import { notificationFeedback } from '../utils/notifications'

export default function DashboardLayout({ darkMode, onToggleTheme }: { darkMode: boolean; onToggleTheme: () => void }) {
  const trpc = useTRPC()
  const dashboard = useQuery(trpc.dashboard.queryOptions(undefined, { retry: false }))
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const administrator = location.pathname.startsWith('/dashboard/admin')
  const [busy, setBusy] = useState(false)
  const { setError } = notificationFeedback

  async function signOut() {
    await runAsyncAction(() => signOutAndRedirect(queryClient, navigate, 'We could not sign you out.'), {
      setBusy,
      setError
    })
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
        <nav aria-label="Dashboard" className="flex flex-wrap gap-2 md:grid md:gap-1">
          {administrator ? (
            <>
              <NavLink className={dashboardNavClassName} to="/dashboard/admin/users">
                <Users size={18} /> Users
              </NavLink>
              <NavLink className={dashboardNavClassName} to="/dashboard/admin/projects">
                <FolderKanban size={18} /> Projects
              </NavLink>
              <NavLink className={dashboardNavClassName} to="/dashboard/admin/feeds">
                <Rss size={18} /> Feeds
              </NavLink>
              <NavLink className={dashboardNavClassName} to="/dashboard/admin/links">
                <Link2 size={18} /> Links
              </NavLink>
              <NavLink className={dashboardNavClassName} to="/dashboard/admin/articles">
                <FileText size={18} /> Articles
              </NavLink>
              <NavLink className={dashboardNavClassName} end to="/dashboard">
                <ArrowLeft size={18} /> Dashboard
              </NavLink>
            </>
          ) : (
            <>
              <NavLink className={dashboardNavClassName} end to="/dashboard">
                <LayoutDashboard size={18} /> Overview
              </NavLink>
              <NavLink className={dashboardNavClassName} to="/dashboard/settings">
                <SettingsIcon size={18} /> Settings
              </NavLink>
              <NavLink className={dashboardNavClassName} to="/dashboard/projects">
                <FolderKanban size={18} /> Projects
              </NavLink>
              {dashboard.data.user.role === 'SUPERUSER' && (
                <NavLink className={dashboardNavClassName} to="/dashboard/admin">
                  <Shield size={18} /> Administrator
                </NavLink>
              )}
            </>
          )}
        </nav>
      </aside>
      <DashboardHeader
        busy={busy}
        darkMode={darkMode}
        onSignOut={() => void signOut()}
        onToggleTheme={onToggleTheme}
        user={dashboard.data.user}
      />
      <main
        className={
          administrator ? 'min-w-0 w-full px-6 py-5 lg:px-8' : 'w-full max-w-content-md px-6 py-12 lg:px-8 lg:py-16'
        }
      >
        <Outlet context={dashboard.data.user} />
      </main>
    </div>
  )
}

function dashboardNavClassName({ isActive }: { isActive: boolean }) {
  return `flex min-h-11 items-center gap-3 rounded-lg px-3 text-small no-underline hover:bg-background-elevated ${isActive ? 'bg-background-elevated font-medium text-text-primary' : 'text-text-secondary'}`
}
