import { useState, useEffect, useMemo, useRef } from 'react'
import Layout from '../components/Layout'
import BulkReportCardsModal from '../components/BulkReportCardsModal'
import { Card, Button, Input, Select, Modal, Alert, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import { reportCardAPI, exportAPI, classAPI, studentAPI, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { useActivePeriod } from '../utils/useActivePeriod'
import { notifySuccess } from '../utils/toast'
import { gradeRank, gradeSelectLabel, pathwayLabel } from '../utils/cbc'
import { FileText, Plus, Download, GraduationCap, Trash2, Search, Check, Users } from 'lucide-react'

const GRADE_BADGE  = { A: 'success', B: 'info', C: 'warning', D: 'danger' }
const GRADE_LABEL  = { A: 'Excellent', B: 'Good', C: 'Satisfactory', D: 'Needs Improvement' }
const BAND_BADGE   = { EE: 'success', ME: 'info', AE: 'warning', BE: 'danger' }
const EMPTY_FORM   = { studentId: '', term: '', year: '', teacherRemark: '', principalRemark: '' }
const EMPTY_FILTERS = { grade: '', classId: '', term: '', year: '', search: '' }
const CARDS_PAGE_SIZE = 25
const STUDENT_PICKER_LIMIT = 50

const classOptionLabel = (cls) => `${cls.name}${cls.pathway ? ` · ${pathwayLabel(cls.pathway)}` : ''}`

export default function ReportCards() {
  const { user } = useAuthStore()
  const isAdmin   = user?.role === 'ADMIN'
  const isTeacher = user?.role === 'TEACHER'
  const isStudent = user?.role === 'STUDENT'
  const isParent  = user?.role === 'PARENT'
  const canGenerate = isAdmin || isTeacher
  const { period } = useActivePeriod(canGenerate)

  const [cards, setCards]       = useState([])
  const [classes, setClasses]   = useState([])
  const [loading, setLoading]   = useState(true)
  const [cardsError, setCardsError] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [showBulkModal, setShowBulkModal] = useState(false)
  const [error, setError]       = useState('')
  const [modalError, setModalError] = useState('')
  const [generating, setGenerating] = useState(false)
  const [deleteId, setDeleteId] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  // list filters
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [activeFilterCount, setActiveFilterCount] = useState(0)
  const [page, setPage] = useState(1)
  const lastQueryRef = useRef({})

  // generate modal learner picker
  const [pickGrade, setPickGrade] = useState('')
  const [pickClassId, setPickClassId] = useState('')
  const [studentQuery, setStudentQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [studentOptions, setStudentOptions] = useState([])
  const [studentTotal, setStudentTotal] = useState(0)
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [studentsError, setStudentsError] = useState('')
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [pickerReloadKey, setPickerReloadKey] = useState(0)

  useEffect(() => {
    fetchCards({})
  }, [user])

  const loadClasses = async () => {
    try {
      const { data } = await classAPI.getAll()
      setClasses(data?.data ?? [])
    } catch {
      setClasses([])
    }
  }

  useEffect(() => {
    if (canGenerate) loadClasses()
  }, [canGenerate])

  const uniqueGrades = useMemo(
    () => [...new Set(classes.map(c => c.grade).filter(Boolean))].sort((a, b) => (
      gradeRank(a) - gradeRank(b) || String(a).localeCompare(String(b))
    )),
    [classes]
  )

  const filterClasses = useMemo(
    () => (filters.grade ? classes.filter(c => c.grade === filters.grade) : classes),
    [classes, filters.grade]
  )

  const pickerClasses = useMemo(
    () => (pickGrade ? classes.filter(c => c.grade === pickGrade) : classes),
    [classes, pickGrade]
  )

  const fetchCards = async (params = {}) => {
    const query = {}
    Object.entries(params).forEach(([key, value]) => {
      if (value !== '' && value != null) query[key] = value
    })
    lastQueryRef.current = query
    try {
      setLoading(true)
      setCardsError('')
      const { data } = await reportCardAPI.getAll(query)
      setCards(data.data ?? [])
      setActiveFilterCount(Object.keys(query).length)
    } catch (err) {
      setCards([])
      setCardsError(apiErrorMessage(err, 'Failed to load report cards.'))
    }
    finally { setLoading(false) }
  }

  const applyFilters = (e) => {
    e?.preventDefault()
    setPage(1)
    fetchCards(filters)
  }

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS)
    setPage(1)
    fetchCards({})
  }

  const handleFilterGradeChange = (value) => {
    setFilters(prev => ({ ...prev, grade: value, classId: '' }))
  }

  const resetPickerSelection = () => {
    setSelectedStudent(null)
    setForm(prev => ({ ...prev, studentId: '' }))
  }

  const openGenerateModal = () => {
    setModalError('')
    setForm({ ...EMPTY_FORM, term: period.term, year: period.year })
    setPickGrade('')
    setPickClassId('')
    setStudentQuery('')
    setDebouncedQuery('')
    setStudentOptions([])
    setStudentTotal(0)
    setStudentsError('')
    setSelectedStudent(null)
    setShowModal(true)
    if (classes.length === 0) loadClasses()
  }

  const openBulkModal = () => {
    setError('')
    setShowBulkModal(true)
    if (classes.length === 0) loadClasses()
  }

  // Debounce learner search
  useEffect(() => {
    if (!showModal) return undefined
    const timer = setTimeout(() => setDebouncedQuery(studentQuery.trim()), 300)
    return () => clearTimeout(timer)
  }, [studentQuery, showModal])

  const pickerHasQuery = Boolean(pickGrade || pickClassId || debouncedQuery.length >= 2)

  // Load matching learners on demand (never the whole school)
  useEffect(() => {
    if (!showModal) return undefined
    if (!pickerHasQuery) {
      setStudentOptions([])
      setStudentTotal(0)
      setStudentsError('')
      setStudentsLoading(false)
      return undefined
    }
    let cancelled = false
    const loadStudents = async () => {
      setStudentsLoading(true)
      setStudentsError('')
      try {
        const params = { page: 1, limit: STUDENT_PICKER_LIMIT }
        if (pickGrade) params.grade = pickGrade
        if (pickClassId) params.classId = pickClassId
        if (debouncedQuery) params.search = debouncedQuery
        const { data } = await studentAPI.getAll(params)
        if (cancelled) return
        const payload = data?.data
        setStudentOptions(payload?.students ?? [])
        setStudentTotal(Number(payload?.total ?? 0))
      } catch (err) {
        if (cancelled) return
        setStudentOptions([])
        setStudentTotal(0)
        setStudentsError(apiErrorMessage(err, 'Failed to load students.'))
      } finally {
        if (!cancelled) setStudentsLoading(false)
      }
    }
    loadStudents()
    return () => { cancelled = true }
  }, [showModal, pickGrade, pickClassId, debouncedQuery, pickerHasQuery, pickerReloadKey])

  const handlePickGrade = (value) => {
    setPickGrade(value)
    setPickClassId('')
    resetPickerSelection()
  }

  const handlePickClass = (value) => {
    setPickClassId(value)
    resetPickerSelection()
  }

  const handleStudentQueryChange = (value) => {
    setStudentQuery(value)
    resetPickerSelection()
  }

  const selectStudent = (student) => {
    setSelectedStudent(student)
    setForm(prev => ({ ...prev, studentId: String(student.id) }))
    setModalError('')
  }

  const handleGenerate = async (e) => {
    e.preventDefault()
    setModalError('')
    if (!form.studentId || !form.term || !form.year) {
      setModalError('Student, term, and year are required.')
      return
    }
    setGenerating(true)
    try {
      await reportCardAPI.generate({
        studentId: Number(form.studentId),
        term: form.term,
        year: String(form.year).trim(),
        teacherRemark: form.teacherRemark.trim() || undefined,
        principalRemark: form.principalRemark.trim() || undefined,
      })
      fetchCards(lastQueryRef.current)
      setShowModal(false)
      notifySuccess('Report card generated.')
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to generate report card.'))
    } finally {
      setGenerating(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await reportCardAPI.delete(deleteId)
      setDeleteId(null)
      fetchCards(lastQueryRef.current)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to delete report card.'))
      setDeleteId(null)
    } finally {
      setDeleting(false)
    }
  }

  const handleDownload = async (id) => {
    try {
      const res = await exportAPI.reportCardPDF(id)
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `report-card-${id}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to download PDF. The export service may not be available.'))
    }
  }

  const totalCardPages = Math.max(1, Math.ceil(cards.length / CARDS_PAGE_SIZE))
  const safeCardPage = Math.min(page, totalCardPages)
  const pagedCards = cards.slice((safeCardPage - 1) * CARDS_PAGE_SIZE, safeCardPage * CARDS_PAGE_SIZE)

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Report Cards"
          subtitle={
            isStudent ? 'Your academic term summaries' :
            isParent  ? "Your children's academic summaries" :
            'Generate and manage term report cards'
          }
          actions={canGenerate && (
            <>
              <Button variant="secondary" onClick={openGenerateModal}>
                <Plus className="w-4 h-4" />Single Learner
              </Button>
              <Button onClick={openBulkModal}>
                <Users className="w-4 h-4" />Generate for Class
              </Button>
            </>
          )}
        />

        {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

        {canGenerate && (
          <Card>
            <form onSubmit={applyFilters} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <Select
                label="Grade"
                value={filters.grade}
                onChange={e => handleFilterGradeChange(e.target.value)}
                options={uniqueGrades.map(g => ({ value: g, label: gradeSelectLabel(g) }))}
                placeholder="All grades"
              />
              <Select
                label="Class"
                value={filters.classId}
                onChange={e => setFilters(prev => ({ ...prev, classId: e.target.value }))}
                options={filterClasses.map(c => ({ value: c.id, label: classOptionLabel(c) }))}
                placeholder="All classes"
              />
              <Select
                label="Term"
                value={filters.term}
                onChange={e => setFilters(prev => ({ ...prev, term: e.target.value }))}
                options={[
                  { value: '1', label: 'Term 1' },
                  { value: '2', label: 'Term 2' },
                  { value: '3', label: 'Term 3' },
                ]}
                placeholder="All terms"
              />
              <Input
                label="Year"
                type="number"
                min="2020"
                max="2030"
                placeholder="All years"
                value={filters.year}
                onChange={e => setFilters(prev => ({ ...prev, year: e.target.value }))}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">Search</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={filters.search}
                    onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))}
                    placeholder="Name or admission no…"
                    className="input-field pl-9 w-full"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" className="flex-1">Apply</Button>
                <Button type="button" variant="secondary" onClick={resetFilters}>Reset</Button>
              </div>
            </form>
          </Card>
        )}

        <Card>
          {loading ? (
            <SkeletonTable rows={5} cols={5} />
          ) : cardsError ? (
            <EmptyState
              icon={FileText}
              title="Unable to load report cards"
              description={cardsError}
              action={<Button onClick={() => fetchCards(lastQueryRef.current)}>Try again</Button>}
            />
          ) : cards.length === 0 ? (
            <EmptyState
              icon={FileText}
              title={
                activeFilterCount > 0
                  ? 'No report cards match these filters'
                  : isStudent ? 'No report cards yet' : isParent ? 'No report cards available' : 'No report cards yet'
              }
              description={
                activeFilterCount > 0
                  ? 'Try changing or resetting the filters above.'
                  : isStudent ? 'Your report cards will appear here once generated by your teacher.' :
                    isParent  ? "Your children's report cards will appear here once generated." :
                    'Generate report cards for a whole class or a single learner.'
              }
              action={activeFilterCount === 0 && canGenerate && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button onClick={openBulkModal}>
                    <Users className="w-4 h-4" />Generate for Class
                  </Button>
                  <Button variant="secondary" onClick={openGenerateModal}>
                    <Plus className="w-4 h-4" />Single Learner
                  </Button>
                </div>
              )}
            />
          ) : (
            <>
              {activeFilterCount > 0 && (
                <p className="text-xs text-slate-400 mb-3">
                  Showing {cards.length} matching report card{cards.length === 1 ? '' : 's'}
                </p>
              )}
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Term</th>
                      <th>Year</th>
                      <th>Points</th>
                      <th>Remark</th>
                      <th>{canGenerate ? 'Actions' : 'Download'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedCards.map(c => (
                      <tr key={c.id}>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
                              <GraduationCap className="w-3.5 h-3.5 text-brand-600" />
                            </div>
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800 block truncate">
                                {c.student?.fullName ?? `Student #${c.studentId}`}
                              </span>
                              {c.student?.class?.name && (
                                <span className="text-[11px] text-slate-400">
                                  {c.student.class.name}
                                  {c.student.class.pathway ? ` · ${pathwayLabel(c.student.class.pathway)}` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td><Badge variant="brand">Term {c.term}</Badge></td>
                        <td className="text-slate-500">{c.year}</td>
                        <td>
                          {c.kjsea ? (
                            <div className="flex items-center gap-2">
                              <Badge variant={BAND_BADGE[c.kjsea.meanLevel?.band] ?? 'gray'}>
                                {c.kjsea.totalPoints}/{c.kjsea.maxPoints}
                              </Badge>
                              <span className="text-xs text-slate-400 hidden sm:inline">
                                {c.kjsea.meanLevel ? `${c.kjsea.meanLevel.code} · ${c.kjsea.assessedCount}/${c.kjsea.totalSubjects} areas` : 'No assessments'}
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Badge variant={GRADE_BADGE[c.overallGrade] ?? 'gray'}>
                                {c.overallGrade}
                              </Badge>
                              <span className="text-xs text-slate-400 hidden sm:inline">
                                {GRADE_LABEL[c.overallGrade] ?? ''}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="text-slate-500 text-sm max-w-[180px] truncate">
                          {c.remark ?? '—'}
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleDownload(c.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 px-2.5 py-1.5 rounded-lg transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              PDF
                            </button>
                            {canGenerate && (
                              <button
                                onClick={() => setDeleteId(c.id)}
                                aria-label={`Delete report card for ${c.student?.fullName ?? `student ${c.studentId}`}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-4 text-xs text-slate-500">
                <span>
                  Showing {(safeCardPage - 1) * CARDS_PAGE_SIZE + 1}–{Math.min(safeCardPage * CARDS_PAGE_SIZE, cards.length)} of {cards.length}
                </span>
                {totalCardPages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => setPage(Math.max(1, safeCardPage - 1))}
                      disabled={safeCardPage <= 1}
                    >
                      Prev
                    </Button>
                    <span>Page {safeCardPage} / {totalCardPages}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => setPage(Math.min(totalCardPages, safeCardPage + 1))}
                      disabled={safeCardPage >= totalCardPages}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Bulk generate modal — admin/teacher only */}
      {showBulkModal && (
        <BulkReportCardsModal
          onClose={() => setShowBulkModal(false)}
          classes={classes}
          uniqueGrades={uniqueGrades}
          period={period}
          onGenerated={() => fetchCards(lastQueryRef.current)}
        />
      )}

      {/* Generate modal — admin/teacher only */}
      <Modal
        isOpen={showModal}
        onClose={() => !generating && setShowModal(false)}
        title="Generate Report Card"
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={generating}>Cancel</Button>,
          <Button key="s" onClick={handleGenerate} disabled={generating || !form.studentId || studentsLoading}>
            {generating ? 'Generating…' : 'Generate'}
          </Button>,
        ]}
      >
        {modalError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span className="flex-1">{modalError}</span>
            <button type="button" onClick={() => setModalError('')} className="shrink-0 opacity-60 hover:opacity-100">
              ✕
            </button>
          </div>
        )}

        <div className="bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 mb-4 text-sm text-brand-700">
          The report card uses the learning areas configured for the learner&apos;s CBC band. Each learning area is scored out of 8 KJSEA points, so the maximum depends on the grade (for example, 9 Junior School learning areas = 72 points; Senior School uses core subjects plus the class pathway subjects).
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              Student<span className="text-red-500 ml-0.5">*</span>
            </label>

            {selectedStudent && (
              <div className="flex items-center justify-between gap-3 bg-brand-50 border border-brand-200 rounded-xl px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{selectedStudent.fullName}</p>
                  <p className="text-[11px] text-slate-500">
                    {selectedStudent.admissionNo}
                    {selectedStudent.class?.name ? ` · ${selectedStudent.class.name}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { resetPickerSelection(); setModalError('') }}
                  className="text-xs text-slate-500 hover:text-slate-700 underline underline-offset-2 shrink-0"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Filter by Grade"
                value={pickGrade}
                onChange={e => handlePickGrade(e.target.value)}
                options={uniqueGrades.map(g => ({ value: g, label: gradeSelectLabel(g) }))}
                placeholder="All grades"
              />
              <Select
                label="Filter by Class"
                value={pickClassId}
                onChange={e => handlePickClass(e.target.value)}
                options={pickerClasses.map(c => ({ value: c.id, label: classOptionLabel(c) }))}
                placeholder="All classes"
              />
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={studentQuery}
                onChange={e => handleStudentQueryChange(e.target.value)}
                placeholder="Search learner by name or admission no…"
                className="input-field pl-9 w-full"
              />
            </div>

            <div className="border border-surface-200 rounded-xl overflow-hidden">
              {studentsLoading ? (
                <p className="px-4 py-6 text-sm text-slate-400 text-center">Loading learners…</p>
              ) : studentsError ? (
                <div className="px-4 py-4 flex items-start gap-3 text-sm text-red-700 bg-red-50">
                  <span className="flex-1">{studentsError}</span>
                  <button
                    type="button"
                    onClick={() => setPickerReloadKey(k => k + 1)}
                    className="font-semibold underline underline-offset-2 shrink-0"
                  >
                    Retry
                  </button>
                </div>
              ) : !pickerHasQuery ? (
                <p className="px-4 py-6 text-sm text-slate-400 text-center">
                  Choose a grade or class, or type at least 2 characters to search for a learner.
                </p>
              ) : studentOptions.length === 0 ? (
                <p className="px-4 py-6 text-sm text-slate-400 text-center">No learners match these filters.</p>
              ) : (
                <>
                  <div className="max-h-48 overflow-y-auto divide-y divide-surface-100">
                    {studentOptions.map(student => {
                      const isSelected = String(form.studentId) === String(student.id)
                      return (
                        <button
                          type="button"
                          key={student.id}
                          onClick={() => selectStudent(student)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors ${
                            isSelected ? 'bg-brand-50' : 'hover:bg-surface-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{student.fullName}</p>
                            <p className="text-[11px] text-slate-400">
                              {student.admissionNo}{student.class?.name ? ` · ${student.class.name}` : ''}
                            </p>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-brand-600 shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                  {studentTotal > studentOptions.length && (
                    <p className="px-3 py-2 text-xs text-slate-400 border-t border-surface-100 bg-surface-50">
                      Showing first {studentOptions.length} of {studentTotal} learners. Refine grade, class, or search to narrow results.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Term" required
              value={form.term}
              onChange={e => setForm({...form, term: e.target.value})}
              options={[
                {value:'1', label:'Term 1'},
                {value:'2', label:'Term 2'},
                {value:'3', label:'Term 3'},
              ]}
            />
            <Input
              label="Year" required
              type="number"
              value={form.year}
              onChange={e => setForm({...form, year: e.target.value})}
              placeholder={period.year}
              min="2020"
              max="2030"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Teacher&apos;s Remark (optional)</label>
            <textarea className="input-field resize-y min-h-[70px]" placeholder="e.g. Excellent progress demonstrated across most learning areas…"
              value={form.teacherRemark} onChange={e => setForm({...form, teacherRemark: e.target.value})} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Principal&apos;s Remark (optional)</label>
            <textarea className="input-field resize-y min-h-[70px]" placeholder="e.g. Promoted to the next term. Keep up the good work…"
              value={form.principalRemark} onChange={e => setForm({...form, principalRemark: e.target.value})} />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Report Card"
        message="This will permanently remove the report card. You can generate it again afterward."
      />
    </Layout>
  )
}
