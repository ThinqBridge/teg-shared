import { ArrowRight, Fingerprint, Mail } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'

import type { VerificationState } from '../types'

import { authClient } from '../../auth'
import { Button, FieldHelp, FormLabel, PageHeading, TextField } from '../../components/ui'
import { runAsyncAction } from '../../utils/async'
import { isPasskeySupported, sendLoginCode } from '../../utils/auth'
import { notificationFeedback } from '../../utils/notifications'

type AuthForm = { email: string; firstName: string; lastName: string }

export default function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate()
  const {
    formState: { errors },
    handleSubmit,
    register: registerField
  } = useForm<AuthForm>({ defaultValues: { email: '', firstName: '', lastName: '' } })
  const nameError = errors.firstName || errors.lastName
  const [busy, setBusy] = useState(false)
  const { setError } = notificationFeedback
  const supportsPasskeys = isPasskeySupported()

  async function sendCode(values: AuthForm) {
    await runAsyncAction(
      async () => {
        const normalizedEmail = values.email.trim().toLowerCase()
        const result = await sendLoginCode(normalizedEmail)
        if (result.error) {
          setError(result.error.message ?? 'We could not send your code.')
          return
        }
        const state: VerificationState = {
          email: normalizedEmail,
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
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
      <form className="grid gap-6" onSubmit={handleSubmit(sendCode)}>
        {register && (
          <fieldset className="grid min-w-0 gap-2">
            <FormLabel required>Full name</FormLabel>
            <div
              className={`grid grid-cols-2 overflow-hidden rounded-control border bg-background-elevated transition-[border-color,box-shadow] focus-within:ring-3 ${nameError ? 'border-danger focus-within:ring-danger/15' : 'border-border focus-within:border-link focus-within:ring-link/15'}`}
            >
              <input
                aria-describedby="full-name-help"
                aria-invalid={Boolean(nameError)}
                aria-label="First name"
                autoComplete="given-name"
                className="h-13 min-w-0 bg-transparent px-4 text-body text-text-primary outline-none placeholder:text-text-tertiary disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy}
                maxLength={80}
                placeholder="First name"
                {...registerField('firstName', {
                  maxLength: { message: 'Name must be 80 characters or fewer.', value: 80 },
                  required: 'Enter your first and last name.'
                })}
              />
              <input
                aria-describedby="full-name-help"
                aria-invalid={Boolean(nameError)}
                aria-label="Last name"
                autoComplete="family-name"
                className="h-13 min-w-0 border-l border-border bg-transparent px-4 text-body text-text-primary outline-none placeholder:text-text-tertiary disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy}
                maxLength={80}
                placeholder="Last name"
                {...registerField('lastName', {
                  maxLength: { message: 'Name must be 80 characters or fewer.', value: 80 },
                  required: 'Enter your first and last name.'
                })}
              />
            </div>
            <FieldHelp
              description="Use your first and last name as they appear on your account."
              error={nameError ? 'Enter your first and last name.' : undefined}
              id="full-name-help"
            />
          </fieldset>
        )}
        <TextField
          autoComplete="username webauthn"
          description="We'll send a six-digit sign-in code to this address."
          disabled={busy}
          error={errors.email?.message}
          label="Email address"
          placeholder="you@company.com"
          type="email"
          {...registerField('email', {
            pattern: { message: 'Enter a valid email address.', value: /^\S+@\S+\.\S+$/ },
            required: 'Enter your email address.'
          })}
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
