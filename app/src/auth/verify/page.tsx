import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'

import type { VerificationState } from '../types'

import { authClient } from '../../auth'
import { Button, PageHeading, TextField } from '../../components/ui'
import { runAsyncAction } from '../../utils/async'
import { sendLoginCode } from '../../utils/auth'
import { notificationFeedback } from '../../utils/notifications'

type VerificationForm = { code: string }

export default function VerifyPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as null | VerificationState
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    setValue
  } = useForm<VerificationForm>({ defaultValues: { code: '' } })
  const code = useWatch({ control, name: 'code' })
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const [cooldown, setCooldown] = useState(60)

  useEffect(() => {
    const interval = window.setInterval(() => setCooldown((current) => Math.max(0, current - 1)), 1000)
    return () => window.clearInterval(interval)
  }, [])

  if (!state?.email) return <Navigate replace to="/login" />
  const verification = state

  async function verifyCode({ code }: VerificationForm) {
    await runAsyncAction(
      async () => {
        const result = await authClient.signIn.emailOtp({
          email: verification.email,
          otp: code,
          ...(verification.register
            ? {
                firstName: verification.firstName,
                lastName: verification.lastName,
                name: `${verification.firstName} ${verification.lastName}`
              }
            : {})
        })
        if (result.error) {
          setError(result.error.message ?? 'That code is invalid or expired.')
          return
        }
        navigate('/dashboard', { replace: true })
      },
      { setBusy, setError, setNotice }
    )
  }

  async function resendCode() {
    await runAsyncAction(
      async () => {
        const result = await sendLoginCode(verification.email)
        if (result.error) {
          setError(result.error.message ?? 'We could not resend your code.')
          return
        }
        setCooldown(60)
        setValue('code', '')
        setNotice('A new code has been sent.', `A six-digit sign-in code was sent to ${verification.email}.`)
      },
      { setBusy, setError, setNotice }
    )
  }

  return (
    <section aria-labelledby="verify-title" className="w-full max-w-[420px] motion-safe:animate-enter">
      <Link
        className="mb-8 inline-flex items-center gap-2 text-small hover:underline"
        to={verification.register ? '/register' : '/login'}
      >
        <ArrowLeft size={16} /> Back
      </Link>
      <PageHeading className="mb-10" id="verify-title" title="Enter your code">
        <p>
          Code sent to <strong className="font-medium text-text-primary">{verification.email}</strong>
        </p>
      </PageHeading>
      <form className="grid gap-6" onSubmit={handleSubmit(verifyCode)}>
        <TextField
          autoComplete="one-time-code"
          className="h-16 text-center text-heading-md tabular-nums"
          description="Enter the six-digit code from your email."
          disabled={busy}
          error={errors.code?.message}
          inputMode="numeric"
          label="Verification code"
          maxLength={6}
          minLength={6}
          pattern="[0-9]{6}"
          placeholder="000000"
          {...register('code', {
            pattern: { message: 'Enter the six-digit code from your email.', value: /^\d{6}$/ },
            required: 'Enter your verification code.'
          })}
          onChange={(event) =>
            setValue('code', event.target.value.replace(/\D/g, '').slice(0, 6), { shouldValidate: true })
          }
          value={code}
        />
        <Button disabled={code.length !== 6} icon={ArrowRight} loading={busy} type="submit">
          Verify and sign in
        </Button>
      </form>
      <Button
        className="mx-auto mt-5 flex min-w-48 text-small"
        disabled={busy || cooldown > 0}
        onClick={resendCode}
        variant="ghost"
      >
        {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
      </Button>
    </section>
  )
}
