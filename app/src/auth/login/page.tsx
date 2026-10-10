import type { FormEvent } from 'react'

import { ArrowRight, Fingerprint, Mail } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import type { VerificationState } from '../types'

import { authClient } from '../../auth'
import { Button, PageHeading, TextField } from '../../components/ui'
import { runAsyncAction } from '../../utils/async'
import { isPasskeySupported, sendLoginCode } from '../../utils/auth'
import { notificationFeedback } from '../../utils/notifications'

export default function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [busy, setBusy] = useState(false)
  const { setError } = notificationFeedback
  const supportsPasskeys = isPasskeySupported()

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (register && (!firstName.trim() || !lastName.trim())) {
      setError('Enter your first and last name.')
      return
    }
    await runAsyncAction(
      async () => {
        const normalizedEmail = email.trim().toLowerCase()
        const result = await sendLoginCode(normalizedEmail)
        if (result.error) {
          setError(result.error.message ?? 'We could not send your code.')
          return
        }
        const state: VerificationState = {
          email: normalizedEmail,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          register
        }
        navigate('/verify', { state })
      },
      { setBusy, setError }
    )
  }

  async function signInWithPasskey() {
    await runAsyncAction(
      async () => {
        const result = await authClient.signIn.passkey()
        if (result.error) {
          setError(result.error.message ?? 'Passkey sign-in was canceled or unavailable.')
          return
        }
        navigate('/dashboard', { replace: true })
      },
      { setBusy, setError }
    )
  }

  return (
    <section aria-labelledby="auth-title" className="w-full max-w-[420px] motion-safe:animate-enter">
      <PageHeading className="mb-10" id="auth-title" title={register ? 'Create your account' : 'Welcome back'} />
      <form className="grid gap-6" onSubmit={sendCode}>
        {register && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-4">
            <TextField
              autoComplete="given-name"
              disabled={busy}
              label="First name"
              maxLength={80}
              name="firstName"
              onChange={(event) => setFirstName(event.target.value)}
              required
              value={firstName}
            />
            <TextField
              autoComplete="family-name"
              disabled={busy}
              label="Last name"
              maxLength={80}
              name="lastName"
              onChange={(event) => setLastName(event.target.value)}
              required
              value={lastName}
            />
          </div>
        )}
        <TextField
          autoComplete="username webauthn"
          disabled={busy}
          label="Email address"
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          required
          type="email"
          value={email}
        />
        <Button icon={Mail} loading={busy} trailingIcon={ArrowRight} type="submit">
          Send login code
        </Button>
      </form>
      {!register && (
        <>
          <div className="my-7 flex items-center gap-4 text-small text-text-secondary before:h-px before:flex-1 before:bg-border-subtle after:h-px after:flex-1 after:bg-border-subtle">
            <span>or</span>
          </div>
          <Button
            className="w-full"
            disabled={busy || !supportsPasskeys}
            icon={Fingerprint}
            onClick={signInWithPasskey}
            title={supportsPasskeys ? 'Sign in with a saved passkey' : 'Passkeys are not supported in this browser'}
            variant="secondary"
          >
            Sign in with a passkey
          </Button>
        </>
      )}
      <p className="mt-8 text-center text-small text-text-secondary">
        {register ? 'Already have an account?' : 'New to ThinqBridge?'}{' '}
        <Link className="font-medium hover:underline" to={register ? '/login' : '/register'}>
          {register ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </section>
  )
}
