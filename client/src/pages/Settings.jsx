import { useCallback, useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, PageHeader, Skeleton } from '../components/ui'
import { ErrorBanner } from '../components/directory'
import { settingsAPI, apiErrorMessage } from '../api'
import { notifySuccess } from '../utils/toast'
import {
  School, Save, RefreshCw, CheckCircle2, AlertTriangle, X, Bell, Mail, Phone, MapPin, FileText,
} from 'lucide-react'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const normalizeSettings = (settings) => ({
  schoolName: settings?.schoolName ?? '',
  motto: settings?.motto ?? '',
  county: settings?.county ?? '',
  phone: settings?.phone ?? '',
  email: settings?.email ?? '',
  address: settings?.address ?? '',
  logoUrl: settings?.logoUrl ?? '',
  smsEnabled: Boolean(settings?.smsEnabled),
  smsAbsenceAlerts: settings?.smsAbsenceAlerts ?? true,
  smsFeeReminders: settings?.smsFeeReminders ?? true,
  smsReportCardAlerts: settings?.smsReportCardAlerts ?? false,
  emailEnabled: Boolean(settings?.emailEnabled),
})

const parseLogoUrl = (value) => {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return { url: '', valid: false, empty: true }
  try {
    const parsed = new URL(trimmed)
    if (!['http:', 'https:'].includes(parsed.protocol)) return { url: trimmed, valid: false, empty: false }
    return { url: trimmed, valid: true, empty: false }
  } catch {
    return { url: trimmed, valid: false, empty: false }
  }
}

const formatSavedAt = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function Toggle({ checked, onChange, label, description, disabled = false }) {
  return (
    <div className={`flex items-start justify-between gap-4 ${disabled ? 'opacity-60' : ''}`}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-800">{label}</p>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 ${
          checked ? 'bg-brand-600' : 'bg-slate-300'
        } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="School Settings"
          subtitle="Manage school identity, contact details, and notification preferences"
        />
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div className="space-y-5 xl:col-span-2">
            <Card className="space-y-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-56" />
                </div>
              </div>
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
            <Card className="space-y-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </Card>
          </div>
          <div className="space-y-5">
            <Card className="space-y-3">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-36 w-full rounded-xl" />
            </Card>
            <Card className="space-y-3">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-2 w-full rounded-full" />
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-4 w-2/3" />
              ))}
            </Card>
          </div>
        </div>
      </div>
    </Layout>
  )
}

