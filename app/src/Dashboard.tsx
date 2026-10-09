import type { FormEvent } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  Fingerprint,
  LayoutDashboard,
  Pencil,
  Plus,
  RotateCw,
  Save,
  Settings as SettingsIcon,
  Trash2,
  X
} from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router'

import type { AuthUser } from './auth'

import { authClient, authErrorMessage } from './auth'
import { AccountMenu } from './components/AccountMenu'
import { Brand, Button, Feedback, IconButton, PageHeading, PageState, TextField } from './components/ui'
import { useTRPC } from './trpc'

export function DashboardLayout({ darkMode, onToggleTheme }: { darkMode: boolean; onToggleTheme: () => void }) {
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

export function Overview({ user }: { user: AuthUser }) {
  return (
    <>
      <PageHeading className="mb-12" eyebrow="Overview" title={`Welcome, ${user.firstName}.`}>
        <p>{user.email}</p>
      </PageHeading>
      <section aria-labelledby="account-title" className="border-t border-border-subtle py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lead font-semibold" id="account-title">
            Account details
          </h2>
          <span className="inline-flex items-center gap-1.5 text-small text-success">
            <Check size={14} /> Email verified
          </span>
        </div>
        <dl className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <div className="space-y-2">
            <dt className="text-small text-text-secondary">First name</dt>
            <dd className="text-body wrap-break-word">{user.firstName}</dd>
          </div>
          <div className="space-y-2">
            <dt className="text-small text-text-secondary">Last name</dt>
            <dd className="text-body wrap-break-word">{user.lastName}</dd>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <dt className="text-small text-text-secondary">Email address</dt>
            <dd className="text-body wrap-break-word">{user.email}</dd>
          </div>
        </dl>
      </section>
      <Link
        className="mt-6 flex items-center gap-3 border-y border-border-subtle py-6 text-body hover:text-link-hover"
        to="/dashboard/settings"
      >
        <Fingerprint size={22} />
        <span>Manage your passkeys</span>
        <ArrowRight className="ml-auto shrink-0" size={18} />
      </Link>
    </>
  )
}

export function Security({ embedded = false }: { embedded?: boolean }) {
  const { data: passkeys, error: listError, isPending, refetch } = authClient.useListPasskeys()
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<null | string>(null)
  const [editedName, setEditedName] = useState('')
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

  async function renamePasskey(id: string) {
    const nextName = editedName.trim()
    if (!nextName) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await authClient.passkey.updatePasskey({ id, name: nextName })
      if (result.error) {
        setError(result.error.message ?? 'Unable to update this passkey.')
        return
      }
      setEditingId(null)
      setEditedName('')
      setNotice('Passkey updated.')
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
      {!embedded && <PageHeading className="mb-12" eyebrow="Security" title="Passkeys" />}
      <section aria-labelledby="passkeys-title" className="border-t border-border-subtle py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lead font-semibold" id="passkeys-title">
            Your passkeys
          </h2>
          <span className="text-small text-text-secondary">{passkeys?.length ?? 0} saved</span>
        </div>
        {isPending ? (
          <Feedback variant="info">Loading passkeys...</Feedback>
        ) : listError ? (
          <div>
            <Feedback>Unable to load passkeys.</Feedback>
            <Button className="mt-3 text-small" icon={RotateCw} onClick={() => void refetch()} variant="ghost">
              Try again
            </Button>
          </div>
        ) : !passkeys?.length ? (
          <div className="flex flex-col items-center gap-3 py-10 text-body text-text-secondary">
            <Fingerprint size={32} />
            <p>No passkeys yet.</p>
          </div>
        ) : (
          <ul className="mb-8 divide-y divide-border-subtle">
            {passkeys.map((passkey) => (
              <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-5" key={passkey.id}>
                <Fingerprint className="shrink-0 text-text-secondary" size={22} />
                <div className="grid min-w-0 gap-1">
                  {editingId === passkey.id ? (
                    <TextField
                      disabled={busy}
                      label="New passkey name"
                      maxLength={80}
                      onChange={(event) => setEditedName(event.target.value)}
                      value={editedName}
                    />
                  ) : (
                    <strong className="text-body font-medium wrap-break-word">{passkey.name || 'Passkey'}</strong>
                  )}
                  <span className="text-small text-text-secondary">
                    {passkey.createdAt ? new Date(passkey.createdAt).toLocaleDateString() : 'Saved passkey'}
                  </span>
                </div>
                <div className="flex gap-1">
                  {editingId === passkey.id ? (
                    <>
                      <IconButton
                        disabled={!editedName.trim() || busy}
                        icon={Save}
                        label="Save passkey name"
                        onClick={() => void renamePasskey(passkey.id)}
                      />
                      <IconButton
                        disabled={busy}
                        icon={X}
                        label="Cancel passkey rename"
                        onClick={() => setEditingId(null)}
                      />
                    </>
                  ) : (
                    <>
                      <IconButton
                        disabled={busy}
                        icon={Pencil}
                        label={`Rename ${passkey.name || 'passkey'}`}
                        onClick={() => {
                          setEditingId(passkey.id)
                          setEditedName(passkey.name || 'Passkey')
                        }}
                      />
                      <IconButton
                        className="text-danger hover:text-danger"
                        disabled={busy}
                        icon={Trash2}
                        label={`Remove ${passkey.name || 'passkey'}`}
                        onClick={() => void removePasskey(passkey.id)}
                      />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="mb-6 grid grid-cols-1 items-end gap-4 pt-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <TextField
            disabled={busy}
            label="Passkey name"
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            placeholder="Personal laptop"
            value={name}
          />
          <Button
            disabled={!supportsPasskeys}
            icon={Plus}
            loading={busy}
            onClick={addPasskey}
            title={supportsPasskeys ? 'Register a passkey' : 'Passkeys are not supported in this browser'}
          >
            Add passkey
          </Button>
        </div>
        {!supportsPasskeys && <Feedback>Passkeys are not supported in this browser.</Feedback>}
        {error && <Feedback>{error}</Feedback>}
        {notice && <Feedback variant="success">{notice}</Feedback>}
      </section>
    </>
  )
}

export function Settings() {
  const user = useOutletContext<Pick<AuthUser, 'email' | 'firstName' | 'lastName'>>()
  const [firstName, setFirstName] = useState(user.firstName)
  const [lastName, setLastName] = useState(user.lastName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const queryClient = useQueryClient()
  const trpc = useTRPC()

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const givenName = firstName.trim()
    const familyName = lastName.trim()
    if (!givenName || !familyName) {
      setError('Enter your first and last name.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await authClient.updateUser({
        firstName: givenName,
        lastName: familyName,
        name: `${givenName} ${familyName}`
      })
      if (result.error) {
        setError(result.error.message ?? 'Unable to update your profile.')
        return
      }
      await queryClient.invalidateQueries({ queryKey: trpc.dashboard.queryKey() })
      setFirstName(givenName)
      setLastName(familyName)
      setNotice('Profile updated.')
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeading className="mb-12" title="Settings" />
      <section aria-labelledby="profile-title" className="border-t border-border-subtle py-8">
        <h2 className="mb-8 text-lead font-semibold" id="profile-title">
          Profile
        </h2>
        <form className="grid gap-6" onSubmit={updateProfile}>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <TextField
              autoComplete="given-name"
              disabled={busy}
              label="First name"
              maxLength={80}
              onChange={(event) => setFirstName(event.target.value)}
              required
              value={firstName}
            />
            <TextField
              autoComplete="family-name"
              disabled={busy}
              label="Last name"
              maxLength={80}
              onChange={(event) => setLastName(event.target.value)}
              required
              value={lastName}
            />
          </div>
          <TextField autoComplete="email" label="Email address" readOnly type="email" value={user.email} />
          {error && <Feedback>{error}</Feedback>}
          {notice && <Feedback variant="success">{notice}</Feedback>}
          <Button className="justify-self-start" icon={Save} loading={busy} type="submit">
            Save changes
          </Button>
        </form>
      </section>
      <Security embedded />
    </>
  )
}
