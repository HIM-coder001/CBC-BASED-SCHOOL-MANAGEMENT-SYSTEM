import { useState } from 'react'
import { useNavigate, Link, Navigate } from 'react-router-dom'
import { useAuthStore } from '../store'
import { authAPI } from '../api'
import { EduLinkLogoWhite } from '../components/EduLinkLogo'
import EduLinkLogo from '../components/EduLinkLogo'
import {
  Loader2, Eye, EyeOff, ArrowLeft, ArrowRight, Mail, Lock,
  AlertCircle, ShieldCheck, CheckCircle,
} from 'lucide-react'

const HIGHLIGHTS = [
  { n: '01', text: 'KJSEA EE1–BE2 markbooks, report cards and exports' },
  { n: '02', text: 'Termly fees, invoices and M-Pesa reconciliation' },
  { n: '03', text: 'Portals for admins, teachers, learners and parents' },
]

const TRUST_ITEMS = ['CBC aligned', 'M-Pesa ready', 'NEMIS export']

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { login, isAuthenticated, checkingAuth } = useAuthStore()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data } = await authAPI.login(email, password)
      login(data.data.user, data.data.token)
      navigate('/')
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email or password.')
    } finally {
      setLoading(false)
    }
  }

  if (!checkingAuth && isAuthenticated) return <Navigate to="/" replace />

  return (
    <div
      className="min-h-[100dvh] overflow-x-hidden bg-slate-50 lg:grid lg:grid-cols-2 xl:grid-cols-[1.05fr_0.95fr]"
      style={{ backgroundImage: 'linear-gradient(135deg, #f0f4ff 0%, #fafbff 50%, #f5f0ff 100%)' }}
    >
      {/* Brand panel */}
      <aside
        className="relative hidden overflow-hidden text-white lg:flex lg:min-h-[100dvh] lg:flex-col lg:justify-between lg:p-10 xl:p-14 2xl:p-16"
        style={{ backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f172a 100%)' }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          aria-hidden="true"
          style={{
            backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <EduLinkLogoWhite size={36} />
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/20 px-3 py-1.5 text-xs font-medium text-brand-200">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-300" />
            School management workspace
          </span>
        </div>

        <div className="relative z-10 my-10 max-w-xl">
          <span className="mb-6 block h-px w-10 bg-brand-500" aria-hidden="true" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-300">
            Built for Kenya&apos;s CBC curriculum
          </p>

          <h1
            className="mt-4 text-4xl font-normal leading-[1.14] tracking-tight text-white xl:text-[2.9rem] 2xl:text-[3.2rem]"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            Everything your school needs, in one place.
          </h1>

          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-slate-300 xl:text-base">
            Run CBC assessments, report cards, fees, attendance and communication from one secure workspace built for Kenyan schools.
          </p>

          <ul className="mt-10 max-w-lg border-t border-white/10">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item.n}
                className="flex items-baseline gap-5 border-b border-white/10 py-3.5 text-sm leading-relaxed text-slate-200"
              >
                <span className="font-mono text-[11px] tracking-wider text-brand-300">{item.n}</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} EDU LINK. Built for Kenyan schools.</p>
          <Link
            to="/landing"
            className="inline-flex items-center gap-1.5 rounded-md font-medium text-brand-300 transition-colors hover:text-white focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 focus:ring-offset-[#0f172a]"
          >
            Explore platform
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>

      {/* Sign-in panel */}
      <main className="relative flex min-h-[100dvh] flex-col lg:min-h-0">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 pb-2 pt-5 sm:px-8 sm:pt-6 lg:px-10">
          <Link to="/landing" className="rounded-xl lg:hidden" aria-label="EDU LINK home">
            <EduLinkLogo size={32} />
          </Link>
          <div className="hidden items-center gap-2 text-sm font-medium text-slate-500 lg:flex">
            <ShieldCheck className="h-4 w-4 text-brand-500" />
            Private to your school
          </div>
          <Link
            to="/landing"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-white hover:text-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="sm:hidden">Back</span>
            <span className="hidden sm:inline">Back to home</span>
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
          <div className="w-full max-w-[440px] sm:max-w-[460px]">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_20px_50px_-24px_rgba(30,58,138,0.25)] sm:p-8">
              <div className="mb-6 sm:mb-7">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[1.7rem]">
                  Welcome back
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500 sm:text-[15px]">
                  Sign in to continue to your school workspace.
                </p>
              </div>

              {error && (
                <div
                  id="login-error"
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words">{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5" aria-busy={loading}>
                <div className="space-y-1.5">
                  <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        if (error) setError('')
                      }}
                      placeholder="you@school.com"
                      autoComplete="email"
                      inputMode="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      disabled={loading}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? 'login-error' : undefined}
                      className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-3.5 text-[15px] text-slate-800 placeholder-slate-400 transition-colors duration-150 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-slate-50"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      state={{ email: email.trim() }}
                      className="rounded text-sm font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value)
                        if (error) setError('')
                      }}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                      disabled={loading}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? 'login-error' : undefined}
                      className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-12 text-[15px] text-slate-800 placeholder-slate-400 transition-colors duration-150 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-slate-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((visible) => !visible)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                      aria-pressed={showPw}
                      className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="group flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-lg shadow-brand-200 transition-colors duration-150 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 sm:text-[15px]"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{loading ? 'Signing in…' : 'Sign in'}</span>
                  {!loading && (
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  )}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-100 pt-5 text-center">
                <p className="text-sm text-slate-500">
                  New to EDU LINK?{' '}
                  <Link
                    to="/register"
                    className="font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
                  >
                    Create your school
                  </Link>
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-2 text-xs font-medium text-slate-500">
              {TRUST_ITEMS.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle className="h-3.5 w-3.5 shrink-0 text-brand-500" />
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
