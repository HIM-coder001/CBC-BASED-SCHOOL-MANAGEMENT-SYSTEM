import { useState } from 'react'
import { useNavigate, Link, Navigate } from 'react-router-dom'
import { useAuthStore } from '../store'
import { authAPI } from '../api'
import { EduLinkLogoWhite } from '../components/EduLinkLogo'
import EduLinkLogo from '../components/EduLinkLogo'
import {
  Loader2, Eye, EyeOff, ArrowLeft, ArrowRight, Mail, Lock,
  AlertCircle, ShieldCheck, CheckCircle2, Sparkles,
} from 'lucide-react'

const HIGHLIGHTS = [
  'KJSEA EE1–BE2 markbooks, report cards and exports',
  'Termly fees, invoices and M-Pesa reconciliation',
  'Purpose-built portals for admins, teachers, learners and parents',
]

const STATS = [
  { value: '100%', label: 'CBC aligned' },
  { value: '4', label: 'Role portals' },
  { value: '25+', label: 'School modules' },
  { value: 'M-Pesa', label: 'Fee ready' },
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
    <div className="min-h-[100dvh] overflow-x-hidden bg-surface-50 lg:grid lg:grid-cols-2 xl:grid-cols-[1.05fr_0.95fr]">
      {/* Left brand panel */}
      <aside className="relative hidden overflow-hidden bg-sidebar text-white lg:flex lg:min-h-[100dvh] lg:flex-col lg:justify-between lg:p-10 xl:p-14 2xl:p-16">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 12% 10%, rgba(56,189,248,0.18), transparent 34%), radial-gradient(circle at 88% 82%, rgba(37,99,235,0.36), transparent 42%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'linear-gradient(to bottom, black, transparent 85%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black, transparent 85%)',
          }}
        />
        <div className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-10 h-80 w-80 rounded-full bg-brand-500/20 blur-3xl" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <EduLinkLogoWhite size={36} />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 backdrop-blur">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
            Secure school workspace
          </span>
        </div>

        <div className="relative z-10 my-8 max-w-xl xl:my-10">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            Built for Kenya&apos;s CBC curriculum
          </div>

          <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-white xl:text-5xl 2xl:text-[3.35rem]">
            Everything your school needs,{' '}
            <span className="text-sky-300">in one place.</span>
          </h1>

          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300 xl:text-lg">
            Run CBC assessments, report cards, fees, attendance and communication from one secure workspace built for Kenyan schools.
          </p>

          <ul className="mt-7 space-y-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm leading-relaxed text-slate-300 xl:text-[15px]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <dl className="mt-9 grid grid-cols-2 gap-3 xl:gap-4">
            {STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 backdrop-blur-sm"
              >
                <dt className="text-xl font-bold tracking-tight text-sky-300 xl:text-2xl">{stat.value}</dt>
                <dd className="mt-0.5 text-xs font-medium text-slate-400 xl:text-sm">{stat.label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} EDU LINK. Built for Kenyan schools.</p>
          <Link
            to="/landing"
            className="inline-flex items-center gap-1.5 rounded-md font-medium text-slate-300 transition-colors hover:text-white focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-2 focus:ring-offset-sidebar"
          >
            Explore platform
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>

      {/* Sign-in panel */}
      <main className="relative flex min-h-[100dvh] flex-col overflow-hidden lg:min-h-0">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-200/35 blur-3xl" />
          <div className="absolute -bottom-28 -left-24 h-80 w-80 rounded-full bg-sky-200/35 blur-3xl" />
        </div>

        <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 pb-2 pt-5 sm:px-8 sm:pt-6 lg:px-10">
          <Link to="/landing" className="rounded-xl lg:hidden" aria-label="EDU LINK home">
            <EduLinkLogo size={32} />
          </Link>
          <div className="hidden items-center gap-2 text-sm font-medium text-slate-500 lg:flex">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            Private to your school
          </div>
          <Link
            to="/landing"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-slate-500 transition-colors hover:bg-white hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="sm:hidden">Back</span>
            <span className="hidden sm:inline">Back to home</span>
          </Link>
        </header>

        <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-5 sm:px-6 sm:py-10 lg:px-10">
          <div className="w-full max-w-[440px] sm:max-w-[460px]">
            <div className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.3)] backdrop-blur sm:p-8">
              <div className="mb-6 sm:mb-7">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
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
                      className="min-h-[48px] w-full rounded-xl border border-surface-200 bg-white py-3 pl-11 pr-3.5 text-[15px] text-slate-800 placeholder-slate-400 transition-all duration-150 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-slate-50"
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
                      className="min-h-[48px] w-full rounded-xl border border-surface-200 bg-white py-3 pl-11 pr-12 text-[15px] text-slate-800 placeholder-slate-400 transition-all duration-150 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-slate-50"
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
                  className="group flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-lg shadow-brand-600/20 transition-all duration-150 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 sm:text-[15px]"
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

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-2 text-xs font-medium text-slate-400">
              {TRUST_ITEMS.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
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
