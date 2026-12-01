'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Tip } from '@billnote/ui'
import { AuthLayout } from '../../components/auth-layout'
import { api } from '../../lib/api'
import { setAccessToken } from '../../lib/session'

type Mode = 'password' | 'sms'
type Step = 'form' | 'otp'

export default function LoginPage() {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('password')
  const [step, setStep] = useState<Step>('form')
  const [identifier, setIdentifier] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function sendSmsOtp() {
    setLoading(true)
    setError(null)
    setDevCode(null)
    const result = await api<{ sent: boolean; delivered?: boolean; devCode?: string }>(
      '/api/v1/auth/otp/request',
      {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), purpose: 'login' }),
      },
    )
    setLoading(false)
    if (result.error) {
      setError(result.error.message ?? 'Could not send OTP. Try again.')
      return
    }
    if (result.data?.devCode) setDevCode(result.data.devCode)
    if (result.data && result.data.delivered === false && !result.data.devCode) {
      setError('OTP created, but SMS is not configured (set SMS_PROVIDER=msg91).')
    }
    setStep('otp')
  }

  async function verifySmsOtp() {
    setLoading(true)
    setError(null)
    const result = await api<{ accessToken: string }>('/api/v1/auth/otp/verify-login', {
      method: 'POST',
      body: JSON.stringify({ phone: phone.trim(), code: otp.trim(), platform: 'web' }),
    })
    setLoading(false)
    if (result.error || !result.data) {
      setError(result.error?.message ?? 'That OTP is incorrect.')
      return
    }
    setAccessToken(result.data.accessToken)
    router.push('/app')
  }

  return (
    <AuthLayout
      title="Log in to your shop"
      subtitle="Password login, or SMS OTP on your mobile."
      footer={
        <p className="bn-muted-link">
          New here? <Link href="/signup">Create an account</Link>
        </p>
      }
    >
      <div className="bn-auth-tabs" role="tablist" aria-label="Login method">
        <button
          type="button"
          role="tab"
          className={`bn-auth-tab${mode === 'password' ? ' is-active' : ''}`}
          aria-selected={mode === 'password'}
          onClick={() => {
            setMode('password')
            setStep('form')
            setError(null)
          }}
        >
          Password
        </button>
        <button
          type="button"
          role="tab"
          className={`bn-auth-tab${mode === 'sms' ? ' is-active' : ''}`}
          aria-selected={mode === 'sms'}
          onClick={() => {
            setMode('sms')
            setStep('form')
            setError(null)
          }}
        >
          SMS OTP
        </button>
      </div>

      {mode === 'password' ? (
        <form
          className="bn-stack"
          onSubmit={async (event) => {
            event.preventDefault()
            setLoading(true)
            setError(null)
            const result = await api<{ accessToken: string }>('/api/v1/auth/login', {
              method: 'POST',
              body: JSON.stringify({ identifier, password, platform: 'web' }),
            })
            setLoading(false)
            if (result.error || !result.data) {
              setError(result.error?.message ?? 'Could not log in. Check your details and try again.')
              return
            }
            setAccessToken(result.data.accessToken)
            router.push('/app')
          }}
        >
          <Tip id="field.loginId">
            <label className="bn-field">
              <span>Email or phone</span>
              <input
                className="bn-input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                placeholder="you@shop.com or 98765…"
                required
              />
            </label>
          </Tip>

          <label className="bn-field">
            <span>Password</span>
            <input
              className="bn-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {error ? <p className="bn-alert bn-alert-error">{error}</p> : null}

          <button className="bn-btn bn-btn-primary bn-btn-block" type="submit" disabled={loading}>
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      ) : null}

      {mode === 'sms' && step === 'form' ? (
        <form
          className="bn-stack"
          onSubmit={async (event) => {
            event.preventDefault()
            await sendSmsOtp()
          }}
        >
          <label className="bn-field">
            <span>Mobile number</span>
            <input
              className="bn-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="tel"
              placeholder="9876543210"
              required
            />
            <p className="bn-field-hint">Indian mobile. We will SMS a 6-digit code.</p>
          </label>

          {error ? <p className="bn-alert bn-alert-error">{error}</p> : null}

          <button className="bn-btn bn-btn-primary bn-btn-block" type="submit" disabled={loading}>
            {loading ? 'Sending SMS…' : 'Send SMS OTP'}
          </button>
        </form>
      ) : null}

      {mode === 'sms' && step === 'otp' ? (
        <form
          className="bn-stack"
          onSubmit={async (event) => {
            event.preventDefault()
            await verifySmsOtp()
          }}
        >
          <p className="bn-field-hint" style={{ marginTop: 0 }}>
            Code sent to <strong>{phone.trim()}</strong>
          </p>
          {devCode ? (
            <p className="bn-alert">
              Dev OTP: <strong>{devCode}</strong>
            </p>
          ) : null}
          <label className="bn-field">
            <span>Enter OTP</span>
            <input
              className="bn-input"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              required
              minLength={6}
              maxLength={6}
            />
          </label>

          {error ? <p className="bn-alert bn-alert-error">{error}</p> : null}

          <button className="bn-btn bn-btn-primary bn-btn-block" type="submit" disabled={loading}>
            {loading ? 'Verifying…' : 'Verify & log in'}
          </button>
          <button
            className="bn-btn bn-btn-block"
            type="button"
            disabled={loading}
            onClick={() => void sendSmsOtp()}
          >
            Resend SMS
          </button>
          <button
            className="bn-btn bn-btn-block"
            type="button"
            disabled={loading}
            onClick={() => {
              setStep('form')
              setOtp('')
              setError(null)
            }}
          >
            Change number
          </button>
        </form>
      ) : null}
    </AuthLayout>
  )
}
