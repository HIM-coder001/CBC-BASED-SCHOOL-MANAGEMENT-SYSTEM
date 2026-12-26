import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authAPI } from '../api'
import { useAuthStore } from '../store'
import EduLinkLogo from '../components/EduLinkLogo'
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react'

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

export default function Register() {
  const [form, setForm] = useState(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const { login } = useAuthStore()
  const navigate = useNavigate()

  const update = (field) => (event) => {
    const value = event.target.value
    setForm((current) => ({ ...current, [field]: value }))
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
      })
      login(data.data.user, data.data.token)
      navigate('/billing')
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create your school account.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface-50 py-10 px-4">
      <div className="max-w-5xl mx-auto mb-6 flex items-center justify-between">
        <EduLinkLogo size={34} />
        <Link to="/landing" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="w-4 h-4" /> Back to EDU LINK
        </Link>
      </div>

      <div className="max-w-5xl mx-auto bg-white border border-surface-200 rounded-2xl shadow-soft overflow-hidden">
        <div className="grid lg:grid-cols-[320px_1fr]">
          <aside className="bg-sidebar p-8 text-white">
            <p className="text-brand-300 text-xs font-semibold uppercase tracking-wider">New school setup</p>
            <h1 className="text-3xl font-bold mt-3 leading-tight">Create your EDU LINK school</h1>
            <p className="text-slate-400 mt-4 text-sm leading-relaxed">
              Set up a separate workspace for your school and your first administrator account. Every new school starts with a <strong className="text-white">14-day Shule trial</strong>, then simple termly KES plans.
            </p>
            <ul className="mt-8 space-y-4 text-sm text-slate-300">
              {['CBC assessments and report cards', 'Students, teachers, and parent access', 'Termly plans from KES 12,000', 'M-Pesa fee collection on Shule and Taasisi'].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-400" />
                  {item}
                </li>
              ))}
            </ul>
          </aside>

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                {error}
              </div>
            )}

            <section>
              <h2 className="text-lg font-bold text-slate-900">School details</h2>
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">School name</label>
                  <input className="input-field" value={form.schoolName} onChange={updateSchoolName} required />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Subdomain</label>
                  <div className="flex">
                    <input className="input-field rounded-r-none" value={form.subdomain} onChange={update('subdomain')} required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
                    <span className="inline-flex items-center px-3 border border-l-0 border-surface-200 rounded-r-lg bg-surface-50 text-xs text-slate-500">.edulink</span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">County</label>
                  <input className="input-field" value={form.county} onChange={update('county')} required />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">School phone <span className="text-slate-400">(optional)</span></label>
                  <input className="input-field" value={form.schoolPhone} onChange={update('schoolPhone')} />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">School email <span className="text-slate-400">(optional)</span></label>
                  <input type="email" className="input-field" value={form.schoolEmail} onChange={update('schoolEmail')} />
                </div>
              </div>
            </section>

            <section className="border-t border-surface-200 pt-6">
              <h2 className="text-lg font-bold text-slate-900">Administrator account</h2>
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Full name</label>
                  <input className="input-field" value={form.fullName} onChange={update('fullName')} required />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Work email</label>
                  <input type="email" className="input-field" value={form.email} onChange={update('email')} required />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Password</label>
                  <div className="relative">
                    <input type={showPassword ? 'text' : 'password'} className="input-field pr-10" value={form.password} onChange={update('password')} minLength={10} required />
                    <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Confirm password</label>
                  <div className="relative">
                    <input type={showConfirmPassword ? 'text' : 'password'} className="input-field pr-10" value={form.confirmPassword} onChange={update('confirmPassword')} minLength={10} required />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((value) => !value)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <label className="flex items-start gap-3 text-sm text-slate-600">
              <input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} className="mt-1" />
              <span>I agree to the Terms of Service and Privacy Policy.</span>
            </label>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Creating your school…' : 'Create school'}
            </button>

            <p className="text-center text-sm text-slate-500">
              Already have a school account? <Link to="/login" className="text-brand-600 hover:underline">Sign in</Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}
