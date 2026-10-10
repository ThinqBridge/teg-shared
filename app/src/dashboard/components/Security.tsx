import { useQueryClient } from '@tanstack/react-query'
import { Fingerprint, LogIn, Pencil, Plus, RotateCw, Save, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { authClient } from '../../auth'
import { Button, Feedback, IconButton, PageHeading, TextField } from '../../components/ui'
import { runAsyncAction } from '../../utils/async'
import { isPasskeySupported, signOutAndRedirect } from '../../utils/auth'
import { notificationFeedback } from '../../utils/notifications'

export function Security({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: passkeys, error: listError, isPending, refetch } = authClient.useListPasskeys()
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<null | string>(null)
  const [editedName, setEditedName] = useState('')
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const [requiresSignIn, setRequiresSignIn] = useState(false)
  const supportsPasskeys = isPasskeySupported()

  useEffect(() => {
    if (listError) setError(listError.message ?? 'Unable to load passkeys.')
  }, [listError, setError])

  async function addPasskey() {
    await runAsyncAction(
      async () => {
        const passkeyName = name.trim() || 'My passkey'
        const result = await authClient.passkey.addPasskey({ name: passkeyName })
        if (result.error) {
          setRequiresSignIn('code' in result.error && result.error.code === 'SESSION_NOT_FRESH')
          setError(result.error.message ?? 'Passkey setup was canceled or unavailable.')
          return
        }
        setName('')
        setNotice('Passkey added.', `"${passkeyName}" can now be used to sign in.`)
        await refetch()
      },
      { setBusy, setError, setNotice }
    )
  }

  async function renamePasskey(id: string) {
    const nextName = editedName.trim()
    if (!nextName) return
    await runAsyncAction(
      async () => {
        const result = await authClient.passkey.updatePasskey({ id, name: nextName })
        if (result.error) {
          setError(result.error.message ?? 'Unable to update this passkey.')
          return
        }
        setEditingId(null)
        setEditedName('')
        setNotice('Passkey updated.', `The passkey is now named "${nextName}".`)
        await refetch()
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removePasskey(id: string) {
    await runAsyncAction(
      async () => {
        const result = await authClient.passkey.deletePasskey({ id })
        if (result.error) {
          setRequiresSignIn('code' in result.error && result.error.code === 'SESSION_NOT_FRESH')
          setError(result.error.message ?? 'Unable to remove this passkey.')
          return
        }
        const passkeyName = passkeys?.find((passkey) => passkey.id === id)?.name ?? 'The passkey'
        setNotice('Passkey removed.', `"${passkeyName}" can no longer be used to sign in.`)
        await refetch()
      },
      { setBusy, setError, setNotice }
    )
  }

  async function signInAgain() {
    await runAsyncAction(() => signOutAndRedirect(queryClient, navigate, 'Unable to restart sign-in.'), {
      setBusy,
      setError
    })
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
                      description="Choose a clear name for this credential."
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
            description="Use a name that helps you recognize the device later."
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
        {requiresSignIn && (
          <Button className="mt-3" icon={LogIn} loading={busy} onClick={signInAgain} variant="secondary">
            Sign in again
          </Button>
        )}
      </section>
    </>
  )
}
