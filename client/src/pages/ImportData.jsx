import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import {
  Card, Button, PageHeader, Badge, Skeleton,
} from '../components/ui'
import { ErrorBanner } from '../components/directory'
import { importAPI, apiErrorMessage } from '../api'
import { notifyError, notifySuccess } from '../utils/toast'
import {
  Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, History, RefreshCw,
  Loader2, GraduationCap, Users, School, UserPlus,
} from 'lucide-react'

const IMPORT_TYPES = [
  {
    key: 'students',
    title: 'Students',
    icon: GraduationCap,
    iconClass: 'bg-brand-50 text-brand-600',
    description: 'Bulk enrol learners with admission details and class placement.',
    columns: ['Admission number', 'Full name', 'Gender', 'Date of birth', 'Class (optional)'],
    notes: ['Class must match an existing class name. A grade-only value is accepted only when that grade has one class.'],
  },
  {
    key: 'teachers',
    title: 'Teachers',
    icon: Users,
    iconClass: 'bg-emerald-50 text-emerald-600',
    description: 'Create teacher user accounts and staff profiles in one upload.',
    columns: ['Email', 'Full name', 'TSC number', 'Phone', 'Subject'],
    notes: ['Teacher accounts are created with a random initial password. Staff should use Forgot password to set their own.'],
  },
  {
    key: 'classes',
    title: 'Classes',
    icon: School,
    iconClass: 'bg-violet-50 text-violet-600',
    description: 'Add class streams and grades so learners and assessments can be assigned.',
    columns: ['Name', 'Grade', 'Stream (optional)'],
    notes: [],
  },
  {
    key: 'parents',
    title: 'Parents',
    icon: UserPlus,
    iconClass: 'bg-amber-50 text-amber-600',
    description: 'Create parent accounts with contact details and optional occupation.',
    columns: ['Full name', 'Email', 'Phone', 'Occupation (optional)'],
    notes: ['Parent accounts get a random initial password. Parents should use Forgot password to set their own.'],
  },
]

const IMPORT_LABELS = Object.fromEntries(IMPORT_TYPES.map(item => [item.key, item.title]))

const formatJobDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const jobErrorCount = (job) => (Array.isArray(job?.errors) ? job.errors.length : 0)

