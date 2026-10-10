import type { FormEvent } from 'react'

import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'

import type { VerificationState } from '../types'

import { authClient, authErrorMessage } from '../../auth'
import { Button, Feedback, PageHeading, TextField } from '../../components/ui'

export default function VerifyPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as null | VerificationState
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cooldown, setCooldown] = useState(60)

  useEffect(() => {
    const interval = window.setInterval(() => setCooldown((current) => Math.max(0, current - 1)), 1000)
    return () => window.clearInterval(interval)
  }, [])

  if (!state?.email) return <Navigate replace to="/login" />
  const verification = state

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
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
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  async function resendCode() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: verification.email, type: 'sign-in' })
      if (result.error) {
        setError(result.error.message ?? 'We could not resend your code.')
        return
      }
      setCooldown(60)
      setCode('')
      setNotice('A new code has been sent.')
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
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
      <form className="grid gap-6" onSubmit={verifyCode}>
        <TextField
          autoComplete="one-time-code"
          className="h-16 text-center text-heading-md tabular-nums"
          disabled={busy}
          inputMode="numeric"
          label="Verification code"
          maxLength={6}
          minLength={6}
          name="code"
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          pattern="[0-9]{6}"
          placeholder="000000"
          required
          value={code}
        />
        {error && <Feedback>{error}</Feedback>}
        {notice && <Feedback variant="success">{notice}</Feedback>}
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