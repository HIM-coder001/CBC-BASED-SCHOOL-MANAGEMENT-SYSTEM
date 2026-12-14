import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { authAPI } from '../api'
import EduLinkLogo, { EduLinkLogoWhite } from '../components/EduLinkLogo'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, MailCheck, RefreshCw } from 'lucide-react'

export default function ForgotPassword() {
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email ?? '')
  const [step, setStep] = useState('request')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const normalizedEmail = email.trim()

  const handleRequest = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (!normalizedEmail) {
      setError('Enter your email address.')
      return
    }
    setLoading(true)
    try {
      await authAPI.forgotPassword(normalizedEmail)
      setEmail(normalizedEmail)
      setStep('verify')
      setCooldown(60)
      setCode('')
      setPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send reset code. Please try again later.')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')

    const nextCode = code.trim()
    if (!/^\d{6}$/.test(nextCode)) {
      setError('Enter the 6-digit code sent to your email.')
      return
    }
    const nextPassword = password.trim()
    if (!nextPassword) {
      setError('Password is required.')
      return
    }
    if (nextPassword.length < 10) {
      setError('Password must be at least 10 characters.')
      return
    }
    if (nextPassword !== confirmPassword.trim()) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      await authAPI.resetPassword(normalizedEmail, nextCode, nextPassword)
      setStep('done')
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reset password. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || resending) return
    setError('')
    setInfo('')
    setResending(true)
    try {
      await authAPI.forgotPassword(normalizedEmail)
      setCooldown(60)
      setCode('')
      setInfo('A new 6-digit code has been sent to your email.')
    } catch (err) {
      setError(err.response?.data?.message || 'Could not resend the code. Please try again later.')
    } finally {
      setResending(false)
    }
  }

  const handleChangeEmail = () => {
    setStep('request')
    setEmail('')
    setCode('')
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    setError('')
    setInfo('')
    setCooldown(0)
  }

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 bg-sidebar flex-col justify-between p-12">
        <EduLinkLogoWhite size={36} />
        <div>
          <h1 className="text-4xl font-bold text-white leading-tight mb-4">
            Forgot your<br />password?
          </h1>
          <p className="text-slate-400 text-lg leading-relaxed">
            Enter the email linked to your account and we&apos;ll send you a 6-digit code to set a new password.
          </p>
        </div>
        <p className="text-slate-500 text-sm">© {new Date().getFullYear()} EDU LINK. Built for Kenyan schools.</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 bg-surface-50">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-8 lg:hidden">
            <EduLinkLogo size={30} />
            <Link to="/login" className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-600 transition-colors">
              <ArrowLeft className="w-4 h-4" />Back to sign in
            </Link>
          </div>

          {step === 'done' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">Password updated</h2>
              <p className="text-sm text-slate-500 mt-2">
                Your password has been reset. You can now sign in with your new password.
              </p>
              <Link to="/login" className="btn-primary w-full justify-center mt-6">
                Back to sign in
              </Link>
            </div>
          )}

          {step === 'request' && (
            <>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-slate-900">Reset your password</h2>
                <p className="text-slate-500 mt-1 text-sm">Enter the email linked to your account.</p>
              </div>

              {error && (
                <div className="mb-5 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                  <span className="w-4 h-4 shrink-0">⚠</span>
                  {error}
                </div>
              )}

              <form onSubmit={handleRequest} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Email address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@school.com"
                    required
                    autoFocus
                    className="input-field"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full py-2.5 mt-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  {loading ? 'Sending code…' : 'Send reset code'}
                </button>
              </form>

              <p className="mt-5 text-center text-sm text-slate-500">
                Remembered it? <Link to="/login" className="text-brand-600 font-medium hover:underline">Back to sign in</Link>
              </p>
            </>
          )}

          {step === 'verify' && (
            <>
              <div className="mb-6">
                <div className="w-12 h-12 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
                  <MailCheck className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900">Enter your reset code</h2>
                <p className="text-slate-500 mt-1 text-sm">
                  We sent a 6-digit code to <span className="font-medium text-slate-700">{normalizedEmail}</span>. It expires in 15 minutes.
                </p>
              </div>

              {error && (
                <div className="mb-5 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                  <span className="w-4 h-4 shrink-0">⚠</span>
                  {error}
                </div>
              )}
              {info && (
                <div className="mb-5 flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-xl px-4 py-3">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {info}
                </div>
              )}

              <form onSubmit={handleReset} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">6-digit code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{6}"
                    maxLength={6}
                    value={code}
                    onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    required
                    autoFocus
                    className="input-field text-center text-2xl font-bold tracking-[0.5em]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">New password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      required
                      className="input-field pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">At least 10 characters.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Confirm new password</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      required
                      className="input-field pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((value) => !value)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full py-2.5 mt-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  {loading ? 'Updating password…' : 'Reset password'}
                </button>
              </form>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || resending}
                  className="inline-flex items-center gap-1.5 font-medium text-brand-600 hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                  {resending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
                <button
                  type="button"
                  onClick={handleChangeEmail}
                  className="text-slate-500 hover:text-slate-700"
                >
                  Use a different email
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
