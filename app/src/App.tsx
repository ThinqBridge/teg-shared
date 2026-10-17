import { RotateCw } from 'lucide-react'
import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

import { authClient } from './auth'
import AuthPage from './auth/login/page'
import VerifyPage from './auth/verify/page'
import { Footer } from './components/Footer'
import { Brand, Button, Feedback, PageState, ThemeToggle } from './components/ui'
import AdministratorArticlesPage from './dashboard/admin/articles/page'
import AdministratorFeedsPage from './dashboard/admin/feeds/page'
import AdministratorLayout from './dashboard/admin/layout'
import AdministratorLinksPage from './dashboard/admin/links/page'
import AdministratorUsersPage from './dashboard/admin/users/page'
import DashboardLayout from './dashboard/layout'
import Overview from './dashboard/page'
import ProjectsPage from './dashboard/projects/page'
import Settings from './dashboard/settings/page'
import { useTheme } from './theme'
import { notificationFeedback } from './utils/notifications'

function App() {
  const { darkMode, toggleTheme } = useTheme()
  const { data: session, error, isPending, refetch } = authClient.useSession()

  useEffect(() => {
    if (error) notificationFeedback.setError(error.message ?? 'Unable to connect. Please try again.')
  }, [error])

  if (isPending) return <PageState loading title="Loading..." />
  if (error)
    return (
      <PageState title="Unable to connect">
        <Feedback>Please try again in a moment.</Feedback>
        <Button icon={RotateCw} onClick={() => void refetch()} variant="secondary">
          Try again
        </Button>
      </PageState>
    )

  const authLayout = (content: React.ReactNode) =>
    session ? (
      <Navigate replace to="/dashboard" />
    ) : (
      <div className="grid min-h-dvh grid-rows-[auto_1fr_auto] bg-background">
        <header
          aria-label="Authentication header"
          className="flex min-h-24 items-center justify-between gap-4 px-6 py-8 sm:min-h-28 sm:px-10"
        >
          <Brand />
          <ThemeToggle darkMode={darkMode} onToggle={toggleTheme} />
        </header>
        <main className="grid place-items-center px-6 py-16">{content}</main>
        <Footer />
      </div>
    )

  return (
    <BrowserRouter>
      <Routes>
        <Route element={authLayout(<AuthPage key="login" />)} path="/login" />
        <Route element={authLayout(<AuthPage key="register" register />)} path="/register" />
        <Route element={authLayout(<VerifyPage />)} path="/verify" />
        <Route
          element={
            session ? (
              <DashboardLayout darkMode={darkMode} onToggleTheme={toggleTheme} />
            ) : (
              <Navigate replace to="/login" />
            )
          }
          path="/dashboard"
        >
          <Route element={session ? <Overview user={session.user} /> : null} index />
          <Route element={<Settings />} path="settings" />
          <Route element={<ProjectsPage />} path="projects" />
          <Route element={<AdministratorLayout />} path="admin">
            <Route element={<Navigate replace to="users" />} index />
            <Route element={<AdministratorUsersPage />} path="users" />
            <Route element={<ProjectsPage />} path="projects" />
            <Route element={<AdministratorFeedsPage />} path="feeds" />
            <Route element={<AdministratorArticlesPage />} path="articles" />
            <Route element={<AdministratorLinksPage />} path="links" />
          </Route>
          <Route element={<Navigate replace to="/dashboard/settings" />} path="security" />
        </Route>
        <Route element={<Navigate replace to={session ? '/dashboard' : '/login'} />} path="*" />
      </Routes>
    </BrowserRouter>
  )
}

export default App
