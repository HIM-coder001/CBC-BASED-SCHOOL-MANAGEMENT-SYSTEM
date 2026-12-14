import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, TextArea, Modal, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DirectorySearch,
  ErrorBanner,
  PersonAvatar,
  StudentPicker,
} from '../components/directory'
import { examAPI, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { useActivePeriod } from '../utils/useActivePeriod'
import { notifySuccess, notifyError } from '../utils/toast'
import { Plus, Trash2, TrendingUp, FileSpreadsheet, FilePlus2 } from 'lucide-react'

const EXAM_TYPES = [
  { value: 'MOCK', label: 'Mock', badge: 'brand' },
  { value: 'KCSE', label: 'KCSE', badge: 'purple' },
  { value: 'INTERNAL', label: 'Internal', badge: 'info' },
]
const TYPE_LABEL = Object.fromEntries(EXAM_TYPES.map(type => [type.value, type.label]))
const TYPE_BADGE = Object.fromEntries(EXAM_TYPES.map(type => [type.value, type.badge]))
const TERM_OPTIONS = [
  { value: '1', label: 'Term 1' },
  { value: '2', label: 'Term 2' },
  { value: '3', label: 'Term 3' },
]

const emptySessionForm = (period = {}) => ({
  name: '',
  type: 'MOCK',
  year: String(period.year ?? new Date().getFullYear()),
  term: period.term ? String(period.term) : '',
  subjects: '',
})

const emptyResultForm = {
  studentId: '',
  sessionId: '',
  subjectId: '',
  score: '',
}

const scoreToGrade = (score) => {
  if (score >= 80) return { grade: 'A', points: 12 }
  if (score >= 75) return { grade: 'A-', points: 11 }
  if (score >= 70) return { grade: 'B+', points: 10 }
  if (score >= 65) return { grade: 'B', points: 9 }
  if (score >= 60) return { grade: 'B-', points: 8 }
  if (score >= 55) return { grade: 'C+', points: 7 }
  if (score >= 50) return { grade: 'C', points: 6 }
  if (score >= 45) return { grade: 'C-', points: 5 }
  if (score >= 40) return { grade: 'D+', points: 4 }
  if (score >= 35) return { grade: 'D', points: 3 }
  if (score >= 30) return { grade: 'D-', points: 2 }
  return { grade: 'E', points: 1 }
}

const PAGE_SIZE = 8
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

export default function Exams() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const staff = ['ADMIN', 'TEACHER'].includes(user?.role)
  const { period } = useActivePeriod(staff)

  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [page, setPage] = useState(1)

  const [showSessionModal, setShowSessionModal] = useState(false)
  const [sessionForm, setSessionForm] = useState(() => emptySessionForm())
  const [sessionSaving, setSessionSaving] = useState(false)
  const [sessionError, setSessionError] = useState('')

  const [showResultModal, setShowResultModal] = useState(false)
  const [resultForm, setResultForm] = useState(emptyResultForm)
  const [resultSaving, setResultSaving] = useState(false)
  const [resultError, setResultError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [analysisSession, setAnalysisSession] = useState(null)
  const [analysisData, setAnalysisData] = useState([])
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const analysisRequestRef = useRef(0)

  const fetchSessions = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await examAPI.getSessions()
      setSessions(Array.isArray(data.data) ? data.data : [])
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load exam sessions.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchSessions() }, [fetchSessions])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const typeCounts = useMemo(() => {
    const counts = { ALL: sessions.length }
    for (const type of EXAM_TYPES) counts[type.value] = 0
    for (const session of sessions) {
      if (counts[session.type] != null) counts[session.type] += 1
    }
    return counts
  }, [sessions])

  const filtered = useMemo(() => {
    const q = debouncedSearch.toLowerCase()
    return sessions.filter(session => {
      if (typeFilter && session.type !== typeFilter) return false
      if (!q) return true
      const haystack = [
        session.name,
        session.type,
        TYPE_LABEL[session.type],
        session.year,
        session.term ? `term ${session.term}` : '',
        ...(session.subjects ?? []).map(subject => subject.name),
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(q)
    })
  }, [sessions, debouncedSearch, typeFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const totalResults = useMemo(
    () => sessions.reduce((sum, session) => sum + (session._count?.results ?? 0), 0),
    [sessions]
  )
  const sessionsWithSubjects = useMemo(
    () => sessions.filter(session => (session.subjects?.length ?? 0) > 0),
    [sessions]
  )
  const hasFilters = Boolean(search.trim() || typeFilter)

  const activeFilters = []
  if (search.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: "${search.trim()}"`,
      onRemove: () => { setSearch(''); setPage(1) },
    })
  }
  if (typeFilter) {
    activeFilters.push({
      key: 'type',
      label: `Type: ${TYPE_LABEL[typeFilter] ?? typeFilter}`,
      onRemove: () => { setTypeFilter(''); setPage(1) },
    })
  }

  const clearFilters = () => {
    setSearch('')
    setTypeFilter('')
    setPage(1)
  }

  const openSessionModal = () => {
    setSessionError('')
    setSessionForm(emptySessionForm(period))
    setShowSessionModal(true)
  }

  const parsedSubjects = useMemo(() => {
    const seen = new Set()
    const list = []
    for (const raw of sessionForm.subjects.split(',')) {
      const value = raw.trim()
      if (!value) continue
      const key = value.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      list.push(value)
    }
    return list
  }, [sessionForm.subjects])

  const handleCreateSession = async (event) => {
    event.preventDefault()
    setSessionError('')
    if (!sessionForm.name.trim()) {
      setSessionError('Session name is required.')
      return
    }
    const year = Number(sessionForm.year)
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setSessionError('Enter a valid exam year between 2000 and 2100.')
      return
    }
    if (parsedSubjects.length === 0) {
      setSessionError('Add at least one subject so results can be recorded for this session.')
      return
    }
    setSessionSaving(true)
    try {
      await examAPI.createSession({
        name: sessionForm.name.trim(),
        type: sessionForm.type,
        year,
        term: sessionForm.term || null,
        subjects: parsedSubjects,
      })
      setShowSessionModal(false)
      notifySuccess('Exam session created successfully.')
      await fetchSessions()
    } catch (err) {
      setSessionError(apiErrorMessage(err, 'Failed to create session.'))
    } finally {
      setSessionSaving(false)
    }
  }

  const openResultModal = (sessionId = '') => {
    setResultError('')
    setResultForm({ ...emptyResultForm, sessionId: sessionId ? String(sessionId) : '' })
    setShowResultModal(true)
  }

  const selectedSession = sessions.find(session => String(session.id) === String(resultForm.sessionId))
  const selectedSessionHasSubjects = (selectedSession?.subjects?.length ?? 0) > 0
  const parsedScore = resultForm.score === '' ? null : Number(resultForm.score)
  const gradePreview = parsedScore != null && !Number.isNaN(parsedScore) && parsedScore >= 0 && parsedScore <= 100
    ? scoreToGrade(parsedScore)
    : null

  const handleRecordResult = async (event) => {
    event.preventDefault()
    setResultError('')
    if (!resultForm.sessionId) {
      setResultError('Select an exam session.')
      return
    }
    if (!selectedSession?.subjects?.length) {
      setResultError('This session has no subjects. Create a new session with subjects before recording results.')
      return
    }
    if (!resultForm.subjectId) {
      setResultError('Select a subject.')
      return
    }
    if (!resultForm.studentId) {
      setResultError('Select a learner.')
      return
    }
    if (resultForm.score === '' || parsedScore == null || Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      setResultError('Score must be between 0 and 100.')
      return
    }
    const subject = selectedSession.subjects.find(item => String(item.id) === String(resultForm.subjectId))
    if (!subject) {
      setResultError('Selected subject was not found in this session.')
      return
    }
    setResultSaving(true)
    try {
      await examAPI.recordResult({
        studentId: Number(resultForm.studentId),
        examSessionId: Number(resultForm.sessionId),
        examSubjectId: subject.id,
        score: parsedScore,
      })
      setShowResultModal(false)
      notifySuccess('Result recorded successfully.')
      await fetchSessions()
    } catch (err) {
      setResultError(apiErrorMessage(err, 'Failed to record result.'))
    } finally {
      setResultSaving(false)
    }
  }

  const handleDeleteSession = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await examAPI.deleteSession(deleteTarget.id)
      if (analysisSession?.id === deleteTarget.id) closeAnalysis()
      setDeleteTarget(null)
      notifySuccess('Exam session deleted successfully.')
      await fetchSessions()
    } catch (err) {
      setDeleteTarget(null)
      notifyError(apiErrorMessage(err, 'Failed to delete session.'))
    } finally {
      setDeleting(false)
    }
  }

  const closeAnalysis = () => {
    analysisRequestRef.current += 1
    setAnalysisSession(null)
    setAnalysisData([])
    setAnalysisError('')
    setAnalysisLoading(false)
  }

  const openAnalysis = async (session) => {
    const requestId = ++analysisRequestRef.current
    setAnalysisSession(session)
    setAnalysisData([])
    setAnalysisError('')
    setAnalysisLoading(true)
    try {
      const { data } = await examAPI.getAnalysis(session.id)
      if (requestId !== analysisRequestRef.current) return
      setAnalysisData(Array.isArray(data.data) ? data.data : [])
    } catch (err) {
      if (requestId !== analysisRequestRef.current) return
      setAnalysisError(apiErrorMessage(err, 'Failed to load analysis.'))
    } finally {
      if (requestId === analysisRequestRef.current) setAnalysisLoading(false)
    }
  }

  const sortedAnalysis = useMemo(
    () => [...analysisData].sort((a, b) => (b.meanScore ?? 0) - (a.meanScore ?? 0)),
    [analysisData]
  )
  const averageMean = analysisData.length > 0
    ? analysisData.reduce((sum, item) => sum + (item.meanScore ?? 0), 0) / analysisData.length
    : 0

  const renderActions = (session) => {
    const hasSubjects = (session.subjects?.length ?? 0) > 0
    return (
      <div className="flex items-center justify-end gap-1" onClick={event => event.stopPropagation()}>
        <button
          type="button"
          onClick={() => openAnalysis(session)}
          className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
          aria-label={`View analysis for ${session.name}`}
          title="View analysis"
        >
          <TrendingUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => openResultModal(session.id)}
          disabled={!hasSubjects}
          className={`${ICON_ACTION} ${hasSubjects ? 'hover:bg-brand-50 hover:text-brand-600' : 'cursor-not-allowed opacity-40'}`}
          aria-label={hasSubjects ? `Record result for ${session.name}` : `Cannot record results for ${session.name}: no subjects`}
          title={hasSubjects ? 'Record result' : 'Add subjects to this session before recording results'}
        >
          <FilePlus2 className="h-4 w-4" />
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setDeleteTarget(session)}
            className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
            aria-label={`Delete session ${session.name}`}
            title="Delete session"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    )
  }

  const renderSessionSummary = (session) => {
    const subjects = session.subjects ?? []
    if (subjects.length === 0) {
      return <span className="text-xs italic text-slate-400">No subjects added</span>
    }
    const names = subjects.map(subject => subject.name)
    return (
      <p className="line-clamp-1 text-xs text-slate-400" title={names.join(', ')}>
        {names.slice(0, 3).join(', ')}{names.length > 3 ? ` +${names.length - 3} more` : ''}
      </p>
    )
  }

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="KCSE Exams"
          subtitle={`${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} · ${totalResults} ${totalResults === 1 ? 'result' : 'results'} recorded`}
          actions={staff && (
            <>
              <Button
                variant="secondary"
                onClick={() => openResultModal()}
                disabled={sessionsWithSubjects.length === 0}
                title={sessionsWithSubjects.length === 0 ? 'Create an exam session with subjects first' : undefined}
              >
                <FilePlus2 className="h-4 w-4" />Record Result
              </Button>
              {isAdmin && (
                <Button onClick={openSessionModal}><Plus className="h-4 w-4" />New Session</Button>
              )}
            </>
          )}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { setTypeFilter(''); setPage(1) }}
                aria-pressed={!typeFilter}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  !typeFilter
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                }`}
              >
                All sessions
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">
                  {typeCounts.ALL}
                </span>
              </button>
              {EXAM_TYPES.map(type => {
                const active = typeFilter === type.value
                return (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => { setTypeFilter(type.value); setPage(1) }}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-full border px-2 py-1.5 text-xs font-medium transition-colors ${
                      active ? 'border-brand-300 bg-brand-50' : 'border-surface-200 bg-white hover:bg-surface-50'
                    }`}
                  >
                    <Badge variant={type.badge}>{type.label}</Badge>
                    <span className="pr-1 text-[11px] font-semibold text-slate-500">{typeCounts[type.value]}</span>
                  </button>
                )
              })}
            </div>

            <DirectorySearch
              value={search}
              onChange={setSearch}
              placeholder="Search session name, subject or year…"
              className="sm:max-w-sm"
            />
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? (
            <SkeletonTable rows={4} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title={hasFilters ? 'No exam sessions match your filters' : 'No exam sessions yet'}
              description={hasFilters
                ? 'Try adjusting or clearing your filters.'
                : isAdmin
                  ? 'Create an exam session with its subjects, then record learner results and review analysis.'
                  : 'An administrator must create the first exam session before results can be recorded.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : isAdmin && <Button onClick={openSessionModal}><Plus className="h-4 w-4" />New Session</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Session</th>
                      <th>Type</th>
                      <th>Period</th>
                      <th>Results</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(session => (
                      <tr key={session.id} className="cursor-pointer" onClick={() => openAnalysis(session)}>
                        <td>
                          <div className="min-w-[220px] max-w-[360px]">
                            <p className="truncate font-medium text-slate-800">{session.name}</p>
                            {renderSessionSummary(session)}
                          </div>
                        </td>
                        <td>
                          <Badge variant={TYPE_BADGE[session.type] ?? 'gray'}>
                            {TYPE_LABEL[session.type] ?? session.type}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap text-slate-500">
                          {session.year}{session.term ? ` · Term ${session.term}` : ''}
                        </td>
                        <td>
                          <span className={`text-sm ${(session._count?.results ?? 0) > 0 ? 'font-medium text-slate-700' : 'text-slate-400'}`}>
                            {session._count?.results ?? 0} {(session._count?.results ?? 0) === 1 ? 'result' : 'results'}
                          </span>
                        </td>
                        <td className="text-right">{renderActions(session)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {visible.map(session => (
                  <div
                    key={session.id}
                    className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                    onClick={() => openAnalysis(session)}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <FileSpreadsheet className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-800">{session.name}</p>
                        <p className="text-xs text-slate-500">
                          {session.year}{session.term ? ` · Term ${session.term}` : ''}
                        </p>
                      </div>
                      {renderActions(session)}
                    </div>
                    <div className="mt-3 space-y-1.5 pl-[3.25rem]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={TYPE_BADGE[session.type] ?? 'gray'}>
                          {TYPE_LABEL[session.type] ?? session.type}
                        </Badge>
                        <Badge variant="gray">
                          {session._count?.results ?? 0} {(session._count?.results ?? 0) === 1 ? 'result' : 'results'}
                        </Badge>
                        <Badge variant="gray">{session.subjects?.length ?? 0} {session.subjects?.length === 1 ? 'subject' : 'subjects'}</Badge>
                      </div>
                      {renderSessionSummary(session)}
                    </div>
                  </div>
                ))}
              </div>

              <Pagination
                totalItems={filtered.length}
                currentPage={page}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                summary={`${sessions.length} total`}
              />
            </>
          )}
        </Card>
      </div>

      <Modal
        isOpen={showSessionModal}
        onClose={() => { if (!sessionSaving) setShowSessionModal(false) }}
        title="New Exam Session"
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowSessionModal(false)} disabled={sessionSaving}>Cancel</Button>,
          <Button key="s" type="submit" form="exam-session-form" disabled={sessionSaving}>
            {sessionSaving ? 'Creating…' : 'Create Session'}
          </Button>,
        ]}
      >
        {sessionError && <div className="mb-4"><ErrorBanner onClose={() => setSessionError('')}>{sessionError}</ErrorBanner></div>}
        <form id="exam-session-form" onSubmit={handleCreateSession} className="space-y-4">
          <Input
            label="Session Name"
            value={sessionForm.name}
            onChange={event => setSessionForm({ ...sessionForm, name: event.target.value })}
            required
            maxLength={200}
            placeholder="e.g. KCSE 2026 or Term 2 Mock"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Type"
              value={sessionForm.type}
              onChange={event => setSessionForm({ ...sessionForm, type: event.target.value })}
              options={EXAM_TYPES.map(type => ({ value: type.value, label: type.label }))}
              placeholder="Select type"
              required
            />
            <Input
              label="Year"
              type="number"
              min="2000"
              max="2100"
              step="1"
              value={sessionForm.year}
              onChange={event => setSessionForm({ ...sessionForm, year: event.target.value })}
              required
            />
            <Select
              label="Term (optional)"
              value={sessionForm.term}
              onChange={event => setSessionForm({ ...sessionForm, term: event.target.value })}
              options={TERM_OPTIONS}
              placeholder="No term"
            />
          </div>
          <div className="space-y-1.5">
            <TextArea
              label="Subjects"
              rows={3}
              value={sessionForm.subjects}
              onChange={event => setSessionForm({ ...sessionForm, subjects: event.target.value })}
              required
              placeholder="e.g. Mathematics, English, Kiswahili, Integrated Science"
            />
            <p className="text-xs text-slate-400">Separate subjects with commas. Add at least one subject so results can be recorded.</p>
            {parsedSubjects.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {parsedSubjects.map(subject => (
                  <Badge key={subject} variant="brand">{subject}</Badge>
                ))}
              </div>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showResultModal}
        onClose={() => { if (!resultSaving) setShowResultModal(false) }}
        title="Record Result"
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowResultModal(false)} disabled={resultSaving}>Cancel</Button>,
          <Button
            key="s"
            type="submit"
            form="exam-result-form"
            disabled={resultSaving || (Boolean(resultForm.sessionId) && !selectedSessionHasSubjects)}
          >
            {resultSaving ? 'Recording…' : 'Record Result'}
          </Button>,
        ]}
      >
        {resultError && <div className="mb-4"><ErrorBanner onClose={() => setResultError('')}>{resultError}</ErrorBanner></div>}
        <form id="exam-result-form" onSubmit={handleRecordResult} className="space-y-4">
          <Select
            label="Exam Session"
            value={resultForm.sessionId}
            onChange={event => {
              setResultForm(prev => ({ ...prev, sessionId: event.target.value, subjectId: '' }))
              if (resultError) setResultError('')
            }}
            options={sessions.map(session => ({
              value: String(session.id),
              label: `${session.name} · ${session.year}${session.term ? ` Term ${session.term}` : ''} (${session.subjects?.length ?? 0} subjects)`,
            }))}
            placeholder="Select exam session"
            required
          />
          {selectedSession && !selectedSessionHasSubjects && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              This session has no subjects, so results cannot be recorded. Create a new session with subjects instead.
            </div>
          )}
          {selectedSessionHasSubjects && (
            <Select
              label="Subject"
              value={resultForm.subjectId}
              onChange={event => {
                setResultForm(prev => ({ ...prev, subjectId: event.target.value }))
                if (resultError) setResultError('')
              }}
              options={selectedSession.subjects.map(subject => ({ value: String(subject.id), label: subject.name }))}
              placeholder="Select subject"
              required
            />
          )}
          <StudentPicker
            label="Learner"
            required
            value={resultForm.studentId}
            onChange={value => {
              setResultForm(prev => ({ ...prev, studentId: value }))
              if (resultError) setResultError('')
            }}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
            <Input
              label="Score (0–100)"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={resultForm.score}
              onChange={event => {
                setResultForm(prev => ({ ...prev, score: event.target.value }))
                if (resultError) setResultError('')
              }}
              required
              placeholder="e.g. 76.5"
            />
            <div className="sm:pt-6">
              {gradePreview ? (
                <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
                  <span className="font-semibold">Grade preview:</span> {gradePreview.grade} · {gradePreview.points} points
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-surface-200 px-4 py-3 text-sm text-slate-400">
                  Enter a score to preview the grade and points.
                </div>
              )}
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(analysisSession)}
        onClose={closeAnalysis}
        title={analysisSession ? `Analysis · ${analysisSession.name}` : 'Analysis'}
        size="xl"
        actions={[<Button key="c" variant="secondary" onClick={closeAnalysis}>Close</Button>]}
      >
        {analysisLoading ? (
          <SkeletonTable rows={4} cols={4} />
        ) : analysisError ? (
          <ErrorBanner onClose={() => setAnalysisError('')}>{analysisError}</ErrorBanner>
        ) : analysisData.length === 0 ? (
          <div className="rounded-xl border border-dashed border-surface-200 px-4 py-8 text-center">
            <TrendingUp className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">No results recorded yet</p>
            <p className="mt-1 text-xs text-slate-400">Record results for this session to see learner performance analysis.</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-surface-200 bg-surface-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Learners with results</p>
                <p className="mt-1 text-xl font-bold text-slate-800">{analysisData.length}</p>
              </div>
              <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">Average mean score</p>
                <p className="mt-1 text-xl font-bold text-brand-700">{averageMean.toFixed(1)}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600">Top mean score</p>
                <p className="mt-1 text-xl font-bold text-emerald-700">
                  {sortedAnalysis[0]?.meanScore != null ? Number(sortedAnalysis[0].meanScore).toFixed(1) : '—'}
                </p>
              </div>
            </div>

            <ul className="space-y-3">
              {sortedAnalysis.map((item, index) => (
                <li key={item.student?.id ?? index} className="rounded-xl border border-surface-200 p-4">
                  <div className="flex items-start gap-3">
                    <PersonAvatar name={item.student?.fullName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-800">{item.student?.fullName ?? 'Learner'}</p>
                      <p className="text-xs text-slate-400">{item.student?.class?.name ?? 'Unassigned class'}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-slate-800">
                        {item.meanScore != null ? Number(item.meanScore).toFixed(1) : '—'}
                        <span className="ml-0.5 text-[11px] font-medium text-slate-400">mean</span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {item.totalPoints} pts · {item.subjects?.length ?? 0} {(item.subjects?.length ?? 0) === 1 ? 'subject' : 'subjects'}
                      </p>
                    </div>
                  </div>
                  {(item.subjects?.length ?? 0) > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.subjects.map(result => (
                        <span
                          key={result.id ?? `${result.examSubjectId}-${result.examSubject?.name}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-surface-200 bg-surface-50 px-2 py-1 text-xs"
                        >
                          <span className="text-slate-500">{result.examSubject?.name ?? 'Subject'}</span>
                          <span className="font-semibold text-slate-800">{result.score}</span>
                          <span className="font-medium text-brand-600">{result.grade}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        onConfirm={handleDeleteSession}
        loading={deleting}
        title="Delete Exam Session"
        confirmLabel="Delete Session"
        message={`Delete "${deleteTarget?.name ?? ''}"? All subjects and recorded results for this session will be permanently removed.`}
      />
    </Layout>
  )
}
