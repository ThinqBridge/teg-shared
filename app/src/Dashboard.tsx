import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  Fingerprint,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2
} from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useNavigate } from 'react-router'

import type { AuthUser } from './auth'

import { authClient, authErrorMessage } from './auth'
import { useTRPC } from './trpc'

export function DashboardLayout() {
  const trpc = useTRPC()
  const dashboard = useQuery(trpc.dashboard.queryOptions(undefined, { retry: false }))
  const queryClient = useQueryClient()
  const navigate = useNavigate()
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

  if (dashboard.isPending)
    return (
      <div className="page-state" role="status">
        <LoaderCircle className="spin" size={24} /> Loading dashboard...
      </div>
    )
  if (dashboard.isError) {
    if (dashboard.error.data?.code === 'UNAUTHORIZED') return <Navigate replace to="/login" />
    return (
      <div className="page-state">
        <p role="alert">Unable to load your dashboard.</p>
        <button className="button secondary" onClick={() => void dashboard.refetch()}>
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <Link className="brand" to="/dashboard">
          <span className="brand-mark">
            <ShieldCheck size={22} />
          </span>{' '}
          TEG
        </Link>
        <nav aria-label="Dashboard">
          <NavLink end to="/dashboard">
            <LayoutDashboard size={18} /> Overview
          </NavLink>
          <NavLink to="/dashboard/security">
            <Fingerprint size={18} /> Security
          </NavLink>
        </nav>
        <div className="sidebar-account">
          <span className="avatar">
            {dashboard.data.user.firstName.slice(0, 1)}
            {dashboard.data.user.lastName.slice(0, 1)}
          </span>
          <div>
            <strong>{dashboard.data.user.name}</strong>
            <span>{dashboard.data.user.email}</span>
          </div>
        </div>
        <button className="sign-out" disabled={busy} onClick={signOut} type="button">
          {busy ? <LoaderCircle className="spin" size={18} /> : <LogOut size={18} />} Sign out
        </button>
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
      </aside>
      <main className="dashboard-content">
        <Outlet context={dashboard.data.user} />
      </main>
    </div>
  )
}

export function Overview({ user }: { user: AuthUser }) {
  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">OVERVIEW</p>
        <h1>Welcome, {user.firstName}.</h1>
        <p className="muted">{user.email}</p>
      </header>
      <section aria-labelledby="account-title" className="detail-section">
        <div className="section-heading">
          <h2 id="account-title">Account details</h2>
          <span className="verified">
            <Check size={14} /> Email verified
          </span>
        </div>
        <dl className="account-details">
          <div>
            <dt>First name</dt>
            <dd>{user.firstName}</dd>
          </div>
          <div>
            <dt>Last name</dt>
            <dd>{user.lastName}</dd>
          </div>
          <div>
            <dt>Email address</dt>
            <dd>{user.email}</dd>
          </div>
        </dl>
      </section>
      <Link className="security-link" to="/dashboard/security">
        <Fingerprint size={22} />
        <span>Manage your passkeys</span>
        <ArrowRight size={18} />
      </Link>
    </>
  )
}

export function Security() {
  const { data: passkeys, error: listError, isPending, refetch } = authClient.useListPasskeys()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const supportsPasskeys = typeof window.PublicKeyCredential !== 'undefined'

  async function addPasskey() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await authClient.passkey.addPasskey({ name: name.trim() || 'My passkey' })
      if (result.error) {
        setError(result.error.message ?? 'Passkey setup was canceled or unavailable.')
        return
      }
      setName('')
      setNotice('Passkey added.')
      await refetch()
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  async function removePasskey(id: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await authClient.passkey.deletePasskey({ id })
      if (result.error) {
        setError(result.error.message ?? 'Unable to remove this passkey.')
        return
      }
      setNotice('Passkey removed.')
      await refetch()
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">SECURITY</p>
        <h1>Passkeys</h1>
      </header>
      <section aria-labelledby="passkeys-title" className="detail-section">
        <div className="section-heading">
          <h2 id="passkeys-title">Your passkeys</h2>
          <span className="muted">{passkeys?.length ?? 0} saved</span>
        </div>
        {isPending ? (
          <p role="status">Loading passkeys...</p>
        ) : listError ? (
          <div>
            <p className="feedback error" role="alert">
              Unable to load passkeys.
            </p>
            <button className="text-button" onClick={() => void refetch()}>
              Try again
            </button>
          </div>
        ) : !passkeys?.length ? (
          <div className="empty-state">
            <Fingerprint size={32} />
            <p>No passkeys yet.</p>
          </div>
        ) : (
          <ul className="passkey-list">
            {passkeys.map((passkey) => (
              <li key={passkey.id}>
                <Fingerprint size={22} />
                <div>
                  <strong>{passkey.name || 'Passkey'}</strong>
                  <span>{passkey.createdAt ? new Date(passkey.createdAt).toLocaleDateString() : 'Saved passkey'}</span>
                </div>
                <button
                  aria-label={`Remove ${passkey.name || 'passkey'}`}
                  className="icon-button"
                  disabled={busy}
                  onClick={() => void removePasskey(passkey.id)}
                  title={`Remove ${passkey.name || 'passkey'}`}
                  type="button"
                >
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="add-passkey">
          <label>
            Passkey name
            <input
              disabled={busy}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="Personal laptop"
              value={name}
            />
          </label>
          <button
            className="button primary"
            disabled={busy || !supportsPasskeys}
            onClick={addPasskey}
            title={supportsPasskeys ? 'Register a passkey' : 'Passkeys are not supported in this browser'}
            type="button"
          >
            {busy ? <LoaderCircle className="spin" size={18} /> : <Plus size={18} />} Add passkey
          </button>
        </div>
        {!supportsPasskeys && <p className="feedback error">Passkeys are not supported in this browser.</p>}
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="feedback success" role="status">
            {notice}
          </p>
        )}
      </section>
    </>
  )
}
