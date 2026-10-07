import { LoaderCircle, ShieldCheck } from 'lucide-react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router'

import { authClient } from './auth'
import { AuthPage, VerifyPage } from './AuthPages'
import { DashboardLayout, Overview, Security } from './Dashboard'

function App() {
  const { data: session, error, isPending, refetch } = authClient.useSession()

  if (isPending)
    return (
      <div className="page-state" role="status">
        <LoaderCircle className="spin" size={24} /> Loading...
      </div>
    )
  if (error)
    return (
      <div className="page-state">
        <h1>Unable to connect</h1>
        <p role="alert">Please try again in a moment.</p>
        <button className="button secondary" onClick={() => void refetch()}>
          Try again
        </button>
      </div>
    )

  const authLayout = (content: React.ReactNode) =>
    session ? (
      <Navigate replace to="/dashboard" />
    ) : (
      <div className="auth-shell">
        <header className="auth-header">
          <Link className="brand" to="/login">
            <span className="brand-mark">
              <ShieldCheck size={22} />
            </span>{' '}
            TEG
          </Link>
          <span className="header-label">WORKSPACE</span>
        </header>
        <main className="auth-main">{content}</main>
        <footer className="auth-footer">TEG &copy; {new Date().getFullYear()}</footer>
      </div>
    )

  return (
    <BrowserRouter>
      <Routes>
        <Route element={authLayout(<AuthPage key="login" />)} path="/login" />
        <Route element={authLayout(<AuthPage key="register" register />)} path="/register" />
        <Route element={authLayout(<VerifyPage />)} path="/verify" />
        <Route element={session ? <DashboardLayout /> : <Navigate replace to="/login" />} path="/dashboard">
          <Route element={session ? <Overview user={session.user} /> : null} index />
          <Route element={<Security />} path="security" />
        </Route>
        <Route element={<Navigate replace to={session ? '/dashboard' : '/login'} />} path="*" />
      </Routes>
    </BrowserRouter>
  )
}

export default App
