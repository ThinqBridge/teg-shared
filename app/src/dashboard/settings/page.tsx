import { useQueryClient } from '@tanstack/react-query'
import { Save } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router'

import type { AuthUser } from '../../auth'

import { authClient } from '../../auth'
import { Button, PageHeading, TextField } from '../../components/ui'
import { useTRPC } from '../../trpc'
import { runAsyncAction } from '../../utils/async'
import { notificationFeedback } from '../../utils/notifications'
import { Security } from '../components/Security'

type ProfileForm = { firstName: string; lastName: string }

export default function Settings() {
  const user = useOutletContext<Pick<AuthUser, 'email' | 'firstName' | 'lastName'>>()
  const {
    formState: { errors },
    handleSubmit,
    register
  } = useForm<ProfileForm>({ defaultValues: { firstName: user.firstName, lastName: user.lastName } })
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const queryClient = useQueryClient()
  const trpc = useTRPC()

  async function updateProfile(values: ProfileForm) {
    const givenName = values.firstName.trim()
    const familyName = values.lastName.trim()
    await runAsyncAction(
      async () => {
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
        setNotice('Profile updated.', `${givenName} ${familyName} is now shown on your account.`)
      },
      { setBusy, setError, setNotice }
    )
  }

  return (
    <>
      <PageHeading className="mb-12" title="Settings" />
      <section aria-labelledby="profile-title" className="border-t border-border-subtle py-8">
        <h2 className="mb-8 text-lead font-semibold" id="profile-title">
          Profile
        </h2>
        <form className="grid gap-6" onSubmit={handleSubmit(updateProfile)}>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <TextField
              autoComplete="given-name"
              description="Use the name shown across your account."
              disabled={busy}
              error={errors.firstName?.message}
              label="First name"
              maxLength={80}
              {...register('firstName', {
                maxLength: { message: 'First name must be 80 characters or fewer.', value: 80 },
                required: 'Enter your first name.'
              })}
            />
            <TextField
              autoComplete="family-name"
              description="Use the surname shown across your account."
              disabled={busy}
              error={errors.lastName?.message}
              label="Last name"
              maxLength={80}
              {...register('lastName', {
                maxLength: { message: 'Last name must be 80 characters or fewer.', value: 80 },
                required: 'Enter your last name.'
              })}
            />
          </div>
          <TextField
            autoComplete="email"
            description="Your sign-in address is managed by an administrator."
            label="Email address"
            readOnly
            type="email"
            value={user.email}
          />
          <Button className="justify-self-start" icon={Save} loading={busy} type="submit">
            Save changes
          </Button>
        </form>
      </section>
      <Security embedded />
    </>
  )
}
