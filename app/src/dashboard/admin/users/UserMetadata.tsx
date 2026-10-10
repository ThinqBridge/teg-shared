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
  view: 'information' | 'passkeys'
}) {
  const [deleting, setDeleting] = useState<null | string>(null)
  return (
    <div className="grid gap-8">
      {view === 'information' && (
        <section aria-label="User metadata">
          <MetadataFields title="User details" values={{ ...details.user, projectCount: details.projectCount }} />
        </section>
      )}
      {view === 'passkeys' && (
        <section aria-label="User passkeys">
          <h3 className="mb-4 text-body font-semibold">Passkeys ({details.passkeys.length})</h3>
          {!details.passkeys.length && <p className="text-small text-text-secondary">No saved passkeys.</p>}
          {details.passkeys.map((passkey) => (
            <div className="grid gap-4 border-b border-border-subtle py-5" key={passkey.id}>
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
      )}
      {view === 'information' && (
        <>
          <section aria-label="User sessions">
            <h3 className="mb-4 text-body font-semibold">Sessions ({details.sessions.length})</h3>
            {!details.sessions.length && <p className="text-small text-text-secondary">No sessions.</p>}
            {details.sessions.map((session) => (
              <div className="border-b border-border-subtle py-5" key={session.id}>
                <MetadataFields title="Session details" values={session} />
              </div>
            ))}
          </section>
        </>
      )}
      <section aria-label="Linked accounts">
        <h3 className="mb-4 text-body font-semibold">Linked accounts ({details.accounts.length})</h3>
        {!details.accounts.length && <p className="text-small text-text-secondary">No linked accounts.</p>}
        {details.accounts.map((account) => (
          <div className="border-b border-border-subtle py-5" key={account.id}>
            <MetadataFields title="Account details" values={account} />
          </div>
        ))}
      </section>
    </div>
  )
}
