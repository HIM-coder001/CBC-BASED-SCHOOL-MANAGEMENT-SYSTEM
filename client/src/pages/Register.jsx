import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authAPI } from '../api'
import { useAuthStore } from '../store'
import EduLinkLogo from '../components/EduLinkLogo'
import {
  AlertCircle, Check, ChevronDown, Eye, EyeOff, Loader2,
} from 'lucide-react'

const EMPTY_FORM = {
  schoolName: '',
  subdomain: '',
  county: '',
  schoolPhone: '',
  schoolEmail: '',
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
}

const PLAN_OPTIONS = [
  {
    code: 'MSINGI',
    name: 'Msingi',
    price: 12000,
    tagline: 'Core CBC operations for smaller schools',
    capLabel: 'Up to 250 learners',
  },
  {
    code: 'SHULE',
    name: 'Shule',
    price: 28000,
    tagline: 'Full operations for growing schools',
    capLabel: 'Up to 800 learners',
  },
  {
    code: 'TAASISI',
    name: 'Taasisi',
    price: 55000,
    tagline: 'Multi-campus groups and large institutions',
    capLabel: '800+ learners / multi-campus',
  },
]

const KENYAN_COUNTIES = [
  'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa',
  'Homa Bay', 'Isiolo', 'Kajiado', 'Kakamega', 'Kericho', 'Kiambu', 'Kilifi',
  'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale', 'Laikipia', 'Lamu', 'Machakos',
  'Makueni', 'Mandera', 'Marsabit', 'Meru', 'Migori', 'Mombasa', "Murang'a", 'Nairobi',
  'Nakuru', 'Nandi', 'Narok', 'Nyamira', 'Nyandarua', 'Nyeri', 'Samburu', 'Siaya',
  'Taita Taveta', 'Tana River', 'Tharaka-Nithi', 'Trans Nzoia', 'Turkana',
  'Uasin Gishu', 'Vihiga', 'Wajir', 'West Pokot',
]

const INPUT_CLASS = 'min-h-[46px] w-full rounded-lg border border-slate-300 bg-white px-3 text-[15px] text-slate-900 placeholder-slate-400 transition-colors duration-150 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20'

const money = (value) => `KES ${Number(value).toLocaleString('en-KE')}`

function SectionHeading({ id, title, description }) {
  return (
    <div>
      <h2 id={id} className="text-[15px] font-semibold text-slate-900">{title}</h2>
      {description && (
        <p className="mt-0.5 text-sm leading-relaxed text-slate-500">{description}</p>
      )}
    </div>
  )
}

