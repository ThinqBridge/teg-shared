import type { FormEvent } from 'react'

import { ArrowLeft, ArrowRight, Fingerprint, LoaderCircle, Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'

import { authClient, authErrorMessage } from './auth'

interface VerificationState {
  email: string
  firstName: string
  lastName: string
  register: boolean
}

export function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const supportsPasskeys = typeof window.PublicKeyCredential !== 'undefined'

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (register && (!firstName.trim() || !lastName.trim())) {
      setError('Enter your first and last name.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const normalizedEmail = email.trim().toLowerCase()
      const result = await authClient.emailOtp.sendVerificationOtp({ email: normalizedEmail, type: 'sign-in' })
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
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  async function signInWithPasskey() {
    setBusy(true)
    setError('')
    try {
      const result = await authClient.signIn.passkey()
      if (result.error) {
        setError(result.error.message ?? 'Passkey sign-in was canceled or unavailable.')
        return
      }
      navigate('/dashboard', { replace: true })
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="auth-title" className="auth-form">
      <p className="eyebrow">YOUR WORKSPACE</p>
      <h1 id="auth-title">{register ? 'Create your account' : 'Welcome back'}</h1>
      <form onSubmit={sendCode}>
        {register && (
          <div className="name-fields">
            <label>
              First name
              <input
                autoComplete="given-name"
                disabled={busy}
                maxLength={80}
                name="firstName"
                onChange={(event) => setFirstName(event.target.value)}
                required
                value={firstName}
              />
            </label>
            <label>
              Last name
              <input
                autoComplete="family-name"
                disabled={busy}
                maxLength={80}
                name="lastName"
                onChange={(event) => setLastName(event.target.value)}
                required
                value={lastName}
              />
            </label>
          </div>
        )}
        <label>
          Email address
          <input
            autoComplete="username webauthn"
            disabled={busy}
            name="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            required
            type="email"
            value={email}
          />
        </label>
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary" disabled={busy} type="submit">
          {busy ? <LoaderCircle className="spin" size={18} /> : <Mail size={18} />} Send login code{' '}
          <ArrowRight size={18} />
        </button>
      </form>
      {!register && (
        <>
          <div className="divider">
            <span>or</span>
          </div>
          <button
            className="button secondary"
            disabled={busy || !supportsPasskeys}
            onClick={signInWithPasskey}
            title={supportsPasskeys ? 'Sign in with a saved passkey' : 'Passkeys are not supported in this browser'}
            type="button"
          >
            <Fingerprint size={20} /> Sign in with a passkey
          </button>
        </>
      )}
      <p className="auth-switch">
        {register ? 'Already have an account?' : 'New to TEG?'}{' '}
        <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link>
      </p>
    </section>
  )
}

export function VerifyPage() {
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
    <section aria-labelledby="verify-title" className="auth-form">
      <Link className="back-link" to={verification.register ? '/register' : '/login'}>
        <ArrowLeft size={16} /> Back
      </Link>
      <p className="eyebrow">CHECK YOUR INBOX</p>
      <h1 id="verify-title">Enter your code</h1>
      <p className="muted email-recipient">
        Code sent to <strong>{verification.email}</strong>
      </p>
      <form onSubmit={verifyCode}>
        <label>
          Verification code
          <input
            autoComplete="one-time-code"
            className="code-input"
            disabled={busy}
            inputMode="numeric"
            maxLength={6}
            minLength={6}
            name="code"
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            pattern="[0-9]{6}"
            placeholder="000000"
            required
            value={code}
          />
        </label>
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="feedback success" role="status">
            {notice}
          </p>
        )}
        <button className="button primary" disabled={busy || code.length !== 6} type="submit">
          {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={18} />} Verify and sign in
        </button>
      </form>
      <button className="text-button resend" disabled={busy || cooldown > 0} onClick={resendCode} type="button">
        {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
      </button>
    </section>
  )
}