export default function Settings() {
  const [form, setForm] = useState(() => normalizeSettings({}))
  const [saved, setSaved] = useState(() => normalizeSettings({}))
  const [savedAt, setSavedAt] = useState(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pageError, setPageError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [logoFailed, setLogoFailed] = useState(false)

  const fetchSettings = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    setPageError('')
    try {
      const { data } = await settingsAPI.get()
      const next = normalizeSettings(data?.data ?? {})
      setForm(next)
      setSaved(next)
      setSavedAt(data?.data?.updatedAt ?? null)
      setFieldErrors({})
      setLogoFailed(false)
      setHasLoaded(true)
    } catch (err) {
      setPageError(apiErrorMessage(err, 'Failed to load settings.'))
    } finally {
      if (silent) setRefreshing(false)
      else setLoading(false)
    }
  }, [])

  useEffect(() => { fetchSettings() }, [fetchSettings])

  useEffect(() => { setLogoFailed(false) }, [form.logoUrl])

  const dirty = Object.keys(form).some(key => form[key] !== saved[key])
  const logoState = parseLogoUrl(form.logoUrl)
  const logoPreviewOk = logoState.valid && !logoFailed

  const updateField = (key, value) => {
    setForm(current => ({ ...current, [key]: value }))
    setPageError('')
    if (fieldErrors[key]) {
      setFieldErrors(current => {
        if (!current[key]) return current
        const next = { ...current }
        delete next[key]
        return next
      })
    }
  }

  const validateForm = () => {
    const errors = {}
    if (!form.schoolName.trim()) errors.schoolName = 'School name is required.'
    const email = form.email.trim()
    if (email && !EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.'
    const logo = parseLogoUrl(form.logoUrl)
    if (!logo.empty && !logo.valid) errors.logoUrl = 'Enter a valid http(s) image URL.'
    return errors
  }

  const discardChanges = () => {
    setForm(saved)
    setFieldErrors({})
    setPageError('')
    setLogoFailed(false)
  }

  const handleSave = async (event) => {
    event.preventDefault()
    const errors = validateForm()
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setPageError('Please fix the highlighted fields before saving.')
      return
    }
    if (!dirty) return
    setSaving(true)
    setPageError('')
    setFieldErrors({})
    const payload = {
      schoolName: form.schoolName.trim(),
      motto: form.motto.trim(),
      county: form.county.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      logoUrl: form.logoUrl.trim(),
      smsEnabled: form.smsEnabled,
      smsAbsenceAlerts: form.smsAbsenceAlerts,
      smsFeeReminders: form.smsFeeReminders,
      smsReportCardAlerts: form.smsReportCardAlerts,
      emailEnabled: form.emailEnabled,
    }
    try {
      const { data } = await settingsAPI.update(payload)
      const updated = normalizeSettings(data?.data ?? payload)
      setForm(updated)
      setSaved(updated)
      setSavedAt(data?.data?.updatedAt ?? new Date().toISOString())
      notifySuccess('School settings saved.')
    } catch (err) {
      setPageError(apiErrorMessage(err, 'Failed to save settings.'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingSkeleton />

  if (!hasLoaded) {
    return (
      <Layout>
        <div className="space-y-6">
          <PageHeader
            title="School Settings"
            subtitle="Manage school identity, contact details, and notification preferences"
          />
          <ErrorBanner onClose={() => setPageError('')}>{pageError}</ErrorBanner>
          <Card className="flex flex-col items-center justify-center py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <AlertTriangle className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-slate-800">Could not load school settings</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Check your connection and try again. Your existing settings have not been changed.
            </p>
            <Button className="mt-5 inline-flex items-center gap-2" onClick={() => fetchSettings()}>
              <RefreshCw className="h-4 w-4" />
              Try again
            </Button>
          </Card>
        </div>
      </Layout>
    )
  }

  const checklist = [
    { label: 'School name added', done: Boolean(form.schoolName.trim()) },
    { label: 'Motto added', done: Boolean(form.motto.trim()) },
    { label: 'County set', done: Boolean(form.county.trim()) },
    { label: 'Phone number added', done: Boolean(form.phone.trim()) },
    { label: 'Email address added', done: Boolean(form.email.trim()) },
    { label: 'Physical address added', done: Boolean(form.address.trim()) },
    { label: 'School logo linked', done: logoPreviewOk },
    { label: 'Notifications configured', done: form.smsEnabled || form.emailEnabled },
  ]
  const completedCount = checklist.filter(item => item.done).length
  const completeness = Math.round((completedCount / checklist.length) * 100)

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="School Settings"
          subtitle="Manage school identity, contact details, and notification preferences"
          actions={dirty ? (
            <Button
              type="button"
              variant="secondary"
              className="inline-flex items-center gap-2"
              onClick={discardChanges}
              disabled={saving}
            >
              <X className="h-4 w-4" />
              Discard changes
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              className="inline-flex items-center gap-2"
              disabled={loading || refreshing}
              onClick={() => fetchSettings({ silent: true })}
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          )}
        />

        <ErrorBanner onClose={() => setPageError('')}>{pageError}</ErrorBanner>

        <form onSubmit={handleSave} noValidate className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div className="space-y-5 xl:col-span-2">
            <Card>
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <School className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-800">School identity</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Shown on report cards, fee receipts, and official school documents
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <Input
                  id="settings-schoolName"
                  label="School name"
                  required
                  value={form.schoolName}
                  error={fieldErrors.schoolName}
                  onChange={event => updateField('schoolName', event.target.value)}
                  placeholder="e.g. Greenfield CBC Academy"
                  maxLength={200}
                />
                <Input
                  label="School motto"
                  value={form.motto}
                  onChange={event => updateField('motto', event.target.value)}
                  placeholder="e.g. Excellence Through Competence"
                  maxLength={500}
                />
                <Input
                  label="Logo URL"
                  value={form.logoUrl}
                  error={fieldErrors.logoUrl}
                  onChange={event => updateField('logoUrl', event.target.value)}
                  placeholder="https://your-school.ac.ke/logo.png"
                  hint="Paste a public link to a PNG or JPG logo. It appears on report cards."
                />

                {form.logoUrl.trim() && (
                  <div className="flex items-center gap-3 rounded-xl border border-surface-200 bg-surface-50/60 p-3">
                    {logoPreviewOk ? (
                      <img
                        src={logoState.url}
                        alt="School logo preview"
                        className="h-12 w-12 shrink-0 rounded-xl border border-surface-200 bg-white object-contain p-1.5"
                        onError={() => setLogoFailed(true)}
                      />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-surface-200 bg-white text-slate-400">
                        <School className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {form.schoolName.trim() || 'School name'}
                      </p>
                      {form.motto.trim()
                        ? <p className="truncate text-xs italic text-slate-500">{form.motto.trim()}</p>
                        : <p className="text-xs text-slate-400">School motto (optional)</p>}
                      {!logoState.empty && !logoPreviewOk && (
                        <p className="mt-1 text-xs text-amber-700">
                          {logoState.valid
                            ? 'Preview unavailable — check that the image URL is public and loads directly.'
                            : 'Enter a valid http(s) image URL to preview your logo.'}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => updateField('logoUrl', '')}
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </div>
            </Card>

            <Card>
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Phone className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-800">Contact & location</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    How parents and education officials reach your school
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Phone number"
                  value={form.phone}
                  onChange={event => updateField('phone', event.target.value)}
                  placeholder="e.g. +254 700 000 000"
                  maxLength={50}
                />
                <Input
                  label="Email address"
                  type="email"
                  value={form.email}
                  error={fieldErrors.email}
                  onChange={event => updateField('email', event.target.value)}
                  placeholder="e.g. info@school.ac.ke"
                  maxLength={254}
                />
                <Input
                  label="County"
                  value={form.county}
                  onChange={event => updateField('county', event.target.value)}
                  placeholder="e.g. Uasin Gishu"
                  maxLength={100}
                />
                <Input
                  label="Physical address"
                  value={form.address}
                  onChange={event => updateField('address', event.target.value)}
                  placeholder="e.g. P.O Box 100-30100, Eldoret"
                  maxLength={1000}
                />
              </div>
            </Card>

            <Card>
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Bell className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-800">Notification preferences</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Control which automated alerts the school sends to parents and staff
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <Toggle
                  checked={form.smsEnabled}
                  onChange={checked => updateField('smsEnabled', checked)}
                  label="SMS notifications"
                  description="Send SMS alerts to parents and guardians for selected school events."
                />

                <div className="ml-1 space-y-4 border-l-2 border-surface-200 pl-4">
                  {!form.smsEnabled && (
                    <p className="text-xs text-slate-400">Turn on SMS notifications to enable these alerts.</p>
                  )}
                  <Toggle
                    checked={form.smsAbsenceAlerts}
                    onChange={checked => updateField('smsAbsenceAlerts', checked)}
                    disabled={!form.smsEnabled}
                    label="Absence alerts"
                    description="Notify parents when a learner is marked absent."
                  />
                  <Toggle
                    checked={form.smsFeeReminders}
                    onChange={checked => updateField('smsFeeReminders', checked)}
                    disabled={!form.smsEnabled}
                    label="Fee reminders"
                    description="Send reminders for unpaid or overdue fee invoices."
                  />
                  <Toggle
                    checked={form.smsReportCardAlerts}
                    onChange={checked => updateField('smsReportCardAlerts', checked)}
                    disabled={!form.smsEnabled}
                    label="Report card alerts"
                    description="Notify parents when report cards are ready to view."
                  />
                </div>

                <div className="border-t border-surface-100" />

                <Toggle
                  checked={form.emailEnabled}
                  onChange={checked => updateField('emailEnabled', checked)}
                  label="Email notifications"
                  description="Allow automated school emails such as updates and report notices."
                />

                <p className="rounded-xl border border-surface-200 bg-surface-50/60 px-3 py-2.5 text-xs text-slate-500">
                  Security emails such as password resets are always sent, even when email notifications are turned off.
                </p>
              </div>
            </Card>

            <div className="flex flex-col gap-3 rounded-2xl border border-surface-200 bg-white px-4 py-4 shadow-soft sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-xs">
                {dirty ? (
                  <p className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    You have unsaved changes.
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    All changes saved
                  </p>
                )}
                <p className="mt-0.5 text-slate-400">
                  {savedAt ? `Last updated ${formatSavedAt(savedAt)}` : 'School settings are stored for your school only.'}
                </p>
              </div>
              <Button type="submit" className="inline-flex items-center justify-center gap-2" disabled={saving || !dirty}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving…' : 'Save Settings'}
              </Button>
            </div>
          </div>

          <div className="space-y-5">
            <Card>
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <FileText className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-slate-800">Report card preview</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    How your school header appears on generated documents
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-surface-200 bg-gradient-to-b from-white to-surface-50 p-4">
                <div className="flex items-center gap-3 border-b border-surface-200 pb-3">
                  {logoPreviewOk ? (
                    <img
                      src={logoState.url}
                      alt=""
                      aria-hidden="true"
                      className="h-12 w-12 shrink-0 rounded-xl border border-surface-200 bg-white object-contain p-1"
                      onError={() => setLogoFailed(true)}
                    />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-surface-200 bg-white text-brand-600">
                      <School className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {form.schoolName.trim() || 'Your school name'}
                    </p>
                    <p className="truncate text-xs italic text-slate-500">
                      {form.motto.trim() || 'School motto appears here'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-[11px] text-slate-500">
                  {(form.address.trim() || form.county.trim()) && (
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {[form.address.trim(), form.county.trim() && `${form.county.trim()} County`]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </p>
                  )}
                  {form.phone.trim() && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{form.phone.trim()}</span>
                    </p>
                  )}
                  {form.email.trim() && (
                    <p className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{form.email.trim()}</span>
                    </p>
                  )}
                  {!form.address.trim() && !form.county.trim() && !form.phone.trim() && !form.email.trim() && (
                    <p className="italic text-slate-400">Contact details will appear here.</p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-surface-200 pt-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  <span>CBC Report Card</span>
                  <span>Sample header</span>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Preview updates as you type. Changes apply after saving.
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-slate-800">Profile completeness</h2>
                    <p className="text-xs text-slate-400">
                      {completedCount} of {checklist.length} details complete
                    </p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-slate-700">{completeness}%</span>
              </div>

              <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${completeness}%` }}
                />
              </div>

              <ul className="mt-4 space-y-2.5">
                {checklist.map(item => (
                  <li key={item.label} className="flex items-center gap-2.5 text-sm">
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <span className="h-4 w-4 shrink-0 rounded-full border-2 border-surface-300" aria-hidden="true" />
                    )}
                    <span className={item.done ? 'text-slate-600' : 'text-slate-400'}>{item.label}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </form>
      </div>
    </Layout>
  )
}