export default function Register() {
  const [searchParams] = useSearchParams()
  const requestedPlan = String(searchParams.get('plan') ?? '').toUpperCase()
  const [planCode, setPlanCode] = useState(() => (
    PLAN_OPTIONS.some((plan) => plan.code === requestedPlan) ? requestedPlan : 'SHULE'
  ))
  const [form, setForm] = useState(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const errorRef = useRef(null)
  const { login } = useAuthStore()
  const navigate = useNavigate()

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  const clearError = () => {
    if (error) setError('')
  }

  const update = (field) => (event) => {
    const value = event.target.value
    setForm((current) => ({ ...current, [field]: value }))
    clearError()
  }

  const updateSchoolName = (event) => {
    const schoolName = event.target.value
    setForm((current) => ({
      ...current,
      schoolName,
      subdomain: schoolName
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 63),
    }))
    clearError()
  }

  const updateSubdomain = (event) => {
    const subdomain = event.target.value
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-{2,}/g, '-')
      .slice(0, 63)
    setForm((current) => ({ ...current, subdomain }))
    clearError()
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms and Privacy Policy.')
      return
    }

    setLoading(true)
    try {
      const { data } = await authAPI.registerSchool({
        schoolName: form.schoolName,
        subdomain: form.subdomain,
        county: form.county,
        schoolPhone: form.schoolPhone || undefined,
        schoolEmail: form.schoolEmail || undefined,
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        planCode,
      })
      login(data.data.user, data.data.token)
      navigate('/billing')
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create your school account.')
    } finally {
      setLoading(false)
    }
  }

  const passwordMismatch = Boolean(form.confirmPassword) && form.password !== form.confirmPassword
  const termsError = error === 'Please accept the Terms and Privacy Policy.'

  return (
    <div className="min-h-[100dvh] bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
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

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <form
          onSubmit={handleSubmit}
          aria-busy={loading}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
        >
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Create your school account
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            Set up your school workspace and administrator account. New schools start with a 14-day free trial.
          </p>

          {error && (
            <div
              ref={errorRef}
              id="register-error"
              role="alert"
              tabIndex={-1}
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 focus:outline-none"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{error}</span>
            </div>
          )}

          <section className="mt-6" aria-labelledby="school-details-heading">
            <SectionHeading
              id="school-details-heading"
              title="School details"
              description="Shown on report cards, invoices and exports."
            />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="school-name" className="block text-sm font-medium text-slate-700">
                  School name
                </label>
                <input
                  id="school-name"
                  type="text"
                  value={form.schoolName}
                  onChange={updateSchoolName}
                  placeholder="e.g. Green Valley Academy"
                  autoComplete="organization"
                  className={INPUT_CLASS}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="school-subdomain" className="block text-sm font-medium text-slate-700">
                  Subdomain
                </label>
                <div className="flex overflow-hidden rounded-lg border border-slate-300 bg-white transition-colors focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
                  <input
                    id="school-subdomain"
                    type="text"
                    value={form.subdomain}
                    onChange={updateSubdomain}
                    onBlur={() => {
                      setForm((current) => ({
                        ...current,
                        subdomain: current.subdomain.replace(/^-+|-+$/g, ''),
                      }))
                    }}
                    placeholder="green-valley"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                    minLength={2}
                    maxLength={63}
                    aria-describedby="school-subdomain-hint"
                    className="h-[46px] min-w-0 flex-1 border-0 bg-transparent px-3 text-[15px] text-slate-900 placeholder-slate-400 focus:outline-none"
                    required
                  />
                  <span className="flex shrink-0 items-center border-l border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-500">
                    .edulink
                  </span>
                </div>
                <p id="school-subdomain-hint" className="text-xs leading-relaxed text-slate-500">
                  Lowercase letters, numbers and hyphens only.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="school-county" className="block text-sm font-medium text-slate-700">
                  County
                </label>
                <div className="relative">
                  <select
                    id="school-county"
                    value={form.county}
                    onChange={update('county')}
                    autoComplete="address-level1"
                    className={`${INPUT_CLASS} appearance-none pr-10`}
                    required
                  >
                    <option value="" disabled>Select county</option>
                    {KENYAN_COUNTIES.map((county) => (
                      <option key={county} value={county}>{county}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="school-phone" className="block text-sm font-medium text-slate-700">
                  School phone <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="school-phone"
                  type="tel"
                  value={form.schoolPhone}
                  onChange={update('schoolPhone')}
                  placeholder="0712 345 678"
                  autoComplete="tel"
                  inputMode="tel"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="school-email" className="block text-sm font-medium text-slate-700">
                  School email <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="school-email"
                  type="email"
                  value={form.schoolEmail}
                  onChange={update('schoolEmail')}
                  placeholder="info@school.ac.ke"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </section>

          <section className="mt-7 border-t border-slate-200 pt-6" aria-labelledby="plan-heading">
            <SectionHeading
              id="plan-heading"
              title="Plan"
              description="14-day free trial. After that, plans are billed termly in KES."
            />

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3" role="group" aria-labelledby="plan-heading">
              {PLAN_OPTIONS.map((plan) => {
                const selected = planCode === plan.code
                return (
                  <button
                    key={plan.code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPlanCode(plan.code)}
                    className={`flex flex-col rounded-lg border p-3.5 text-left transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${
                      selected
                        ? 'border-brand-600 bg-brand-50'
                        : 'border-slate-300 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-sm font-semibold ${selected ? 'text-brand-700' : 'text-slate-900'}`}>
                        {plan.name}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-slate-300'
                        }`}
                      >
                        {selected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                      </span>
                    </div>
                    <p className="mt-1 flex-1 text-xs leading-relaxed text-slate-500">{plan.tagline}</p>
                    <p className="mt-3 text-[15px] font-semibold text-slate-900">
                      {money(plan.price)}
                      <span className="text-xs font-normal text-slate-500"> / term</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{plan.capLabel}</p>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              You can change plans or pay in Billing after setup. Trial features match the plan you select.
            </p>
          </section>

          <section className="mt-7 border-t border-slate-200 pt-6" aria-labelledby="admin-heading">
            <SectionHeading
              id="admin-heading"
              title="Administrator account"
              description="Full access to your school workspace."
            />

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="admin-full-name" className="block text-sm font-medium text-slate-700">
                  Full name
                </label>
                <input
                  id="admin-full-name"
                  type="text"
                  value={form.fullName}
                  onChange={update('fullName')}
                  placeholder="e.g. Jane Wanjiku"
                  autoComplete="name"
                  className={INPUT_CLASS}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-sm font-medium text-slate-700">
                  Work email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  value={form.email}
                  onChange={update('email')}
                  placeholder="you@school.ac.ke"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={INPUT_CLASS}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={update('password')}
                    autoComplete="new-password"
                    minLength={10}
                    aria-describedby="admin-password-hint"
                    className={`${INPUT_CLASS} pr-11`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p id="admin-password-hint" className="text-xs leading-relaxed text-slate-500">
                  Use at least 10 characters.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-confirm-password" className="block text-sm font-medium text-slate-700">
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    id="admin-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={update('confirmPassword')}
                    autoComplete="new-password"
                    minLength={10}
                    aria-invalid={passwordMismatch}
                    aria-describedby={passwordMismatch ? 'admin-confirm-password-error' : undefined}
                    className={`${INPUT_CLASS} pr-11 ${passwordMismatch ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20' : ''}`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((value) => !value)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    aria-pressed={showConfirmPassword}
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {passwordMismatch && (
                  <p id="admin-confirm-password-error" className="text-xs text-red-600">
                    Passwords do not match.
                  </p>
                )}
              </div>
            </div>
          </section>

          <div className="mt-7 border-t border-slate-200 pt-6">
            <label htmlFor="accept-terms" className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-600">
              <input
                id="accept-terms"
                type="checkbox"
                checked={acceptedTerms}
                onChange={(event) => {
                  setAcceptedTerms(event.target.checked)
                  clearError()
                }}
                aria-invalid={termsError}
                aria-describedby={termsError ? 'accept-terms-error' : undefined}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-[#2563eb]"
              />
              <span>I agree to the Terms of Service and Privacy Policy.</span>
            </label>
            {termsError && (
              <p id="accept-terms-error" className="mt-1.5 pl-7 text-xs text-red-600">
                Please accept the Terms and Privacy Policy to continue.
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? 'Creating your account…' : 'Create school account'}</span>
            </button>

            <p className="mt-5 text-center text-sm text-slate-600">
              Already have a school account?{' '}
              <Link
                to="/login"
                className="font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
              >
                Sign in
              </Link>
            </p>
          </div>
        </form>

        <p className="mt-4 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} EDU LINK
        </p>
      </main>
    </div>
  )
}
