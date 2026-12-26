import { useState } from 'react'
import { useNavigate, Link, Navigate } from 'react-router-dom'
import { useAuthStore } from '../store'
import { authAPI } from '../api'
import EduLinkLogo from '../components/EduLinkLogo'
import {
  Loader2, Eye, EyeOff, AlertCircle, Shield, GraduationCap, BookOpen, Users,
} from 'lucide-react'

const INPUT_CLASS = 'min-h-[46px] w-full rounded-lg border border-slate-300 bg-white px-3 text-[15px] text-slate-900 placeholder-slate-400 transition-colors duration-150 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:bg-slate-50'

const ROLES = [
  { Icon: Shield, name: 'Administrator', desc: 'Staff, learners, fees, classes, reports and school settings.' },
  { Icon: GraduationCap, name: 'Teacher', desc: 'Attendance, CBC assessments, assignments and report remarks.' },
  { Icon: BookOpen, name: 'Learner', desc: 'Timetable, assignments and personal assessment results.' },
  { Icon: Users, name: 'Parent', desc: 'Fee statements, M-Pesa payments, attendance and report cards.' },
]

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
    <div className="flex min-h-[100dvh] flex-col bg-slate-50">
      <header className="shrink-0 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/landing"
            aria-label="EDU LINK home"
            className="rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
          >
            <EduLinkLogo size={28} />
          </Link>
          <Link
            to="/landing"
            className="rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="flex flex-1 justify-center px-4 py-10 sm:px-6 sm:py-16 lg:items-center">
          <div className="w-full max-w-[400px]">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                Sign in
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Sign in to your school workspace.
              </p>

              {error && (
                <div
                  id="login-error"
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words">{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={loading}>
                <div className="space-y-1.5">
                  <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
                    Email address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (error) setError('')
                    }}
                    placeholder="you@school.ac.ke"
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    disabled={loading}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'login-error' : undefined}
                    className={INPUT_CLASS}
                  />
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
                      className={`${INPUT_CLASS} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((visible) => !visible)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                      aria-pressed={showPw}
                      className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{loading ? 'Signing in…' : 'Sign in'}</span>
                </button>
              </form>

              <p className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
                New school?{' '}
                <Link
                  to="/register"
                  className="font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
                >
                  Create an account
                </Link>
              </p>
            </div>

            <p className="mt-4 text-center text-xs text-slate-400">
              © {new Date().getFullYear()} EDU LINK
            </p>
          </div>
        </div>

        <aside className="hidden bg-[#0f172a] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-12">
          <div>
            <h2 className="text-lg font-semibold text-white">
              One sign-in for the whole school
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Administrators, teachers, learners and parents all sign in here. Your role decides what you see after signing in.
            </p>

            <ul className="mt-8">
              {ROLES.map(({ Icon, name, desc }) => (
                <li key={name} className="flex gap-3 border-b border-white/10 py-3.5 last:border-b-0">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-white">{name}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-slate-400">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs leading-relaxed text-slate-400">
            Need an account? Your school administrator sets up access for staff, learners and parents.
          </p>
        </aside>
      </main>
    </div>
  )
}
