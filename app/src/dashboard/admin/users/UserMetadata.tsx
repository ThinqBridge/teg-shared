import type { AppRouter } from '@api/trpc/router'
import type { inferRouterOutputs } from '@trpc/server'

import { Check, Trash2, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '../../../components/ui'
import { MetadataFields } from '../../../components/ui/MetadataFields'

type Details = inferRouterOutputs<AppRouter>['admin']['users']['details']

export function UserMetadata({
  busy,
  details,
  onDeletePasskey,
  view
}: {
  busy: boolean
  details: Details
  onDeletePasskey: (id: string) => Promise<void>
  view: 'accounts' | 'information' | 'passkeys' | 'sessions'
}) {
  const [deleting, setDeleting] = useState<null | string>(null)

  if (view === 'information') {
    return (
      <section aria-label="User metadata">
        <MetadataFields title="User details" values={{ ...details.user, projectCount: details.projectCount }} />
      </section>
    )
  }

  if (view === 'sessions') {
    return (
      <section aria-label="User sessions" className="grid gap-5">
        {!details.sessions.length && <p className="text-small text-text-secondary">No sessions.</p>}
        {details.sessions.map((session) => (
          <MetadataFields key={session.id} title="Session details" values={session} />
        ))}
      </section>
    )
  }

  if (view === 'accounts') {
    return (
      <section aria-label="Linked accounts" className="grid gap-5">
        {!details.accounts.length && <p className="text-small text-text-secondary">No linked accounts.</p>}
        {details.accounts.map((account) => (
          <MetadataFields key={account.id} title="Account details" values={account} />
        ))}
      </section>
    )
  }

  return (
    <section aria-label="User passkeys" className="grid gap-5">
      {!details.passkeys.length && <p className="text-small text-text-secondary">No saved passkeys.</p>}
      {details.passkeys.map((passkey) => (
        <div className="grid gap-4" key={passkey.id}>
          <MetadataFields title="Passkey details" values={passkey} />
          <div className="flex flex-wrap gap-3">
            {deleting === passkey.id ? (
              <>
                <Button
                  disabled={busy}
                  icon={Check}
                  onClick={async () => {
                    await onDeletePasskey(passkey.id)
                    setDeleting(null)
                  }}
                  variant="secondary"
                >
                  Confirm delete passkey
                </Button>
                <Button disabled={busy} icon={X} onClick={() => setDeleting(null)} variant="ghost">
                  Cancel deletion
                </Button>
              </>
            ) : (
              <Button disabled={busy} icon={Trash2} onClick={() => setDeleting(passkey.id)} variant="secondary">
                Delete passkey
              </Button>
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
