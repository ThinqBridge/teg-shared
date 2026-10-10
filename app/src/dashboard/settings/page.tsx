import type { FormEvent } from 'react'

import { useQueryClient } from '@tanstack/react-query'
import { Save } from 'lucide-react'
import { useState } from 'react'
import { useOutletContext } from 'react-router'

import type { AuthUser } from '../../auth'

import { authClient, authErrorMessage } from '../../auth'
import { Button, Feedback, PageHeading, TextField } from '../../components/ui'
import { useTRPC } from '../../trpc'
import { Security } from '../components/Security'

export default function Settings() {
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
