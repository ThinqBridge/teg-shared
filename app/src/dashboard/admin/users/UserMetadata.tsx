import type { AppRouter } from '@api/trpc/router'
import type { inferRouterOutputs } from '@trpc/server'

import { Check, Trash2, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '../../../components/ui'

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
          <h3 className="mb-4 text-body font-semibold">User metadata</h3>
          <MetadataFields values={{ ...details.user, projectCount: details.projectCount }} />
        </section>
      )}
      {view === 'passkeys' && (
        <section aria-label="User passkeys">
          <h3 className="mb-4 text-body font-semibold">Passkeys ({details.passkeys.length})</h3>
          {!details.passkeys.length && <p className="text-small text-text-secondary">No saved passkeys.</p>}
          {details.passkeys.map((passkey) => (
            <div className="grid gap-4 border-b border-border-subtle py-5" key={passkey.id}>
              <MetadataFields values={passkey} />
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
                <MetadataFields values={session} />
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
            <MetadataFields values={account} />
          </div>
        ))}
      </section>
    </div>
  )
}

function MetadataFields({ values }: { values: object }) {
  return (
    <dl className="grid gap-3 text-small">
      {Object.entries(values).map(([field, value]) => (
        <div className="grid gap-1 sm:grid-cols-[160px_minmax(0,1fr)] sm:gap-4" key={field}>
          <dt className="text-text-secondary">
            {field.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}
          </dt>
          <dd className="min-w-0 wrap-break-word">
            {value === null
              ? 'Not recorded'
              : typeof value === 'boolean'
                ? value
                  ? 'Yes'
                  : 'No'
                : /At$/.test(field)
                  ? new Date(value).toLocaleString()
                  : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
