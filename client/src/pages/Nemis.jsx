import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  Users, GraduationCap, AlertTriangle, Download, Loader2, Pencil, FileText, RefreshCw,
} from 'lucide-react'
import {
  Card, Button, Input, Modal, EmptyState, SkeletonTable, Skeleton, PageHeader, Badge, StatCard,
} from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters, DirectorySearch, ErrorBanner, PersonAvatar, SearchSelect, formatClassLabel,
} from '../components/directory'
import {
  nemisAPI, fetchAllStudents, fetchAllTeachers, apiErrorMessage,
} from '../api'
import { todayLocalISO } from '../utils/dateOnly'
import { notifyError, notifySuccess } from '../utils/toast'

const PAGE_SIZE = 8

const hasUpi = (record) => Boolean(String(record?.nemisUpi || '').trim())

const downloadJson = (data, filename) => {
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function Nemis() {
  const [students, setStudents] = useState([])
  const [teachers, setTeachers] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [exporting, setExporting] = useState(null)

  const [tab, setTab] = useState('students')
  const [search, setSearch] = useState('')
  const [upiFilter, setUpiFilter] = useState('all')
  const [page, setPage] = useState(1)

  const [upiModal, setUpiModal] = useState(false)
  const [upiForm, setUpiForm] = useState({ type: 'student', entityId: '', upi: '' })
  const [upiError, setUpiError] = useState('')
  const [savingUpi, setSavingUpi] = useState(false)

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setPageError('')
    const results = await Promise.allSettled([
      fetchAllStudents(),
      fetchAllTeachers(),
    ])
    if (results[0].status === 'fulfilled') setStudents(results[0].value ?? [])
    if (results[1].status === 'fulfilled') setTeachers(results[1].value ?? [])
    const failed = results.find(result => result.status === 'rejected')
    if (failed) setPageError(apiErrorMessage(failed.reason, 'Failed to load UPI records.'))
    if (!silent) setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1) }, [tab, search, upiFilter])

  const coverage = useMemo(() => {
    const studentWith = students.filter(hasUpi).length
    const teacherWith = teachers.filter(hasUpi).length
    return {
      studentWith,
      studentMissing: students.length - studentWith,
      studentPercent: students.length ? Math.round((studentWith / students.length) * 100) : 0,
      teacherWith,
      teacherMissing: teachers.length - teacherWith,
      teacherPercent: teachers.length ? Math.round((teacherWith / teachers.length) * 100) : 0,
    }
  }, [students, teachers])

  const activeList = tab === 'students' ? students : teachers

  const counts = useMemo(() => {
    const withUpi = activeList.filter(hasUpi).length
    return { all: activeList.length, missing: activeList.length - withUpi, recorded: withUpi }
  }, [activeList])

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase()
    return activeList.filter(record => {
      if (upiFilter === 'missing' && hasUpi(record)) return false
      if (upiFilter === 'recorded' && !hasUpi(record)) return false
      if (!q) return true
      const fields = tab === 'students'
        ? [
            record.fullName,
            record.admissionNo,
            record.nemisUpi,
            record.class ? formatClassLabel(record.class) : '',
          ]
        : [
            record.fullName,
            record.tscNo,
            record.email,
            record.phone,
            record.subject,
            record.nemisUpi,
          ]
      return fields.filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [activeList, search, upiFilter, tab])

  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredList.slice(start, start + PAGE_SIZE)
  }, [filteredList, page])

  const entityOptions = useMemo(() => {
    if (upiForm.type === 'student') {
      return students.map(student => ({
        value: String(student.id),
        label: student.fullName || `Learner #${student.id}`,
        sublabel: [
          student.admissionNo,
          student.class ? formatClassLabel(student.class) : '',
          student.nemisUpi ? `UPI ${student.nemisUpi}` : 'No UPI',
        ].filter(Boolean).join(' · '),
      }))
    }
    return teachers.map(teacher => ({
      value: String(teacher.id),
      label: teacher.fullName || `Teacher #${teacher.id}`,
      sublabel: [teacher.tscNo, teacher.subject, teacher.nemisUpi ? `UPI ${teacher.nemisUpi}` : 'No UPI']
        .filter(Boolean).join(' · '),
    }))
  }, [upiForm.type, students, teachers])

  const openUpiModal = (type = 'student', record = null) => {
    setUpiForm({
      type,
      entityId: record ? String(record.id) : '',
      upi: record ? String(record.nemisUpi || '').toUpperCase() : '',
    })
    setUpiError('')
    setUpiModal(true)
  }

  const handleTypeChange = (type) => {
    setUpiForm({ type, entityId: '', upi: '' })
    setUpiError('')
  }

  const handleEntityChange = (value) => {
    const source = upiForm.type === 'student' ? students : teachers
    const record = source.find(item => String(item.id) === String(value))
    setUpiForm(current => ({
      ...current,
      entityId: value,
      upi: String(record?.nemisUpi || '').toUpperCase(),
    }))
  }

  const handleUpdateUpi = async (event) => {
    event.preventDefault()
    if (!upiForm.entityId) {
      setUpiError(upiForm.type === 'student' ? 'Select a learner.' : 'Select a teacher.')
      return
    }
    const upi = upiForm.upi.trim().toUpperCase()
    if (!/^\d{12}$/.test(upi)) {
      setUpiError('NEMIS UPI must be exactly 12 digits.')
      return
    }
    setSavingUpi(true)
    setUpiError('')
    try {
      await nemisAPI.updateUpi({
        type: upiForm.type,
        id: Number(upiForm.entityId),
        nemisUpi: upi,
      })
      notifySuccess(`${upiForm.type === 'student' ? 'Learner' : 'Teacher'} UPI updated.`)
      setUpiModal(false)
      await load({ silent: true })
    } catch (err) {
      setUpiError(apiErrorMessage(err, 'Could not update the UPI.'))
    } finally {
      setSavingUpi(false)
    }
  }

  const handleExport = async (type) => {
    if (exporting) return
    const list = type === 'students' ? students : teachers
    if (list.length === 0) return
    setExporting(type)
    try {
      const response = type === 'students'
        ? await nemisAPI.exportStudents()
        : await nemisAPI.exportTeachers()
      downloadJson(response.data, `upi-${type}-${todayLocalISO()}.json`)
      notifySuccess(`${type === 'students' ? 'Student' : 'Teacher'} UPI records downloaded.`)
    } catch (err) {
      notifyError(apiErrorMessage(err, 'Could not export UPI records.'))
    } finally {
      setExporting(null)
    }
  }

  const filterChips = []
  if (upiFilter !== 'all') {
    filterChips.push({
      key: 'upi',
      label: upiFilter === 'missing' ? 'Missing UPI' : 'UPI recorded',
      onRemove: () => setUpiFilter('all'),
    })
  }
  if (search.trim()) {
    const value = search.trim()
    filterChips.push({
      key: 'search',
      label: `Search: “${value.length > 22 ? `${value.slice(0, 22)}…` : value}”`,
      onRemove: () => setSearch(''),
    })
  }

  return (
    <Layout>
    <div className="space-y-6">
      <PageHeader
        title="UPI Records"
        subtitle="Manage NEMIS unique personal identifiers and export school-scoped records"
        actions={(
          <>
            <Button variant="secondary" className="inline-flex items-center gap-2" onClick={() => load()}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button className="inline-flex items-center gap-2" onClick={() => openUpiModal()}>
              <Pencil className="h-4 w-4" />
              Update UPI
            </Button>
          </>
        )}
      />

      <ErrorBanner onClose={() => setPageError('')}>{pageError}</ErrorBanner>

      {loading ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[76px]" />
            ))}
          </div>
          <Skeleton className="h-36" />
          <Card>
            <SkeletonTable rows={5} cols={4} />
          </Card>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Students"
              value={students.length}
              icon={Users}
              color="brand"
              trend={`${coverage.studentWith} with a UPI`}
            />
            <StatCard
              title="Student UPI Gaps"
              value={coverage.studentMissing}
              icon={AlertTriangle}
              color={coverage.studentMissing ? 'amber' : 'emerald'}
              trend={`${coverage.studentPercent}% coverage`}
            />
            <StatCard
              title="Teachers"
              value={teachers.length}
              icon={GraduationCap}
              color="violet"
              trend={`${coverage.teacherWith} with a UPI`}
            />
            <StatCard
              title="Teacher UPI Gaps"
              value={coverage.teacherMissing}
              icon={AlertTriangle}
              color={coverage.teacherMissing ? 'rose' : 'emerald'}
              trend={`${coverage.teacherPercent}% coverage`}
            />
          </div>

          <Card>
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold text-slate-800">NEMIS data exports</h2>
              <p className="text-sm text-slate-500">
                Download JSON files ready for NEMIS record submission. Exports include the UPI stored for each record.
              </p>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-3 rounded-xl border border-surface-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800">Student UPI records</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Admission details, class, parent contacts and UPIs
                    </p>
                    <Badge variant="brand" className="mt-2">{students.length} learner{students.length === 1 ? '' : 's'}</Badge>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  className="inline-flex shrink-0 items-center gap-2 self-start sm:self-auto"
                  disabled={Boolean(exporting) || students.length === 0}
                  onClick={() => handleExport('students')}
                >
                  {exporting === 'students'
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <Download className="h-4 w-4" />}
                  {exporting === 'students' ? 'Exporting…' : 'Export Students'}
                </Button>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-surface-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800">Teacher UPI records</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      TSC number, contact details, subject and UPI
                    </p>
                    <Badge variant="purple" className="mt-2">{teachers.length} teacher{teachers.length === 1 ? '' : 's'}</Badge>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  className="inline-flex shrink-0 items-center gap-2 self-start sm:self-auto"
                  disabled={Boolean(exporting) || teachers.length === 0}
                  onClick={() => handleExport('teachers')}
                >
                  {exporting === 'teachers'
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <Download className="h-4 w-4" />}
                  {exporting === 'teachers' ? 'Exporting…' : 'Export Teachers'}
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex flex-col gap-4 border-b border-surface-200 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('students')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    tab === 'students'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-surface-100 text-slate-600 hover:bg-surface-200'
                  }`}
                >
                  Students
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === 'students' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}>
                    {students.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('teachers')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    tab === 'teachers'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-surface-100 text-slate-600 hover:bg-surface-200'
                  }`}
                >
                  Teachers
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === 'teachers' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}>
                    {teachers.length}
                  </span>
                </button>
              </div>

              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder={tab === 'students'
                  ? 'Search learner by name, admission no., class or UPI…'
                  : 'Search teacher by name, TSC no., subject or UPI…'}
                className="sm:max-w-md"
              />

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: 'all', label: 'All records', count: counts.all },
                  { key: 'missing', label: 'Missing UPI', count: counts.missing },
                  { key: 'recorded', label: 'UPI recorded', count: counts.recorded },
                ].map(item => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setUpiFilter(item.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      upiFilter === item.key
                        ? 'border-brand-200 bg-brand-50 text-brand-700'
                        : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                    }`}
                  >
                    {item.label}
                    <span className="rounded-full bg-white/70 px-1.5 text-[11px] font-semibold text-slate-500">
                      {item.count}
                    </span>
                  </button>
                ))}
              </div>

              <ActiveFilters
                filters={filterChips}
                onClearAll={() => { setSearch(''); setUpiFilter('all') }}
              />
            </div>

            <div className="pt-4">
              {pageItems.length === 0 ? (
                <EmptyState
                  icon={tab === 'students' ? Users : GraduationCap}
                  title={search.trim() || upiFilter !== 'all'
                    ? 'No records match your filters'
                    : tab === 'students' ? 'No students yet' : 'No teachers yet'}
                  description={search.trim() || upiFilter !== 'all'
                    ? 'Try a different search term or UPI status filter.'
                    : 'Records will appear here once they are added to the school.'}
                />
              ) : tab === 'students' ? (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                          <th className="pb-3 pr-4 font-semibold">Learner</th>
                          <th className="pb-3 pr-4 font-semibold">Class</th>
                          <th className="pb-3 pr-4 font-semibold">NEMIS UPI</th>
                          <th className="pb-3 text-right font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-100">
                        {pageItems.map(student => (
                          <tr key={student.id} className="transition-colors hover:bg-surface-50">
                            <td className="py-3.5 pr-4">
                              <div className="flex items-center gap-3">
                                <PersonAvatar name={student.fullName} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-800">{student.fullName}</p>
                                  <p className="truncate text-xs text-slate-400">
                                    {student.admissionNo || 'No admission no.'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 text-slate-600">
                              {student.class ? formatClassLabel(student.class) : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="py-3.5 pr-4">
                              {hasUpi(student)
                                ? <span className="font-mono text-sm text-slate-700">{student.nemisUpi}</span>
                                : <Badge variant="warning">Missing</Badge>}
                            </td>
                            <td className="py-3.5 text-right">
                              <Button
                                variant="secondary"
                                size="sm"
                                className="inline-flex items-center gap-1.5"
                                onClick={() => openUpiModal('student', student)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Update UPI
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-3 md:hidden">
                    {pageItems.map(student => (
                      <div key={student.id} className="rounded-xl border border-surface-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <PersonAvatar name={student.fullName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800">{student.fullName}</p>
                              <p className="truncate text-xs text-slate-400">
                                {student.admissionNo || 'No admission no.'}
                                {student.class ? ` · ${formatClassLabel(student.class)}` : ''}
                              </p>
                            </div>
                          </div>
                          {hasUpi(student)
                            ? null
                            : <Badge variant="warning">Missing</Badge>}
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <span className={`text-sm ${hasUpi(student) ? 'font-mono text-slate-700' : 'text-slate-400'}`}>
                            {hasUpi(student) ? student.nemisUpi : 'No UPI recorded'}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="inline-flex items-center gap-1.5"
                            onClick={() => openUpiModal('student', student)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Update
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                          <th className="pb-3 pr-4 font-semibold">Teacher</th>
                          <th className="pb-3 pr-4 font-semibold">Subject</th>
                          <th className="pb-3 pr-4 font-semibold">Contact</th>
                          <th className="pb-3 pr-4 font-semibold">NEMIS UPI</th>
                          <th className="pb-3 text-right font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-100">
                        {pageItems.map(teacher => (
                          <tr key={teacher.id} className="transition-colors hover:bg-surface-50">
                            <td className="py-3.5 pr-4">
                              <div className="flex items-center gap-3">
                                <PersonAvatar name={teacher.fullName} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-800">{teacher.fullName}</p>
                                  <p className="truncate text-xs text-slate-400">
                                    TSC: {teacher.tscNo || '—'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 text-slate-600">
                              {teacher.subject || <span className="text-slate-300">—</span>}
                            </td>
                            <td className="py-3.5 pr-4">
                              <p className="text-slate-600">{teacher.email || '—'}</p>
                              {teacher.phone && <p className="text-xs text-slate-400">{teacher.phone}</p>}
                            </td>
                            <td className="py-3.5 pr-4">
                              {hasUpi(teacher)
                                ? <span className="font-mono text-sm text-slate-700">{teacher.nemisUpi}</span>
                                : <Badge variant="warning">Missing</Badge>}
                            </td>
                            <td className="py-3.5 text-right">
                              <Button
                                variant="secondary"
                                size="sm"
                                className="inline-flex items-center gap-1.5"
                                onClick={() => openUpiModal('teacher', teacher)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Update UPI
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-3 md:hidden">
                    {pageItems.map(teacher => (
                      <div key={teacher.id} className="rounded-xl border border-surface-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <PersonAvatar name={teacher.fullName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800">{teacher.fullName}</p>
                              <p className="truncate text-xs text-slate-400">
                                {teacher.subject || 'No subject'} · TSC {teacher.tscNo || '—'}
                              </p>
                            </div>
                          </div>
                          {hasUpi(teacher)
                            ? null
                            : <Badge variant="warning">Missing</Badge>}
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <span className={`text-sm ${hasUpi(teacher) ? 'font-mono text-slate-700' : 'text-slate-400'}`}>
                            {hasUpi(teacher) ? teacher.nemisUpi : 'No UPI recorded'}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="inline-flex items-center gap-1.5"
                            onClick={() => openUpiModal('teacher', teacher)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Update
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {filteredList.length > PAGE_SIZE && (
                <Pagination
                  totalItems={filteredList.length}
                  currentPage={page}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              )}
            </div>
          </Card>
        </>
      )}

      <Modal
        isOpen={upiModal}
        onClose={() => setUpiModal(false)}
        title="Update NEMIS UPI"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setUpiModal(false)} disabled={savingUpi}>Cancel</Button>,
          <Button key="save" type="submit" form="upi-form" disabled={savingUpi}>
            {savingUpi ? 'Saving…' : 'Update UPI'}
          </Button>,
        ]}
      >
        <form id="upi-form" onSubmit={handleUpdateUpi} className="space-y-4">
          <ErrorBanner onClose={() => setUpiError('')}>{upiError}</ErrorBanner>
          <div>
            <p className="mb-1.5 block text-sm font-medium text-slate-700">Record type</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'student', label: 'Student' },
                { key: 'teacher', label: 'Teacher' },
              ].map(item => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={upiForm.type === item.key}
                  onClick={() => handleTypeChange(item.key)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                    upiForm.type === item.key
                      ? 'border-brand-300 bg-brand-50 text-brand-700'
                      : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <SearchSelect
            label={upiForm.type === 'student' ? 'Learner' : 'Teacher'}
            required
            value={upiForm.entityId}
            onChange={handleEntityChange}
            options={entityOptions}
            placeholder={upiForm.type === 'student' ? 'Search learner…' : 'Search teacher…'}
          />
          <Input
            label="NEMIS UPI"
            required
            value={upiForm.upi}
            onChange={event => setUpiForm(current => ({ ...current, upi: event.target.value }))}
            maxLength={12}
            inputMode="numeric"
            placeholder="12-digit UPI"
            hint="Enter the 12-digit NEMIS Unique Personal Identifier"
          />
        </form>
      </Modal>
    </div>
    </Layout>
  )
}
