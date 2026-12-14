import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, TextArea, Modal, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DetailDrawer,
  DirectorySearch,
  ErrorBanner,
  InfoField,
  PersonAvatar,
  SearchSelect,
  formatGrade,
} from '../components/directory'
import { assignmentAPI, classAPI, studentAPI, fetchAllTeachers, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { useActivePeriod } from '../utils/useActivePeriod'
import { formatDateOnly, isDateBeforeToday, tomorrowLocalISO } from '../utils/dateOnly'
import { notifySuccess, notifyError } from '../utils/toast'
import { ClipboardList, Plus, Edit2, Trash2, Clock, Eye, Download, Paperclip, Send } from 'lucide-react'

const EMPTY = { title: '', description: '', classId: '', dueDate: '', term: '', teacherId: '' }
const PAGE_SIZE = 10
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'
const STAFF_STATUS_OPTIONS = [
  { value: 'open', label: 'Open (not yet due)' },
  { value: 'overdue', label: 'Overdue with pending work' },
  { value: 'completed', label: 'All submissions in' },
  { value: 'ungraded', label: 'Needs grading' },
]
const STUDENT_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending submission' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'overdue', label: 'Overdue' },
]

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Assignments() {
  const { user } = useAuthStore()
  const isStudent = user?.role === 'STUDENT'
  const canManage = ['ADMIN', 'TEACHER'].includes(user?.role)
  const { period } = useActivePeriod(canManage)

  const [assignments, setAssignments] = useState([])
  const [classes, setClasses] = useState([])
  const [teachers, setTeachers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [termFilter, setTermFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [originalDueDate, setOriginalDueDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [detailAssignment, setDetailAssignment] = useState(null)
  const [detailStats, setDetailStats] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailRequestRef = useRef(0)

  const [studentSubmissionText, setStudentSubmissionText] = useState('')
  const [studentSubmissionFile, setStudentSubmissionFile] = useState(null)
  const [studentSubmitting, setStudentSubmitting] = useState(false)
  const [studentError, setStudentError] = useState('')

  const [viewingSubmission, setViewingSubmission] = useState(null)
  const [downloadingKey, setDownloadingKey] = useState('')
  const [gradingSubmission, setGradingSubmission] = useState(null)
  const [gradeForm, setGradeForm] = useState({ grade: '', feedback: '' })
  const [gradeSaving, setGradeSaving] = useState(false)
  const [gradeError, setGradeError] = useState('')

  const fetchAssignments = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (isStudent) {
        const { data: meRes } = await studentAPI.getMe()
        const me = meRes?.data
        if (!me) {
          setAssignments([])
          return
        }
        const { data } = await assignmentAPI.getStudent(me.id)
        setAssignments(data.data ?? [])
      } else {
        const { data } = await assignmentAPI.getAll()
        setAssignments(data.data ?? [])
      }
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load assignments.'))
    } finally {
      setLoading(false)
    }
  }, [isStudent])

  useEffect(() => { fetchAssignments() }, [fetchAssignments])

  useEffect(() => {
    if (!canManage) return
    const loadClasses = async () => {
      try {
        const { data } = await classAPI.getAll({ limit: 200 })
        setClasses(data.data ?? [])
      } catch (err) {
        setError(apiErrorMessage(err, 'Failed to load classes.'))
      }
    }
    const loadTeachers = async () => {
      if (user?.role !== 'ADMIN') return
      try {
        setTeachers(await fetchAllTeachers())
      } catch (err) {
        setError(apiErrorMessage(err, 'Failed to load teachers.'))
      }
    }
    loadClasses()
    loadTeachers()
  }, [canManage, user?.role])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const items = useMemo(() => assignments.map(record => {
    if (isStudent) {
      const assignment = record.assignment ?? {}
      return {
        key: record.id,
        raw: record,
        assignment,
        title: assignment.title ?? '',
        description: assignment.description ?? '',
        className: assignment.class?.name ?? '—',
        classId: assignment.classId,
        term: assignment.term != null ? String(assignment.term) : '',
        dueDate: assignment.dueDate,
        teacherName: assignment.teacher?.user?.fullName || assignment.teacher?.fullName || '—',
        submitted: Boolean(record.submitted),
        submittedCount: record.submitted ? 1 : 0,
        totalCount: 1,
        gradedCount: record.grade ? 1 : 0,
        grade: record.grade ?? '',
        overdue: !record.submitted && isDateBeforeToday(assignment.dueDate),
      }
    }
    const students = record.students ?? []
    const submittedCount = students.filter(s => s.submitted).length
    const gradedCount = students.filter(s => s.grade).length
    return {
      key: record.id,
      raw: record,
      assignment: record,
      title: record.title ?? '',
      description: record.description ?? '',
      className: record.class?.name ?? '—',
      classId: record.classId,
      term: record.term != null ? String(record.term) : '',
      dueDate: record.dueDate,
      teacherName: record.teacher?.user?.fullName || record.teacher?.fullName || '—',
      submitted: students.length > 0 && submittedCount === students.length,
      submittedCount,
      totalCount: students.length,
      gradedCount,
      grade: '',
      overdue: isDateBeforeToday(record.dueDate) && submittedCount < students.length,
    }
  }), [assignments, isStudent])

  const classFilterOptions = useMemo(() => {
    const map = new Map()
    for (const item of items) {
      if (item.classId != null) map.set(String(item.classId), item.className)
    }
    if (classes.length > 0) {
      for (const cls of classes) map.set(String(cls.id), cls.name)
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }))
  }, [items, classes])

  const termOptions = useMemo(() => {
    const values = new Set(items.map(item => item.term).filter(Boolean))
    if (period?.term) values.add(String(period.term))
    ;['1', '2', '3'].forEach(term => values.add(term))
    return [...values].sort().map(term => ({ value: term, label: `Term ${term}` }))
  }, [items, period])

  const statusOptions = isStudent ? STUDENT_STATUS_OPTIONS : STAFF_STATUS_OPTIONS

  const filtered = useMemo(() => {
    const q = debouncedSearch.toLowerCase()
    return items.filter(item => {
      if (classFilter && String(item.classId) !== classFilter) return false
      if (termFilter && item.term !== termFilter) return false
      if (statusFilter) {
        if (isStudent) {
          if (statusFilter === 'pending' && item.submitted) return false
          if (statusFilter === 'submitted' && !item.submitted) return false
          if (statusFilter === 'overdue' && !item.overdue) return false
        } else {
          if (statusFilter === 'open' && isDateBeforeToday(item.dueDate)) return false
          if (statusFilter === 'overdue' && !(isDateBeforeToday(item.dueDate) && item.submittedCount < item.totalCount)) return false
          if (statusFilter === 'completed' && !(item.totalCount > 0 && item.submittedCount === item.totalCount)) return false
          if (statusFilter === 'ungraded' && !(item.submittedCount > item.gradedCount)) return false
        }
      }
      if (!q) return true
      const haystack = [
        item.title,
        item.description,
        item.className,
        item.term ? `term ${item.term}` : '',
        item.teacherName,
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(q)
    })
  }, [items, debouncedSearch, classFilter, termFilter, statusFilter, isStudent])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const visibleItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasFilters = Boolean(search.trim() || classFilter || termFilter || statusFilter)

  const activeFilters = []
  if (search.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: "${search.trim()}"`,
      onRemove: () => { setSearch(''); setPage(1) },
    })
  }
  if (classFilter) {
    const label = classFilterOptions.find(option => option.value === classFilter)?.label ?? 'Selected class'
    activeFilters.push({
      key: 'class',
      label: `Class: ${label}`,
      onRemove: () => { setClassFilter(''); setPage(1) },
    })
  }
  if (termFilter) {
    activeFilters.push({
      key: 'term',
      label: `Term ${termFilter}`,
      onRemove: () => { setTermFilter(''); setPage(1) },
    })
  }
  if (statusFilter) {
    const label = statusOptions.find(option => option.value === statusFilter)?.label ?? statusFilter
    activeFilters.push({
      key: 'status',
      label: `Status: ${label}`,
      onRemove: () => { setStatusFilter(''); setPage(1) },
    })
  }

  const clearFilters = () => {
    setSearch('')
    setClassFilter('')
    setTermFilter('')
    setStatusFilter('')
    setPage(1)
  }

  const openCreateModal = () => {
    setModalError('')
    setEditingId(null)
    setOriginalDueDate('')
    setForm({ ...EMPTY, term: period?.term ? String(period.term) : '' })
    setShowModal(true)
  }

  const openEditModal = (raw) => {
    const due = raw.dueDate ? String(raw.dueDate).slice(0, 10) : ''
    setModalError('')
    setEditingId(raw.id)
    setOriginalDueDate(due)
    setForm({
      title: raw.title ?? '',
      description: raw.description ?? '',
      classId: raw.classId != null ? String(raw.classId) : '',
      dueDate: due,
      term: raw.term != null ? String(raw.term) : '',
      teacherId: raw.teacherId != null ? String(raw.teacherId) : '',
    })
    setShowModal(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setModalError('')
    if (!editingId && !form.classId) {
      setModalError('Select a class for this assignment.')
      return
    }
    if (user?.role === 'ADMIN' && !editingId && !form.teacherId) {
      setModalError('Select a teacher for this assignment.')
      return
    }
    const dueDateChanged = !editingId || form.dueDate !== originalDueDate
    if (dueDateChanged) {
      if (!form.dueDate) {
        setModalError('Due date is required.')
        return
      }
      if (form.dueDate < tomorrowLocalISO()) {
        setModalError('Due date must be in the future.')
        return
      }
    }
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        term: form.term,
        ...(editingId ? {} : { classId: Number(form.classId) }),
        ...(user?.role === 'ADMIN' && !editingId ? { teacherId: Number(form.teacherId) } : {}),
        ...(dueDateChanged ? { dueDate: form.dueDate } : {}),
      }
      if (editingId) await assignmentAPI.update(editingId, payload)
      else await assignmentAPI.create(payload)
      await fetchAssignments()
      setShowModal(false)
      notifySuccess(editingId ? 'Assignment updated successfully.' : 'Assignment created successfully.')
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to save assignment.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await assignmentAPI.delete(deleteTarget.id)
      if (detailAssignment?.id === deleteTarget.id) closeDetail()
      setDeleteTarget(null)
      notifySuccess('Assignment deleted successfully.')
      await fetchAssignments()
    } catch (err) {
      setDeleteTarget(null)
      notifyError(apiErrorMessage(err, 'Failed to delete assignment.'))
    } finally {
      setDeleting(false)
    }
  }

  const loadDetailStats = useCallback(async (assignmentId) => {
    const requestId = ++detailRequestRef.current
    setDetailLoading(true)
    setDetailError('')
    try {
      const { data } = await assignmentAPI.getStats(assignmentId)
      if (requestId !== detailRequestRef.current) return
      setDetailStats(data.data ?? null)
    } catch (err) {
      if (requestId !== detailRequestRef.current) return
      setDetailError(apiErrorMessage(err, 'Failed to load submissions.'))
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false)
    }
  }, [])

  const openDetail = (item) => {
    setDetailStats(null)
    setDetailError('')
    setStudentError('')
    setStudentSubmissionFile(null)
    if (isStudent) {
      setDetailAssignment(item.raw)
      setStudentSubmissionText(item.raw.submission ?? '')
      return
    }
    setDetailAssignment(item.raw)
    loadDetailStats(item.raw.id)
  }

  const closeDetail = () => {
    detailRequestRef.current += 1
    setDetailAssignment(null)
    setDetailStats(null)
    setDetailError('')
    setDetailLoading(false)
    setStudentError('')
    setStudentSubmissionFile(null)
  }

  const handleStudentSubmit = async (event) => {
    event.preventDefault()
    setStudentError('')
    const text = studentSubmissionText.trim()
    if (!text && !studentSubmissionFile) {
      setStudentError('Add a written response or attach a file before submitting.')
      return
    }
    if (!detailAssignment) return
    setStudentSubmitting(true)
    try {
      const studentId = detailAssignment.studentId
      const assignmentId = detailAssignment.assignmentId
      let response
      if (studentSubmissionFile) {
        const formData = new FormData()
        if (text) formData.append('submission', text)
        formData.append('file', studentSubmissionFile)
        response = await assignmentAPI.submitFile(assignmentId, studentId, formData)
      } else {
        response = await assignmentAPI.submit(assignmentId, studentId, { submission: text })
      }
      const updated = response?.data?.data
      setDetailAssignment(prev => prev ? {
        ...prev,
        submitted: true,
        submission: updated?.submission ?? prev.submission ?? text,
        submissionUrl: updated?.submissionUrl ?? prev.submissionUrl ?? null,
        submittedAt: updated?.submittedAt ?? new Date().toISOString(),
      } : prev)
      setStudentSubmissionText(updated?.submission ?? detailAssignment?.submission ?? text)
      setStudentSubmissionFile(null)
      notifySuccess('Assignment submitted successfully.')
      await fetchAssignments()
    } catch (err) {
      setStudentError(apiErrorMessage(err, 'Failed to submit assignment.'))
    } finally {
      setStudentSubmitting(false)
    }
  }

  const handleDownloadSubmission = async (assignmentId, studentId, key) => {
    setDownloadingKey(key)
    try {
      const { data } = await assignmentAPI.downloadSubmission(assignmentId, studentId)
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `submission-${assignmentId}-${studentId}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      notifyError(apiErrorMessage(err, 'Failed to download submission.'))
    } finally {
      setDownloadingKey('')
    }
  }

  const openGradeModal = (submission) => {
    setViewingSubmission(null)
    setGradingSubmission(submission)
    setGradeForm({ grade: submission.grade ?? '', feedback: submission.feedback ?? '' })
    setGradeError('')
  }

  const handleGradeSubmit = async (event) => {
    event.preventDefault()
    setGradeError('')
    const grade = gradeForm.grade.trim()
    const feedback = gradeForm.feedback.trim()
    if (!grade && !feedback) {
      setGradeError('Provide a grade or written feedback.')
      return
    }
    if (!detailAssignment || !gradingSubmission) return
    setGradeSaving(true)
    try {
      const payload = {}
      if (grade) payload.grade = grade
      if (feedback) payload.feedback = feedback
      await assignmentAPI.grade(detailAssignment.id, gradingSubmission.studentId, payload)
      setGradingSubmission(null)
      notifySuccess('Submission graded successfully.')
      await loadDetailStats(detailAssignment.id)
    } catch (err) {
      setGradeError(apiErrorMessage(err, 'Failed to grade submission.'))
    } finally {
      setGradeSaving(false)
    }
  }

  const renderActions = (item) => (
    <div className="flex items-center justify-end gap-1" onClick={event => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => openDetail(item)}
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
        aria-label={isStudent ? `Open assignment ${item.title}` : `View submissions for ${item.title}`}
        title={isStudent ? 'Open assignment' : 'View submissions'}
      >
        <Eye className="h-4 w-4" />
      </button>
      {canManage && (
        <>
          <button
            type="button"
            onClick={() => openEditModal(item.raw)}
            className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
            aria-label={`Edit assignment ${item.title}`}
            title="Edit assignment"
          >
            <Edit2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(item.raw)}
            className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
            aria-label={`Delete assignment ${item.title}`}
            title="Delete assignment"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  )

  const renderSubmissionCell = (item) => {
    if (isStudent) {
      if (item.submitted) {
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="success">Submitted</Badge>
            {item.grade && <Badge variant="info">Grade: {item.grade}</Badge>}
          </div>
        )
      }
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={item.overdue ? 'danger' : 'warning'}>{item.overdue ? 'Overdue' : 'Pending'}</Badge>
        </div>
      )
    }
    if (item.totalCount === 0) {
      return <span className="text-xs italic text-slate-400">No learners in class</span>
    }
    const percent = Math.round((item.submittedCount / item.totalCount) * 100)
    return (
      <div className="min-w-[130px] space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>{item.submittedCount}/{item.totalCount} submitted</span>
          {item.gradedCount > 0 && <span>{item.gradedCount} graded</span>}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-200">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${percent}%` }} />
        </div>
      </div>
    )
  }

  const detailMeta = isStudent ? detailAssignment?.assignment : detailAssignment
  const detailSubmissions = detailStats?.submissions ?? []
  const detailSubmissionCount = detailSubmissions.length
  const detailSubmittedCount = detailSubmissions.filter(s => s.submitted).length
  const detailGradedCount = detailSubmissions.filter(s => s.grade).length
  const studentCanSubmit = isStudent && !detailAssignment?.grade

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Assignments"
          subtitle={isStudent
            ? `${items.length} ${items.length === 1 ? 'assignment' : 'assignments'} · ${items.filter(i => !i.submitted).length} pending`
            : `${items.length} ${items.length === 1 ? 'assignment' : 'assignments'} · ${items.filter(i => i.overdue).length} overdue`}
          actions={canManage && <Button onClick={openCreateModal}><Plus className="h-4 w-4" />New Assignment</Button>}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="sm:col-span-2 xl:col-span-1">
                <DirectorySearch
                  value={search}
                  onChange={setSearch}
                  placeholder="Search title, description or teacher…"
                  className=""
                />
              </div>
              <Select
                aria-label="Filter by class"
                value={classFilter}
                placeholder="All classes"
                onChange={event => { setClassFilter(event.target.value); setPage(1) }}
                options={classFilterOptions}
              />
              <Select
                aria-label="Filter by term"
                value={termFilter}
                placeholder="All terms"
                onChange={event => { setTermFilter(event.target.value); setPage(1) }}
                options={termOptions}
              />
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                placeholder="All statuses"
                onChange={event => { setStatusFilter(event.target.value); setPage(1) }}
                options={statusOptions}
              />
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? (
            <SkeletonTable rows={5} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={hasFilters ? 'No assignments match your filters' : 'No assignments yet'}
              description={hasFilters
                ? 'Try adjusting or clearing your filters.'
                : canManage
                  ? 'Create an assignment and it will be shared with all learners in the selected class.'
                  : 'Your teachers have not published any assignments yet.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : canManage && <Button onClick={openCreateModal}><Plus className="h-4 w-4" />New Assignment</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Assignment</th>
                      <th>Class</th>
                      <th>Due Date</th>
                      <th>Term</th>
                      <th>{isStudent ? 'Status' : 'Submissions'}</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleItems.map(item => (
                      <tr key={item.key} className="cursor-pointer" onClick={() => openDetail(item)}>
                        <td>
                          <div className="min-w-[220px] max-w-[340px]">
                            <p className="truncate font-medium text-slate-800">{item.title}</p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">{item.description}</p>
                            {!isStudent && (
                              <p className="mt-0.5 truncate text-xs text-slate-400">By {item.teacherName}</p>
                            )}
                          </div>
                        </td>
                        <td className="text-slate-600">{item.className}</td>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1 text-sm ${item.overdue ? 'font-medium text-red-600' : 'text-slate-600'}`}>
                              {item.overdue && <Clock className="h-3.5 w-3.5" />}
                              {item.dueDate ? formatDateOnly(item.dueDate) : '—'}
                            </span>
                            {item.overdue && <Badge variant="danger">Overdue</Badge>}
                          </div>
                        </td>
                        <td><Badge variant="brand">Term {item.term || '—'}</Badge></td>
                        <td>{renderSubmissionCell(item)}</td>
                        <td className="text-right">{renderActions(item)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {visibleItems.map(item => (
                  <div
                    key={item.key}
                    className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                    onClick={() => openDetail(item)}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <ClipboardList className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-800">{item.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.description}</p>
                      </div>
                      {renderActions(item)}
                    </div>
                    <div className="mt-3 space-y-2 pl-[3.25rem]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="gray">{item.className}</Badge>
                        <Badge variant="brand">Term {item.term || '—'}</Badge>
                        {item.overdue && <Badge variant="danger">Overdue</Badge>}
                        {item.dueDate && (
                          <span className={`inline-flex items-center gap-1 text-xs ${item.overdue ? 'text-red-600' : 'text-slate-500'}`}>
                            <Clock className="h-3 w-3" />
                            {formatDateOnly(item.dueDate)}
                          </span>
                        )}
                      </div>
                      {renderSubmissionCell(item)}
                    </div>
                  </div>
                ))}
              </div>

              <Pagination
                totalItems={filtered.length}
                currentPage={page}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                summary={`${items.length} total`}
              />
            </>
          )}
        </Card>
      </div>

      <DetailDrawer
        open={Boolean(detailAssignment)}
        onClose={closeDetail}
        title={detailMeta?.title ?? 'Assignment'}
        subtitle={detailMeta ? `${detailMeta.class?.name ?? 'Class'} · Term ${detailMeta.term ?? '—'}` : ''}
        leading={(
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <ClipboardList className="h-5 w-5" />
          </span>
        )}
        footer={detailAssignment && (
          isStudent ? (
            <>
              <Button variant="secondary" onClick={closeDetail}>Close</Button>
              {studentCanSubmit && (
                <Button type="submit" form="student-submission-form" disabled={studentSubmitting}>
                  <Send className="h-4 w-4" />
                  {studentSubmitting ? 'Submitting…' : detailAssignment.submitted ? 'Update Submission' : 'Submit Assignment'}
                </Button>
              )}
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={closeDetail}>Close</Button>
              {canManage && (
                <Button onClick={() => { const raw = detailAssignment; closeDetail(); openEditModal(raw) }}>
                  <Edit2 className="h-4 w-4" />Edit Assignment
                </Button>
              )}
            </>
          )
        )}
      >
        {detailAssignment && detailMeta && (
          isStudent ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {detailAssignment.submitted ? (
                  <Badge variant="success">Submitted</Badge>
                ) : (
                  <Badge variant={isDateBeforeToday(detailMeta.dueDate) ? 'danger' : 'warning'}>
                    {isDateBeforeToday(detailMeta.dueDate) ? 'Overdue' : 'Pending'}
                  </Badge>
                )}
                {detailAssignment.grade && <Badge variant="info">Grade: {detailAssignment.grade}</Badge>}
              </div>

              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{detailMeta.description}</p>

              <div className="grid grid-cols-2 gap-4">
                <InfoField label="Class">{detailMeta.class?.name ?? '—'}</InfoField>
                <InfoField label="Term">Term {detailMeta.term ?? '—'}</InfoField>
                <InfoField label="Due Date">{formatDateOnly(detailMeta.dueDate)}</InfoField>
                <InfoField label="Teacher">{detailMeta.teacher?.user?.fullName || detailMeta.teacher?.fullName || '—'}</InfoField>
                {detailAssignment.submittedAt && (
                  <InfoField label="Submitted At">{formatDateTime(detailAssignment.submittedAt)}</InfoField>
                )}
              </div>

              {detailAssignment.grade && (
                <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Teacher Feedback</p>
                  <p className="mt-1 text-sm font-medium text-brand-800">Grade: {detailAssignment.grade}</p>
                  {detailAssignment.feedback && (
                    <p className="mt-1 whitespace-pre-line text-sm text-brand-800">{detailAssignment.feedback}</p>
                  )}
                </div>
              )}

              {detailAssignment.submissionUrl && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDownloadSubmission(detailAssignment.assignmentId, detailAssignment.studentId, 'student-file')}
                  disabled={downloadingKey === 'student-file'}
                >
                  <Download className="h-4 w-4" />
                  {downloadingKey === 'student-file' ? 'Downloading…' : 'Download attached file'}
                </Button>
              )}

              <form id="student-submission-form" onSubmit={handleStudentSubmit} className="space-y-4">
                {studentError && <ErrorBanner onClose={() => setStudentError('')}>{studentError}</ErrorBanner>}
                {detailAssignment.grade ? (
                  <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 text-sm text-slate-600">
                    This assignment has been graded and can no longer be edited.
                  </div>
                ) : (
                  <TextArea
                    label="Your Response"
                    rows={5}
                    value={studentSubmissionText}
                    onChange={event => { setStudentSubmissionText(event.target.value); if (studentError) setStudentError('') }}
                    placeholder="Type your answer or notes here…"
                  />
                )}
                {!detailAssignment.grade && (
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">Attach File (optional)</label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-surface-300 px-4 py-3 text-sm text-slate-500 transition-colors hover:border-brand-300 hover:bg-brand-50/40">
                      <Paperclip className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1 truncate">
                        {studentSubmissionFile ? studentSubmissionFile.name : 'Choose a document or image to upload'}
                      </span>
                      <input
                        type="file"
                        className="sr-only"
                        onChange={event => {
                          setStudentSubmissionFile(event.target.files?.[0] ?? null)
                          if (studentError) setStudentError('')
                        }}
                      />
                    </label>
                    <p className="text-xs text-slate-400">You can submit text, a file, or both.</p>
                  </div>
                )}
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{detailAssignment.description}</p>

              <div className="grid grid-cols-2 gap-4">
                <InfoField label="Class">{detailAssignment.class?.name ?? '—'}</InfoField>
                <InfoField label="Term">Term {detailAssignment.term ?? '—'}</InfoField>
                <InfoField label="Due Date">{detailAssignment.dueDate ? formatDateOnly(detailAssignment.dueDate) : '—'}</InfoField>
                <InfoField label="Teacher">{detailAssignment.teacher?.user?.fullName || detailAssignment.teacher?.fullName || '—'}</InfoField>
              </div>

              {detailError && <ErrorBanner onClose={() => setDetailError('')}>{detailError}</ErrorBanner>}

              {detailLoading ? (
                <SkeletonTable rows={4} cols={2} />
              ) : detailStats ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-surface-200 bg-surface-50 p-3 text-center">
                      <p className="text-lg font-bold text-slate-800">{detailSubmissionCount}</p>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Learners</p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center">
                      <p className="text-lg font-bold text-emerald-700">{detailSubmittedCount}</p>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-600">Submitted</p>
                    </div>
                    <div className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-center">
                      <p className="text-lg font-bold text-brand-700">{detailGradedCount}</p>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-brand-600">Graded</p>
                    </div>
                  </div>

                  {detailSubmissionCount > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
                        <span>Submission progress</span>
                        <span>{Math.round((detailSubmittedCount / detailSubmissionCount) * 100)}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-200">
                        <div
                          className="h-full rounded-full bg-brand-500 transition-all"
                          style={{ width: `${Math.round((detailSubmittedCount / detailSubmissionCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Learner Submissions</p>
                    {detailSubmissionCount === 0 ? (
                      <p className="rounded-xl border border-dashed border-surface-200 px-3 py-4 text-sm text-slate-400">
                        No learners are enrolled in this class yet.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {[...detailSubmissions]
                          .sort((a, b) => {
                            if (a.submitted !== b.submitted) return a.submitted ? -1 : 1
                            return (a.student?.fullName ?? '').localeCompare(b.student?.fullName ?? '')
                          })
                          .map(sub => (
                            <li key={sub.id} className="flex items-center gap-3 rounded-xl border border-surface-200 px-3 py-2.5">
                              <PersonAvatar name={sub.student?.fullName} size="sm" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-slate-800">
                                  {sub.student?.fullName ?? 'Learner'}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  {sub.submitted ? (
                                    <Badge variant="success">Submitted</Badge>
                                  ) : (
                                    <Badge variant="warning">Pending</Badge>
                                  )}
                                  {sub.grade && <Badge variant="info">Grade: {sub.grade}</Badge>}
                                </div>
                              </div>
                              {sub.submitted && (
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setViewingSubmission(sub)}
                                    className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
                                    aria-label={`View submission from ${sub.student?.fullName ?? 'learner'}`}
                                    title="View submission"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openGradeModal(sub)}
                                    className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
                                    aria-label={`Grade submission from ${sub.student?.fullName ?? 'learner'}`}
                                    title={sub.grade ? 'Update grade' : 'Grade submission'}
                                  >
                                    <Edit2 className="h-4 w-4" />
                                  </button>
                                </div>
                              )}
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          )
        )}
      </DetailDrawer>

      <Modal
        isOpen={Boolean(viewingSubmission)}
        onClose={() => setViewingSubmission(null)}
        title={viewingSubmission ? `Submission · ${viewingSubmission.student?.fullName ?? 'Learner'}` : 'Submission'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setViewingSubmission(null)}>Close</Button>,
          viewingSubmission && (
            <Button key="g" onClick={() => openGradeModal(viewingSubmission)}>
              <Edit2 className="h-4 w-4" />{viewingSubmission.grade ? 'Update Grade' : 'Grade Submission'}
            </Button>
          ),
        ]}
      >
        {viewingSubmission && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <PersonAvatar name={viewingSubmission.student?.fullName} />
              <div className="min-w-0">
                <p className="font-semibold text-slate-800">{viewingSubmission.student?.fullName ?? 'Learner'}</p>
                <p className="text-xs text-slate-400">
                  {viewingSubmission.student?.admissionNo ? `${viewingSubmission.student.admissionNo} · ` : ''}
                  Submitted {formatDateTime(viewingSubmission.submittedAt)}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Written Response</p>
              {viewingSubmission.submission ? (
                <div className="max-h-64 overflow-y-auto whitespace-pre-line rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 text-sm leading-relaxed text-slate-700">
                  {viewingSubmission.submission}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-surface-200 px-4 py-3 text-sm italic text-slate-400">
                  No written response was provided.
                </p>
              )}
            </div>

            {viewingSubmission.submissionUrl && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDownloadSubmission(detailAssignment?.id, viewingSubmission.studentId, `view-${viewingSubmission.studentId}`)}
                disabled={downloadingKey === `view-${viewingSubmission.studentId}`}
              >
                <Download className="h-4 w-4" />
                {downloadingKey === `view-${viewingSubmission.studentId}` ? 'Downloading…' : 'Download attached file'}
              </Button>
            )}

            {(viewingSubmission.grade || viewingSubmission.feedback) && (
              <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Current Grade</p>
                {viewingSubmission.grade && (
                  <p className="mt-1 text-sm font-semibold text-brand-800">{viewingSubmission.grade}</p>
                )}
                {viewingSubmission.feedback && (
                  <p className="mt-1 whitespace-pre-line text-sm text-brand-800">{viewingSubmission.feedback}</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(gradingSubmission)}
        onClose={() => { if (!gradeSaving) { setGradingSubmission(null); setGradeError('') } }}
        title={gradingSubmission ? `Grade Submission · ${gradingSubmission.student?.fullName ?? 'Learner'}` : 'Grade Submission'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => { setGradingSubmission(null); setGradeError('') }} disabled={gradeSaving}>Cancel</Button>,
          <Button key="s" type="submit" form="grade-form" disabled={gradeSaving}>
            {gradeSaving ? 'Saving…' : 'Save Grade'}
          </Button>,
        ]}
      >
        {gradeError && <div className="mb-4"><ErrorBanner onClose={() => setGradeError('')}>{gradeError}</ErrorBanner></div>}
        <form id="grade-form" onSubmit={handleGradeSubmit} className="space-y-4">
          {gradingSubmission?.submission && (
            <div className="max-h-32 overflow-y-auto whitespace-pre-line rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 text-sm text-slate-600">
              {gradingSubmission.submission}
            </div>
          )}
          <Input
            label="Grade"
            value={gradeForm.grade}
            onChange={event => { setGradeForm(prev => ({ ...prev, grade: event.target.value })); if (gradeError) setGradeError('') }}
            maxLength={20}
            placeholder="e.g. A, 85%, Exceeds expectations"
            hint="A short grade or mark shown to the learner and parent."
          />
          <TextArea
            label="Feedback (optional)"
            rows={4}
            value={gradeForm.feedback}
            onChange={event => { setGradeForm(prev => ({ ...prev, feedback: event.target.value })); if (gradeError) setGradeError('') }}
            placeholder="Share strengths and areas to improve…"
          />
        </form>
      </Modal>

      <Modal
        isOpen={showModal}
        onClose={() => { if (!saving) setShowModal(false) }}
        title={editingId ? 'Edit Assignment' : 'New Assignment'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</Button>,
          <Button key="s" type="submit" form="assignment-form" disabled={saving}>
            {saving ? 'Saving…' : editingId ? 'Update Assignment' : 'Create Assignment'}
          </Button>,
        ]}
      >
        {modalError && <div className="mb-4"><ErrorBanner onClose={() => setModalError('')}>{modalError}</ErrorBanner></div>}
        {!editingId && (
          <div className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700">
            Creating an assignment automatically adds every learner currently enrolled in the selected class.
          </div>
        )}
        <form id="assignment-form" onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Title"
            value={form.title}
            onChange={event => setForm({ ...form, title: event.target.value })}
            required
            placeholder="e.g. Mathematics Revision Exercise 1"
          />
          <TextArea
            label="Description"
            rows={4}
            value={form.description}
            onChange={event => setForm({ ...form, description: event.target.value })}
            required
            placeholder="Explain what learners need to do and how they should submit it."
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Class"
              value={form.classId}
              onChange={event => setForm({ ...form, classId: event.target.value })}
              options={classes.map(cls => ({
                value: String(cls.id),
                label: cls.grade ? `${cls.name} (${formatGrade(cls.grade)})` : cls.name,
              }))}
              placeholder={classes.length ? 'Select class' : 'No classes available'}
              required
              disabled={Boolean(editingId)}
              hint={editingId ? 'Class cannot be changed after creation.' : undefined}
            />
            <Select
              label="Term"
              value={form.term}
              onChange={event => setForm({ ...form, term: event.target.value })}
              options={[1, 2, 3].map(term => ({ value: String(term), label: `Term ${term}` }))}
              placeholder="Select term"
              required
            />
          </div>
          {user?.role === 'ADMIN' && (
            <SearchSelect
              label="Teacher"
              required
              value={form.teacherId}
              onChange={value => { setForm(prev => ({ ...prev, teacherId: value })); if (modalError) setModalError('') }}
              options={teachers.map(teacher => ({
                value: String(teacher.id),
                label: teacher.fullName,
                sublabel: [teacher.subject, teacher.email].filter(Boolean).join(' · '),
              }))}
              placeholder={teachers.length ? 'Search and select teacher…' : 'No teachers available'}
              disabled={Boolean(editingId)}
              error={editingId ? 'Teacher cannot be changed after creation.' : undefined}
            />
          )}
          <Input
            label="Due Date"
            type="date"
            value={form.dueDate}
            onChange={event => setForm({ ...form, dueDate: event.target.value })}
            required
            min={!editingId || form.dueDate !== originalDueDate ? tomorrowLocalISO() : undefined}
            hint={editingId ? 'Keep the current date or choose a future date.' : 'Must be after today.'}
          />
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Assignment"
        confirmLabel="Delete Assignment"
        message={`Delete "${deleteTarget?.title ?? ''}"? All learner submissions and grades for this assignment will be permanently removed.`}
      />
    </Layout>
  )
}