export default function ImportData() {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [capBlocked, setCapBlocked] = useState(false)
  const [loadingType, setLoadingType] = useState(null)
  const [dragOverType, setDragOverType] = useState(null)

  const [jobs, setJobs] = useState([])
  const [jobsLoading, setJobsLoading] = useState(true)
  const [jobsError, setJobsError] = useState('')

  const loadJobs = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setJobsLoading(true)
    setJobsError('')
    try {
      const { data } = await importAPI.getJobs()
      setJobs(Array.isArray(data?.data) ? data.data : [])
    } catch (err) {
      setJobsError(apiErrorMessage(err, 'Could not load import history.'))
    } finally {
      if (!silent) setJobsLoading(false)
    }
  }, [])

  useEffect(() => { loadJobs() }, [loadJobs])

  const importFile = async (type, file) => {
    if (!file || loadingType) return
    if (!/\.xlsx$/i.test(file.name)) {
      setError('Please choose an Excel workbook (.xlsx).')
      setCapBlocked(false)
      setResult(null)
      return
    }
    setLoadingType(type)
    setError('')
    setCapBlocked(false)
    setResult(null)
    try {
      const { data } = await importAPI[type](file)
      const payload = data?.data ?? {}
      setResult({ ...payload, type })
      if (payload.capReached) notifyError('Student import stopped at your plan learner cap.')
      const rowErrors = payload.errors?.length ?? 0
      if (payload.created > 0) {
        notifySuccess(`Created ${payload.created} ${type} record${payload.created === 1 ? '' : 's'}.`)
      }
      if (rowErrors > 0) notifyError(`${rowErrors} row${rowErrors === 1 ? '' : 's'} could not be imported.`)
      if ((payload.created ?? 0) === 0 && rowErrors === 0) {
        notifySuccess('Import completed. No records needed to be added.')
      }
      await loadJobs({ silent: true })
    } catch (err) {
      const message = apiErrorMessage(err, 'Import failed.')
      setError(message)
      if (err.response?.data?.code === 'STUDENT_CAP_REACHED') setCapBlocked(true)
    } finally {
      setLoadingType(null)
    }
  }

  const handleFileInput = (type, event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    importFile(type, file)
  }

  const handleDrop = (type, event) => {
    event.preventDefault()
    setDragOverType(null)
    if (loadingType) return
    const file = event.dataTransfer.files?.[0]
    importFile(type, file)
  }

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Import Data"
          subtitle="Upload Excel files to bulk-import students, teachers, classes and parents"
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>
        {capBlocked && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            No student records were imported.{' '}
            <Link to="/billing" className="font-semibold text-brand-700 underline">
              Upgrade your plan
            </Link>{' '}
            to raise the learner cap, then upload again.
          </p>
        )}

        {result && (
          <Card className={`border ${result.errors?.length ? 'border-amber-200 bg-amber-50/50' : 'border-emerald-200 bg-emerald-50/50'}`}>
            <div className="flex items-start gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                result.errors?.length ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
              }`}>
                {result.errors?.length
                  ? <AlertTriangle className="h-5 w-5" />
                  : <CheckCircle2 className="h-5 w-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-slate-800">
                  {IMPORT_LABELS[result.type] ?? 'Import'} import summary
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Created <span className="font-semibold text-slate-800">{result.created ?? 0}</span>{' '}
                  record{result.created === 1 ? '' : 's'}.
                  {result.errors?.length
                    ? ` ${result.errors.length} row${result.errors.length === 1 ? '' : 's'} could not be imported.`
                    : ' No row errors.'}
                </p>
                {result.capReached && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Import stopped because the school reached its plan learner cap.{' '}
                    <Link to="/billing" className="font-semibold underline">Upgrade your plan</Link>{' '}
                    to add more learners.
                  </p>
                )}
                {!!result.errors?.length && (
                  <ul className="mt-3 max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-amber-200 bg-white/80 p-3 text-xs text-amber-900">
                    {result.errors.map((item, index) => (
                      <li key={`${item.row}-${index}`} className="flex gap-2">
                        <Badge variant="warning" className="shrink-0">Row {item.row}</Badge>
                        <span className="break-words">{item.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {IMPORT_TYPES.map(item => {
            const Icon = item.icon
            const isImporting = loadingType === item.key
            const isDragging = dragOverType === item.key
            const disabled = loadingType !== null
            return (
              <Card key={item.key} className="flex flex-col gap-4">
                <div className="flex items-start gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-800">{item.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Excel columns
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.columns.map(column => (
                      <span
                        key={column}
                        className="rounded-md bg-surface-100 px-2 py-1 text-xs text-slate-600"
                      >
                        {column}
                      </span>
                    ))}
                  </div>
                </div>

                {item.notes.length > 0 && (
                  <div className="space-y-1.5">
                    {item.notes.map(note => (
                      <p key={note} className="text-xs text-slate-500">{note}</p>
                    ))}
                  </div>
                )}

                <label
                  htmlFor={`import-${item.key}`}
                  onDragOver={event => {
                    event.preventDefault()
                    if (!disabled) setDragOverType(item.key)
                  }}
                  onDragLeave={event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                      setDragOverType(current => (current === item.key ? null : current))
                    }
                  }}
                  onDrop={event => handleDrop(item.key, event)}
                  className={`mt-auto flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-4 text-center transition-colors ${
                    isDragging
                      ? 'border-brand-400 bg-brand-50 text-brand-700'
                      : 'border-surface-300 bg-surface-50/60 text-slate-600 hover:border-brand-300 hover:bg-brand-50/40'
                  } ${disabled && !isImporting ? 'pointer-events-none opacity-50' : ''}`}
                >
                  <input
                    id={`import-${item.key}`}
                    type="file"
                    accept=".xlsx"
                    className="sr-only"
                    aria-label={`Upload ${item.title} Excel file`}
                    disabled={disabled}
                    onChange={event => handleFileInput(item.key, event)}
                  />
                  {isImporting
                    ? <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
                    : <Upload className="h-5 w-5 text-brand-600" />}
                  <span className="text-sm font-medium">
                    {isImporting ? `Importing ${item.title.toLowerCase()}…` : 'Choose or drop .xlsx file'}
                  </span>
                  <span className="text-[11px] text-slate-400">Excel workbook (.xlsx)</span>
                </label>
              </Card>
            )
          })}
        </div>

        <Card>
          <div className="flex flex-col gap-3 border-b border-surface-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-100 text-slate-600">
                <History className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-800">Recent imports</h2>
                <p className="text-xs text-slate-400">Latest uploads completed by this school</p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="inline-flex items-center gap-2 self-start sm:self-auto"
              disabled={jobsLoading}
              onClick={() => loadJobs()}
            >
              <RefreshCw className={`h-4 w-4 ${jobsLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>

          <div className="pt-4">
            <ErrorBanner onClose={() => setJobsError('')}>{jobsError}</ErrorBanner>
            {jobsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-4">
                    <Skeleton className="h-8 w-8 rounded-lg" />
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-4 w-24" />
                  </div>
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <FileSpreadsheet className="mb-2 h-7 w-7 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">No imports yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Completed uploads will be listed here with their results.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                        <th className="pb-3 pr-4 font-semibold">Import type</th>
                        <th className="pb-3 pr-4 font-semibold">Status</th>
                        <th className="pb-3 pr-4 font-semibold">Row errors</th>
                        <th className="pb-3 pr-4 font-semibold">Uploaded by</th>
                        <th className="pb-3 font-semibold">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-100">
                      {jobs.map(job => {
                        const errors = jobErrorCount(job)
                        return (
                          <tr key={job.id} className="transition-colors hover:bg-surface-50">
                            <td className="py-3.5 pr-4">
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                                  <FileSpreadsheet className="h-4 w-4" />
                                </span>
                                <span className="font-medium text-slate-800">
                                  {IMPORT_LABELS[String(job.type || '').toLowerCase()] ?? job.type}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4">
                              <Badge variant={job.status === 'COMPLETED' ? 'success' : 'warning'}>
                                {job.status === 'COMPLETED' ? 'Completed' : job.status}
                              </Badge>
                            </td>
                            <td className="py-3.5 pr-4">
                              {errors > 0
                                ? <Badge variant="warning">{errors} row error{errors === 1 ? '' : 's'}</Badge>
                                : <span className="text-slate-400">None</span>}
                            </td>
                            <td className="py-3.5 pr-4 text-slate-600">
                              {job.createdBy?.fullName || '—'}
                            </td>
                            <td className="whitespace-nowrap py-3.5 text-slate-500">
                              {formatJobDate(job.createdAt)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 md:hidden">
                  {jobs.map(job => {
                    const errors = jobErrorCount(job)
                    return (
                      <div key={job.id} className="rounded-xl border border-surface-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                              <FileSpreadsheet className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800">
                                {IMPORT_LABELS[String(job.type || '').toLowerCase()] ?? job.type}
                              </p>
                              <p className="text-xs text-slate-400">{formatJobDate(job.createdAt)}</p>
                            </div>
                          </div>
                          <Badge variant={job.status === 'COMPLETED' ? 'success' : 'warning'}>
                            {job.status === 'COMPLETED' ? 'Completed' : job.status}
                          </Badge>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="rounded-full bg-surface-100 px-2.5 py-1">
                            By {job.createdBy?.fullName || '—'}
                          </span>
                          <span className={`rounded-full px-2.5 py-1 ${
                            errors > 0 ? 'bg-amber-50 text-amber-700' : 'bg-surface-100 text-slate-500'
                          }`}>
                            {errors > 0 ? `${errors} row error${errors === 1 ? '' : 's'}` : 'No row errors'}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </Card>
      </div>
    </Layout>
  )
}
