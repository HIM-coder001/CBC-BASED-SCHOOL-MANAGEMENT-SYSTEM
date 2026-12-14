import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, TextArea, Modal, EmptyState, SkeletonTable, PageHeader, Badge } from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DetailDrawer,
  DirectorySearch,
  ErrorBanner,
  InfoField,
  PersonAvatar,
  SearchSelect,
} from '../components/directory'
import { tpadAPI, fetchAllTeachers, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { useActivePeriod } from '../utils/useActivePeriod'
import { notifySuccess, notifyError } from '../utils/toast'
import { Plus, Eye, Edit2, CheckCircle, XCircle, ClipboardCheck } from 'lucide-react'

const TERMS = ['1', '2', '3']
const RATINGS = ['Excellent', 'Very Good', 'Good', 'Satisfactory', 'Needs Improvement']
const STATUSES = [
  { value: 'DRAFT', label: 'Draft', badge: 'gray' },
  { value: 'SUBMITTED', label: 'Submitted', badge: 'warning' },
  { value: 'APPROVED', label: 'Approved', badge: 'success' },
  { value: 'REJECTED', label: 'Rejected', badge: 'danger' },
]
const STATUS_LABEL = Object.fromEntries(STATUSES.map(status => [status.value, status.label]))
const STATUS_BADGE = Object.fromEntries(STATUSES.map(status => [status.value, status.badge]))
const TERM_OPTIONS = TERMS.map(term => ({ value: term, label: `Term ${term}` }))
const RATING_OPTIONS = RATINGS.map(rating => ({ value: rating, label: rating }))
const STATUS_OPTIONS = STATUSES.map(status => ({ value: status.value, label: status.label }))

const PAGE_SIZE = 8
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

const emptyAppraisalForm = (period = {}) => ({
  term: period.term ? String(period.term) : '',
  year: String(period.year ?? new Date().getFullYear()),
  teacherId: '',
  overallRating: '',
  comments: '',
  status: 'DRAFT',
})

const formatUpdated = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function Tpad() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const isTeacher = user?.role === 'TEACHER'
  const canAccess = ['ADMIN', 'TEACHER'].includes(user?.role)
  const { period, ready } = useActivePeriod(canAccess)

  const [submissions, setSubmissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filterTerm, setFilterTerm] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [filtersReady, setFiltersReady] = useState(false)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const [teachers, setTeachers] = useState([])
  const [teachersError, setTeachersError] = useState('')

  const [showAppraisalModal, setShowAppraisalModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [appraisalForm, setAppraisalForm] = useState(() => emptyAppraisalForm())
  const [appraisalSaving, setAppraisalSaving] = useState(false)
  const [appraisalError, setAppraisalError] = useState('')

  const [detailSubmission, setDetailSubmission] = useState(null)

  const [reviewAction, setReviewAction] = useState(null)
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewError, setReviewError] = useState('')

  useEffect(() => {
    if (!ready || filtersReady) return
    setFilterTerm(period.term ? String(period.term) : '')
    setFilterYear(period.year ? String(period.year) : '')
    setFiltersReady(true)
  }, [ready, filtersReady, period.term, period.year])

  const fetchSubmissions = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = {}
      if (filterTerm) params.term = filterTerm
      if (filterYear) params.year = Number(filterYear)
      const { data } = await tpadAPI.getAll(params)
      setSubmissions(Array.isArray(data.data) ? data.data : [])
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load appraisals.'))
    } finally {
      setLoading(false)
    }
  }, [filterTerm, filterYear])

  useEffect(() => {
    if (!filtersReady) return
    fetchSubmissions()
  }, [filtersReady, fetchSubmissions])

  useEffect(() => {
    setPage(1)
  }, [filterTerm, filterYear])

  useEffect(() => {
    if (!isAdmin) return undefined
    let cancelled = false
    fetchAllTeachers()
      .then(list => {
        if (cancelled) return
        setTeachers(Array.isArray(list) ? list : [])
        setTeachersError('')
      })
      .catch(err => {
        if (cancelled) return
        setTeachersError(apiErrorMessage(err, 'Failed to load teachers.'))
      })
    return () => { cancelled = true }
  }, [isAdmin])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const yearOptions = useMemo(() => {
    const base = Number(period?.year) || new Date().getFullYear()
    const years = new Set()
    for (let offset = -3; offset <= 2; offset += 1) years.add(String(base + offset))
    if (filterYear) years.add(String(filterYear))
    for (const sub of submissions) if (sub.year) years.add(String(sub.year))
    return [...years]
      .filter(year => {
        const value = Number(year)
        return Number.isInteger(value) && value >= 2000 && value <= 2100
      })
      .sort((a, b) => Number(b) - Number(a))
      .map(year => ({ value: year, label: year }))
  }, [period?.year, filterYear, submissions])

  const statusCounts = useMemo(() => {
    const counts = { ALL: submissions.length }
    for (const status of STATUSES) counts[status.value] = 0
    for (const sub of submissions) {
      if (counts[sub.status] != null) counts[sub.status] += 1
    }
    return counts
  }, [submissions])

  const filtered = useMemo(() => {
    const q = debouncedSearch.toLowerCase()
    return submissions.filter(sub => {
      if (statusFilter && sub.status !== statusFilter) return false
      if (!q) return true
      const haystack = [
        sub.teacher?.fullName,
        sub.overallRating,
        sub.comments,
        sub.status,
        STATUS_LABEL[sub.status],
        sub.term ? `term ${sub.term}` : '',
        sub.year,
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(q)
    })
  }, [submissions, debouncedSearch, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const hasClientFilters = Boolean(search.trim() || statusFilter)
  const hasFilters = Boolean(search.trim() || statusFilter || filterTerm || filterYear)

  const activeFilters = []
  if (search.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: "${search.trim()}"`,
      onRemove: () => { setSearch(''); setPage(1) },
    })
  }
  if (statusFilter) {
    activeFilters.push({
      key: 'status',
      label: `Status: ${STATUS_LABEL[statusFilter] ?? statusFilter}`,
      onRemove: () => { setStatusFilter(''); setPage(1) },
    })
  }
  if (filterTerm) {
    activeFilters.push({
      key: 'term',
      label: `Term ${filterTerm}`,
      onRemove: () => { setFilterTerm(''); setPage(1) },
    })
  }
  if (filterYear) {
    activeFilters.push({
      key: 'year',
      label: `Year: ${filterYear}`,
      onRemove: () => { setFilterYear(''); setPage(1) },
    })
  }

  const clearClientFilters = () => {
    setSearch('')
    setStatusFilter('')
    setPage(1)
  }

  const clearAllFilters = () => {
    setSearch('')
    setStatusFilter('')
    setFilterTerm('')
    setFilterYear('')
    setPage(1)
  }

  const canEditSubmission = useCallback((sub) => {
    if (!sub) return false
    if (isAdmin) return true
    return isTeacher && ['DRAFT', 'REJECTED'].includes(sub.status)
  }, [isAdmin, isTeacher])

  const openCreateModal = () => {
    setAppraisalError('')
    setEditingId(null)
    setAppraisalForm(emptyAppraisalForm({
      term: filterTerm || period?.term,
      year: filterYear || period?.year,
    }))
    setShowAppraisalModal(true)
  }

  const openEditModal = (sub) => {
    setAppraisalError('')
    setEditingId(sub.id)
    setAppraisalForm({
      teacherId: sub.teacherId ? String(sub.teacherId) : '',
      term: String(sub.term ?? ''),
      year: String(sub.year ?? ''),
      overallRating: sub.overallRating ?? '',
      comments: sub.comments ?? '',
      status: sub.status ?? 'DRAFT',
    })
    setShowAppraisalModal(true)
  }

  const editingSubmission = useMemo(
    () => (editingId ? submissions.find(sub => sub.id === editingId) ?? null : null),
    [editingId, submissions]
  )

  const teacherOptions = useMemo(() => {
    const options = teachers.map(teacher => ({
      value: String(teacher.id),
      label: teacher.fullName || 'Unnamed teacher',
      sublabel: [teacher.tscNumber, teacher.subject, teacher.email].filter(Boolean).join(' · '),
    }))
    const fallbackTeacher = editingSubmission?.teacher
    if (fallbackTeacher && !options.some(option => option.value === String(fallbackTeacher.id))) {
      options.push({ value: String(fallbackTeacher.id), label: fallbackTeacher.fullName || 'Teacher' })
    }
    return options
  }, [teachers, editingSubmission])

  const duplicateForSelection = useMemo(() => {
    if (!isAdmin || editingId || !appraisalForm.teacherId || !appraisalForm.term || !appraisalForm.year) return null
    return submissions.find(sub =>
      String(sub.teacherId) === String(appraisalForm.teacherId)
      && String(sub.term) === String(appraisalForm.term)
      && String(sub.year) === String(appraisalForm.year)
    ) ?? null
  }, [isAdmin, editingId, appraisalForm.teacherId, appraisalForm.term, appraisalForm.year, submissions])

  const handleSaveAppraisal = async (event) => {
    event.preventDefault()
    setAppraisalError('')
    const intent = event.nativeEvent.submitter?.value || (isAdmin ? 'save' : 'draft')
    if (isAdmin && !appraisalForm.teacherId) {
      setAppraisalError('Select a teacher for this appraisal.')
      return
    }
    if (!appraisalForm.term) {
      setAppraisalError('Select a term.')
      return
    }
    const year = Number(appraisalForm.year)
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setAppraisalError('Enter a valid year between 2000 and 2100.')
      return
    }
    if (!appraisalForm.overallRating) {
      setAppraisalError('Select an overall rating.')
      return
    }
    const status = isTeacher
      ? (intent === 'submit' ? 'SUBMITTED' : 'DRAFT')
      : appraisalForm.status
    setAppraisalSaving(true)
    try {
      const { data } = await tpadAPI.save({
        term: String(appraisalForm.term),
        year,
        ...(isAdmin ? { teacherId: Number(appraisalForm.teacherId) } : {}),
        overallRating: appraisalForm.overallRating,
        comments: appraisalForm.comments,
        status,
      })
      const saved = data?.data ?? data
      setShowAppraisalModal(false)
      if (saved?.id && detailSubmission?.id === saved.id) setDetailSubmission(saved)
      if (isTeacher) {
        notifySuccess(status === 'SUBMITTED' ? 'Appraisal submitted for review.' : 'Appraisal saved as draft.')
      } else {
        notifySuccess(editingId ? 'Appraisal updated successfully.' : 'Appraisal saved successfully.')
      }
      await fetchSubmissions()
    } catch (err) {
      setAppraisalError(apiErrorMessage(err, 'Failed to save appraisal.'))
    } finally {
      setAppraisalSaving(false)
    }
  }

  const openReview = (submission, approve) => {
    setReviewError('')
    setReviewAction({ submission, approve })
  }

  const handleReview = async () => {
    if (!reviewAction) return
    const { submission, approve } = reviewAction
    setReviewBusy(true)
    setReviewError('')
    try {
      const { data } = await tpadAPI.review(submission.id, { status: approve ? 'APPROVED' : 'REJECTED' })
      const saved = data?.data ?? data
      setReviewAction(null)
      if (saved?.id && detailSubmission?.id === saved.id) setDetailSubmission(saved)
      notifySuccess(approve ? 'Appraisal approved.' : 'Appraisal rejected.')
      await fetchSubmissions()
    } catch (err) {
      setReviewError(apiErrorMessage(err, 'Failed to review appraisal.'))
    } finally {
      setReviewBusy(false)
    }
  }

  const renderActions = (sub) => {
    const canEdit = canEditSubmission(sub)
    const canReview = isAdmin && sub.status === 'SUBMITTED'
    return (
      <div className="flex items-center justify-end gap-1" onClick={event => event.stopPropagation()}>
        <button
          type="button"
          onClick={() => setDetailSubmission(sub)}
          className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
          aria-label={`View appraisal for ${sub.teacher?.fullName || 'teacher'}`}
          title="View appraisal"
        >
          <Eye className="h-4 w-4" />
        </button>
        {canEdit && (
          <button
            type="button"
            onClick={() => openEditModal(sub)}
            className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
            aria-label={`Edit appraisal for ${sub.teacher?.fullName || 'teacher'}`}
            title="Edit appraisal"
          >
            <Edit2 className="h-4 w-4" />
          </button>
        )}
        {canReview && (
          <>
            <button
              type="button"
              onClick={() => openReview(sub, true)}
              className={`${ICON_ACTION} hover:bg-emerald-50 hover:text-emerald-600`}
              aria-label={`Approve appraisal for ${sub.teacher?.fullName || 'teacher'}`}
              title="Approve appraisal"
            >
              <CheckCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => openReview(sub, false)}
              className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
              aria-label={`Reject appraisal for ${sub.teacher?.fullName || 'teacher'}`}
              title="Reject appraisal"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Teacher Performance Appraisal (TPAD)"
          subtitle="Termly appraisal submissions and review"
          actions={(
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />New Appraisal
            </Button>
          )}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { setStatusFilter(''); setPage(1) }}
                aria-pressed={!statusFilter}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  !statusFilter
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                }`}
              >
                All appraisals
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">
                  {statusCounts.ALL}
                </span>
              </button>
              {STATUSES.map(status => {
                const active = statusFilter === status.value
                return (
                  <button
                    key={status.value}
                    type="button"
                    onClick={() => { setStatusFilter(status.value); setPage(1) }}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-full border px-2 py-1.5 text-xs font-medium transition-colors ${
                      active ? 'border-brand-300 bg-brand-50' : 'border-surface-200 bg-white hover:bg-surface-50'
                    }`}
                  >
                    <Badge variant={status.badge}>{status.label}</Badge>
                    <span className="pr-1 text-[11px] font-semibold text-slate-500">{statusCounts[status.value]}</span>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder="Search teacher, rating or comments…"
                className="sm:max-w-none"
              />
              <Select
                aria-label="Filter by term"
                value={filterTerm}
                onChange={event => setFilterTerm(event.target.value)}
                options={TERM_OPTIONS}
                placeholder="All terms"
              />
              <Select
                aria-label="Filter by year"
                value={filterYear}
                onChange={event => setFilterYear(event.target.value)}
                options={yearOptions}
                placeholder="All years"
              />
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearAllFilters : undefined} />
          </div>

          {loading ? (
            <SkeletonTable rows={4} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title={hasClientFilters ? 'No appraisals match your filters' : 'No appraisals for this period'}
              description={hasClientFilters
                ? 'Try adjusting or clearing your search or status filter.'
                : isTeacher
                  ? 'Use New Appraisal to record your self-appraisal for this term.'
                  : 'Create an appraisal or choose another term or year.'}
              action={hasClientFilters
                ? <Button variant="secondary" onClick={clearClientFilters}>Clear filters</Button>
                : <Button onClick={openCreateModal}><Plus className="h-4 w-4" />New Appraisal</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Teacher</th>
                      <th>Period</th>
                      <th>Rating</th>
                      <th>Status</th>
                      <th>Updated</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(sub => (
                      <tr key={sub.id} className="cursor-pointer" onClick={() => setDetailSubmission(sub)}>
                        <td>
                          <div className="flex items-center gap-3">
                            <PersonAvatar name={sub.teacher?.fullName || 'Teacher'} size="sm" />
                            <div className="min-w-[160px] max-w-[280px]">
                              <p className="truncate font-medium text-slate-800">{sub.teacher?.fullName || 'Unnamed teacher'}</p>
                              {sub.comments && (
                                <p className="line-clamp-1 text-xs text-slate-400">{sub.comments}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-slate-500">
                          Term {sub.term} · {sub.year}
                        </td>
                        <td className="whitespace-nowrap text-slate-600">
                          {sub.overallRating || <span className="italic text-slate-300">—</span>}
                        </td>
                        <td>
                          <Badge variant={STATUS_BADGE[sub.status] ?? 'gray'}>
                            {STATUS_LABEL[sub.status] ?? sub.status}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap text-slate-500">{formatUpdated(sub.updatedAt)}</td>
                        <td className="text-right">{renderActions(sub)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {visible.map(sub => (
                  <div
                    key={sub.id}
                    className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                    onClick={() => setDetailSubmission(sub)}
                  >
                    <div className="flex items-start gap-3">
                      <PersonAvatar name={sub.teacher?.fullName || 'Teacher'} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-800">{sub.teacher?.fullName || 'Unnamed teacher'}</p>
                        <p className="text-xs text-slate-500">Term {sub.term} · {sub.year}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge variant={STATUS_BADGE[sub.status] ?? 'gray'}>
                            {STATUS_LABEL[sub.status] ?? sub.status}
                          </Badge>
                          {sub.overallRating && <Badge variant="brand">{sub.overallRating}</Badge>}
                        </div>
                      </div>
                    </div>
                    {sub.comments && (
                      <p className="mt-3 line-clamp-2 text-sm text-slate-500">{sub.comments}</p>
                    )}
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-xs text-slate-400">Updated {formatUpdated(sub.updatedAt)}</span>
                      {renderActions(sub)}
                    </div>
                  </div>
                ))}
              </div>

              <Pagination
                totalItems={filtered.length}
                currentPage={page}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                summary={`${submissions.length} total`}
              />
            </>
          )}
        </Card>
      </div>

      <DetailDrawer
        open={Boolean(detailSubmission)}
        onClose={() => setDetailSubmission(null)}
        title={detailSubmission?.teacher?.fullName || 'Teacher'}
        subtitle={detailSubmission ? `Term ${detailSubmission.term} · ${detailSubmission.year}` : ''}
        leading={<PersonAvatar name={detailSubmission?.teacher?.fullName || 'Teacher'} size="md" />}
        footer={detailSubmission && (
          <>
            <Button variant="secondary" onClick={() => setDetailSubmission(null)}>Close</Button>
            {canEditSubmission(detailSubmission) && (
              <Button variant="secondary" onClick={() => openEditModal(detailSubmission)}>
                <Edit2 className="h-4 w-4" />Edit
              </Button>
            )}
            {isAdmin && detailSubmission.status === 'SUBMITTED' && (
              <>
                <Button variant="danger" onClick={() => openReview(detailSubmission, false)}>
                  Reject
                </Button>
                <Button onClick={() => openReview(detailSubmission, true)}>
                  Approve
                </Button>
              </>
            )}
          </>
        )}
      >
        {detailSubmission && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={STATUS_BADGE[detailSubmission.status] ?? 'gray'}>
                {STATUS_LABEL[detailSubmission.status] ?? detailSubmission.status}
              </Badge>
              {detailSubmission.overallRating && (
                <Badge variant="brand">{detailSubmission.overallRating}</Badge>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <InfoField label="Teacher">{detailSubmission.teacher?.fullName || '—'}</InfoField>
              <InfoField label="Period">Term {detailSubmission.term} · {detailSubmission.year}</InfoField>
              <InfoField label="Overall Rating">{detailSubmission.overallRating || '—'}</InfoField>
              <InfoField label="Last Updated">{formatUpdated(detailSubmission.updatedAt)}</InfoField>
            </div>
            <InfoField label="Comments">
              {detailSubmission.comments
                ? <p className="whitespace-pre-line">{detailSubmission.comments}</p>
                : <span className="italic text-slate-400">No comments were added.</span>}
            </InfoField>
          </>
        )}
      </DetailDrawer>

      <Modal
        isOpen={showAppraisalModal}
        onClose={() => { if (!appraisalSaving) setShowAppraisalModal(false) }}
        title={editingId ? 'Edit Appraisal' : isTeacher ? 'Submit Self-Appraisal' : 'New Appraisal'}
        size="lg"
        actions={isTeacher ? [
          <Button key="c" variant="secondary" onClick={() => setShowAppraisalModal(false)} disabled={appraisalSaving}>Cancel</Button>,
          <Button key="draft" type="submit" form="tpad-form" name="intent" value="draft" variant="secondary" disabled={appraisalSaving}>
            {appraisalSaving ? 'Saving…' : 'Save as Draft'}
          </Button>,
          <Button key="submit" type="submit" form="tpad-form" name="intent" value="submit" disabled={appraisalSaving}>
            {appraisalSaving ? 'Submitting…' : 'Submit for Review'}
          </Button>,
        ] : [
          <Button key="c" variant="secondary" onClick={() => setShowAppraisalModal(false)} disabled={appraisalSaving}>Cancel</Button>,
          <Button key="save" type="submit" form="tpad-form" disabled={appraisalSaving}>
            {appraisalSaving ? 'Saving…' : editingId ? 'Save Changes' : 'Save Appraisal'}
          </Button>,
        ]}
      >
        {appraisalError && <div className="mb-4"><ErrorBanner onClose={() => setAppraisalError('')}>{appraisalError}</ErrorBanner></div>}
        <form id="tpad-form" onSubmit={handleSaveAppraisal} className="space-y-4">
          {isAdmin && (
            <div className="space-y-1.5">
              <SearchSelect
                label="Teacher"
                required
                value={appraisalForm.teacherId}
                onChange={value => {
                  setAppraisalForm(prev => ({ ...prev, teacherId: value }))
                  if (appraisalError) setAppraisalError('')
                }}
                options={teacherOptions}
                placeholder={teacherOptions.length ? 'Search and select teacher…' : 'No teachers available'}
                disabled={Boolean(editingId)}
              />
              {editingId && <p className="text-xs text-slate-400">Teacher cannot be changed after saving.</p>}
              {teachersError && <p className="text-xs text-red-500">{teachersError}</p>}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Term"
              value={appraisalForm.term}
              onChange={event => {
                setAppraisalForm(prev => ({ ...prev, term: event.target.value }))
                if (appraisalError) setAppraisalError('')
              }}
              options={TERM_OPTIONS}
              placeholder="Select term"
              required
              disabled={Boolean(editingId)}
              hint={editingId ? 'Term cannot be changed after saving.' : undefined}
            />
            <Input
              label="Year"
              type="number"
              min="2000"
              max="2100"
              value={appraisalForm.year}
              onChange={event => {
                setAppraisalForm(prev => ({ ...prev, year: event.target.value }))
                if (appraisalError) setAppraisalError('')
              }}
              required
              disabled={Boolean(editingId)}
              hint={editingId ? 'Year cannot be changed after saving.' : undefined}
            />
          </div>

          {isAdmin && !editingId && (
            <div className="space-y-2">
              <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs text-brand-800">
                Saving updates the appraisal if one already exists for this teacher, term and year.
              </div>
              {duplicateForSelection && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  An appraisal already exists for {duplicateForSelection.teacher?.fullName || 'this teacher'} in Term {duplicateForSelection.term}, {duplicateForSelection.year} (currently {STATUS_LABEL[duplicateForSelection.status] ?? duplicateForSelection.status}). Saving will overwrite it.
                </div>
              )}
            </div>
          )}

          <Select
            label="Overall Rating"
            value={appraisalForm.overallRating}
            onChange={event => {
              setAppraisalForm(prev => ({ ...prev, overallRating: event.target.value }))
              if (appraisalError) setAppraisalError('')
            }}
            options={RATING_OPTIONS}
            placeholder="Select rating"
            required
          />

          {isAdmin && (
            <Select
              label="Status"
              value={appraisalForm.status}
              onChange={event => setAppraisalForm(prev => ({ ...prev, status: event.target.value }))}
              options={STATUS_OPTIONS}
              placeholder="Select status"
              required
              hint="Set to Submitted so it can be reviewed, or Approved/Rejected directly."
            />
          )}

          <TextArea
            label="Comments"
            rows={4}
            value={appraisalForm.comments}
            onChange={event => setAppraisalForm(prev => ({ ...prev, comments: event.target.value }))}
            placeholder={isTeacher
              ? 'Describe your performance, achievements and areas for growth this term'
              : 'Administrative comments'}
          />

          {isTeacher && (
            <p className="text-xs text-slate-400">
              Save as Draft to keep working on it, or Submit for Review to send it to the administrator.
            </p>
          )}
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(reviewAction)}
        onClose={() => { if (!reviewBusy) setReviewAction(null) }}
        title={reviewAction?.approve ? 'Approve Appraisal' : 'Reject Appraisal'}
        size="sm"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setReviewAction(null)} disabled={reviewBusy}>Cancel</Button>,
          <Button
            key="r"
            variant={reviewAction?.approve ? 'primary' : 'danger'}
            onClick={handleReview}
            disabled={reviewBusy}
          >
            {reviewBusy ? 'Saving…' : reviewAction?.approve ? 'Approve Appraisal' : 'Reject Appraisal'}
          </Button>,
        ]}
      >
        {reviewError && <div className="mb-4"><ErrorBanner onClose={() => setReviewError('')}>{reviewError}</ErrorBanner></div>}
        {reviewAction && (
          <p className="text-sm text-slate-600">
            {reviewAction.approve
              ? `Approve the appraisal for ${reviewAction.submission.teacher?.fullName || 'this teacher'} (Term ${reviewAction.submission.term}, ${reviewAction.submission.year})? It will be marked as approved.`
              : `Reject the appraisal for ${reviewAction.submission.teacher?.fullName || 'this teacher'} (Term ${reviewAction.submission.term}, ${reviewAction.submission.year})? The teacher can revise and resubmit it.`}
          </p>
        )}
      </Modal>
    </Layout>
  )
}
