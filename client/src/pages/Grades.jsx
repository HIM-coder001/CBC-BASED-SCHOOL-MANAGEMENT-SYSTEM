import { Fragment, useState, useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { Card, Button, Select, Alert, EmptyState, SkeletonTable, PageHeader, Badge, Modal } from '../components/ui'
import { assessmentAPI, exportAPI, classAPI, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { useActivePeriod } from '../utils/useActivePeriod'
import { notifySuccess } from '../utils/toast'
import {
  formatGrade,
  gradeSelectLabel,
  isSeniorGrade,
  normalizePathway,
  pathwayLabel,
} from '../utils/cbc'
import { BarChart3, Download, Search, ClipboardEdit, ChevronDown, ChevronRight, X, Upload } from 'lucide-react'

// ── Searchable combobox ───────────────────────────────────────────────────
function Combobox({ label, required, value, onChange, options = [], placeholder = 'Type to search…', disabled = false }) {
  const [query, setQuery] = useState('')
  const [open, setOpen]   = useState(false)
  const ref               = useRef(null)

  // Close on outside click
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const selected = options.find(o => String(o.value) === String(value))

  const filtered = useMemo(() => {
    if (!query.trim()) return options
    const q = query.toLowerCase()
    return options.filter(o => o.label.toLowerCase().includes(q))
  }, [options, query])

  const handleSelect = (opt) => {
    onChange(opt.value)
    setQuery('')
    setOpen(false)
  }

  const handleClear = (e) => {
    e.stopPropagation()
    onChange('')
    setQuery('')
  }

  return (
    <div className="space-y-1.5" ref={ref}>
      {label && (
        <label className="block text-sm font-medium text-slate-700">
          {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      <div className="relative">
        <div
          onClick={() => !disabled && setOpen(o => !o)}
          className={`input-field flex items-center justify-between gap-2 cursor-pointer select-none
            ${disabled ? 'bg-surface-100 cursor-not-allowed opacity-60' : 'hover:border-brand-400'}`}
        >
          {open ? (
            <input
              autoFocus
              className="flex-1 bg-transparent outline-none text-sm text-slate-800 placeholder-slate-400"
              placeholder={placeholder}
              value={query}
              onChange={e => setQuery(e.target.value)}
              onClick={e => e.stopPropagation()}
            />
          ) : (
            <span className={`flex-1 text-sm truncate ${selected ? 'text-slate-800' : 'text-slate-400'}`}>
              {selected ? selected.label : placeholder}
            </span>
          )}
          <div className="flex items-center gap-1 shrink-0">
            {selected && !open && (
              <button type="button" onClick={handleClear} className="text-slate-400 hover:text-slate-600 p-0.5">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
          </div>
        </div>

        {open && (
          <div className="absolute z-50 mt-1 w-full bg-white border border-surface-200 rounded-xl shadow-modal overflow-hidden">
            {filtered.length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-400">No results for &quot;{query}&quot;</p>
            ) : (
              <ul className="max-h-52 overflow-y-auto py-1">
                {filtered.map(opt => (
                  <li key={opt.value}
                    onClick={() => handleSelect(opt)}
                    className={`px-4 py-2.5 text-sm cursor-pointer transition-colors
                      ${String(opt.value) === String(value)
                        ? 'bg-brand-50 text-brand-700 font-medium'
                        : 'text-slate-700 hover:bg-surface-50'}`}>
                    {opt.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

const SCORE_BADGE_BY_BAND = { EE: 'success', ME: 'info', AE: 'warning', BE: 'danger' }
const SCORE_SELECT_BY_BAND = {
  EE: 'bg-emerald-50 border-emerald-300 text-emerald-700',
  ME: 'bg-blue-50 border-blue-300 text-blue-700',
  AE: 'bg-amber-50 border-amber-300 text-amber-700',
  BE: 'bg-red-50 border-red-300 text-red-700',
}
const scoreBand = (score) => String(score ?? '').slice(0, 2)
const scoreBadge = (score) => SCORE_BADGE_BY_BAND[scoreBand(score)] ?? 'gray'
const SCORE_LEVELS = [
  { code: 'EE1', label: 'Exceeding Expectations 1', points: 8 },
  { code: 'EE2', label: 'Exceeding Expectations 2', points: 7 },
  { code: 'ME1', label: 'Meeting Expectations 1', points: 6 },
  { code: 'ME2', label: 'Meeting Expectations 2', points: 5 },
  { code: 'AE1', label: 'Approaching Expectations 1', points: 4 },
  { code: 'AE2', label: 'Approaching Expectations 2', points: 3 },
  { code: 'BE1', label: 'Below Expectations 1', points: 2 },
  { code: 'BE2', label: 'Below Expectations 2', points: 1 },
]
const VALID_LEVEL_CODES = new Set(SCORE_LEVELS.map(lvl => lvl.code))
const LEGACY_SCORE_MAP = { EE: 'EE1', ME: 'ME1', AE: 'AE1', BE: 'BE1' }
const normalizeScore = (score) => {
  const raw = String(score ?? '').trim().toUpperCase()
  return LEGACY_SCORE_MAP[raw] ?? raw
}
const PAGE_SIZE = 50
const RESULT_PAGE_SIZES = [25, 50, 100]
const TERM_OPTIONS = [{ value: '1', label: 'Term 1' }, { value: '2', label: 'Term 2' }, { value: '3', label: 'Term 3' }]

const buildYearOptions = (selected, baseYear) => {
  const base = Number(baseYear) || new Date().getFullYear()
  const years = new Set()
  for (let offset = -3; offset <= 2; offset += 1) years.add(String(base + offset))
  if (selected) years.add(String(selected))
  return [...years]
    .filter(year => {
      const value = Number(year)
      return Number.isInteger(value) && value >= 2000 && value <= 2100
    })
    .sort((a, b) => Number(b) - Number(a))
    .map(year => ({ value: year, label: year }))
}

const classOptionLabel = (cls) => {
  const name = String(cls?.name ?? '')
  const gradeText = formatGrade(cls?.grade)
  const parts = []
  const lowerName = name.toLowerCase()
  if (cls?.grade && !lowerName.includes(String(cls.grade).toLowerCase()) && !lowerName.includes(gradeText.toLowerCase())) {
    parts.push(gradeSelectLabel(cls.grade))
  }
  if (cls?.pathway) parts.push(pathwayLabel(cls.pathway))
  return `${name}${parts.length ? ` (${parts.join(' · ')})` : ''}`
}

export default function Grades() {
  const { user } = useAuthStore()
  const canEnter = ['ADMIN', 'TEACHER'].includes(user?.role)
  const { period, ready: periodReady } = useActivePeriod(canEnter)

  // ── View state ────────────────────────────────────────────────────────────
  const [results, setResults]         = useState([])
  const [resultTotal, setResultTotal] = useState(0)
  const [resultTotalPages, setResultTotalPages] = useState(1)
  const [resultPage, setResultPage]   = useState(1)
  const [resultPageSize, setResultPageSize] = useState(RESULT_PAGE_SIZES[0])
  const [resultRefreshKey, setResultRefreshKey] = useState(0)
  const [expandedKey, setExpandedKey] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [filters, setFilters] = useState({ term: '', year: '' })
  const [filtersReady, setFiltersReady] = useState(false)
  const [search, setSearch]   = useState('')

  // ── Markbook state ────────────────────────────────────────────────────────
  const [showBulk, setShowBulk]             = useState(false)
  const [bulkStep, setBulkStep]             = useState(1)          // 1 | 2
  const [bulkError, setBulkError]           = useState('')
  const [bulkSubmitting, setBulkSubmitting] = useState(false)
  const [loadingMarkbook, setLoadingMarkbook] = useState(false)

  // step 1 selections
  const [classes, setClasses]     = useState([])
  const [selClassId, setSelClassId] = useState('')
  const [selTerm, setSelTerm]       = useState('')
  const [selYear, setSelYear]       = useState('')

  // step 2 markbook data
  const [markbook, setMarkbook] = useState(null)
  const [scores, setScores]     = useState({})
  const [studentSearch, setStudentSearch] = useState('')
  const [rowPage, setRowPage] = useState(1)
  const [fillAreaId, setFillAreaId] = useState('')
  const [fillLevel, setFillLevel] = useState('')

  // import modal state
  const [showImport, setShowImport] = useState(false)
  const [importClassId, setImportClassId] = useState('')
  const [importTerm, setImportTerm] = useState('')
  const [importYear, setImportYear] = useState('')
  const [importFile, setImportFile] = useState(null)
  const [importDownloading, setImportDownloading] = useState(false)
  const [importUploading, setImportUploading] = useState(false)
  const [importError, setImportError] = useState('')
  const [importResult, setImportResult] = useState(null)

  // ── Load support data on mount ────────────────────────────────────────────
  useEffect(() => {
    if (!canEnter) return
    const loadSupport = async () => {
      try {
        const classesRes = await classAPI.getAll()
        setClasses(classesRes.data?.data ?? [])
      } catch (err) {
        setError(apiErrorMessage(err, 'Failed to load classes.'))
      }
    }
    loadSupport()
  }, [canEnter])

  useEffect(() => {
    if (!user?.id) return
    if (!canEnter) {
      setFiltersReady(true)
      return
    }
    if (!periodReady || filtersReady) return
    setFilters(prev => ({
      ...prev,
      term: period?.term ? String(period.term) : '',
      year: period?.year ? String(period.year) : '',
    }))
    setFiltersReady(true)
  }, [user?.id, canEnter, periodReady, filtersReady, period?.term, period?.year])

  const yearOptions = useMemo(
    () => buildYearOptions(filters.year, period?.year),
    [filters.year, period?.year]
  )
  const selYearOptions = useMemo(
    () => buildYearOptions(selYear, period?.year),
    [selYear, period?.year]
  )
  const importYearOptions = useMemo(
    () => buildYearOptions(importYear, period?.year),
    [importYear, period?.year]
  )

  const fetchGrades = async ({
    term = filters.term,
    year = filters.year,
    searchText = search,
    page = resultPage,
    limit = resultPageSize,
  } = {}) => {
    try {
      setLoading(true)
      setError('')
      const params = { page, limit }
      if (term) params.term = term
      if (year) params.year = year
      if (searchText.trim()) params.search = searchText.trim()
      const { data } = await assessmentAPI.getSummary(params)
      const payload = data.data ?? {}
      setResults(payload.groups ?? [])
      setResultTotal(payload.total ?? 0)
      setResultTotalPages(payload.totalPages ?? 1)
      if (payload.totalPages && page > payload.totalPages) setResultPage(payload.totalPages)
    } catch (err) { setError(apiErrorMessage(err, 'Failed to load grades.')) }
    finally { setLoading(false) }
  }

  useEffect(() => {
    if (!user?.id || !filtersReady) return
    const timer = setTimeout(() => {
      fetchGrades({
        term: filters.term,
        year: filters.year,
        searchText: search,
        page: resultPage,
        limit: resultPageSize,
      })
    }, search ? 300 : 0)
    return () => clearTimeout(timer)
  }, [user?.id, filtersReady, filters.term, filters.year, search, resultPage, resultPageSize, resultRefreshKey])

  const handleExport = async (format) => {
    try {
      const fn = format === 'csv' ? exportAPI.gradesCSV : exportAPI.gradesExcel
      const res = await fn(filters)
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a'); a.href = url; a.download = `grades.${format}`
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
    } catch (err) { setError(apiErrorMessage(err, 'Export failed.')) }
  }

  // ── Import helpers ────────────────────────────────────────────────────────
  const openImportModal = () => {
    setImportClassId('')
    setImportTerm(filters.term || (period?.term ? String(period.term) : ''))
    setImportYear(filters.year || (period?.year ? String(period.year) : ''))
    setImportFile(null)
    setImportError('')
    setImportResult(null)
    setShowImport(true)
  }

  const handleDownloadTemplate = async () => {
    if (!importClassId || !importTerm || !importYear) {
      setImportError('Select a class, term, and year first.'); return
    }
    setImportDownloading(true); setImportError('')
    try {
      const res = await assessmentAPI.downloadTemplate({ classId: importClassId, term: importTerm, year: importYear })
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      const klass = classes.find(c => String(c.id) === String(importClassId))
      const safeName = String(klass?.name ?? 'class').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '')
      a.href = url
      a.download = `marks-template-${safeName || importClassId}-term-${importTerm}-${importYear}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setImportError(apiErrorMessage(err, 'Failed to download the marks template.'))
    } finally {
      setImportDownloading(false)
    }
  }

  const handleImportMarks = async () => {
    if (!importClassId || !importTerm || !importYear) {
      setImportError('Select a class, term, and year.'); return
    }
    if (!importFile) {
      setImportError('Choose an .xlsx or .csv file to import.'); return
    }
    setImportUploading(true); setImportError(''); setImportResult(null)
    try {
      const { data } = await assessmentAPI.importMarks(importFile, {
        classId: importClassId,
        term: importTerm,
        year: importYear,
      })
      const result = data.data ?? {}
      setImportResult(result)
      setResultRefreshKey(key => key + 1)
      if ((result.total ?? 0) > 0) {
        notifySuccess(data.message || `Imported ${result.total} marks.`)
      }
    } catch (err) {
      setImportError(apiErrorMessage(err, 'Failed to import marks.'))
    } finally {
      setImportUploading(false)
    }
  }

  // ── Markbook helpers ──────────────────────────────────────────────────────
  const openBulk = () => {
    setBulkStep(1); setBulkError('')
    setSelClassId('')
    setSelTerm(filters.term || (period?.term ? String(period.term) : ''))
    setSelYear(filters.year || (period?.year ? String(period.year) : ''))
    setMarkbook(null); setScores({})
    setStudentSearch(''); setRowPage(1)
    setFillAreaId(''); setFillLevel('')
    setShowBulk(true)
  }

  const openMarkbook = async () => {
    if (!selClassId || !selTerm || !selYear) {
      setBulkError('Please select a class, term, and year.'); return
    }
    setBulkError('')
    setLoadingMarkbook(true)
    try {
      const { data } = await assessmentAPI.getMarkbook({ classId: selClassId, term: selTerm, year: selYear })
      const payload = data.data
      const baseline = {}
      for (const assessment of payload.assessments ?? []) {
        baseline[`${assessment.studentId}:${assessment.learningAreaId}`] = normalizeScore(assessment.score)
      }
      setMarkbook({
        classInfo: payload.class,
        students: payload.students ?? [],
        learningAreas: payload.learningAreas ?? [],
        baseline,
      })
      setScores({ ...baseline })
      setStudentSearch(''); setRowPage(1)
      setFillAreaId(''); setFillLevel('')
      setBulkStep(2)
    } catch (err) {
      setBulkError(apiErrorMessage(err, 'Failed to load markbook.'))
    } finally {
      setLoadingMarkbook(false)
    }
  }

  const handleCellChange = (studentId, learningAreaId, rawValue) => {
    const value = String(rawValue ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3)
    setScores(prev => ({ ...prev, [`${studentId}:${learningAreaId}`]: value }))
  }

  const handleCellKeyDown = (event, rowIndex, colIndex) => {
    if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const nextRow = event.key === 'ArrowUp' ? rowIndex - 1 : rowIndex + 1
    const target = document.querySelector(`[data-markbook-cell="${nextRow}:${colIndex}"]`)
    if (target) {
      target.focus()
      target.select?.()
    }
  }

  const filteredStudents = useMemo(() => {
    if (!markbook) return []
    const q = studentSearch.trim().toLowerCase()
    if (!q) return markbook.students
    return markbook.students.filter(student =>
      student.fullName?.toLowerCase().includes(q) ||
      student.admissionNo?.toLowerCase().includes(q)
    )
  }, [markbook, studentSearch])

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE))
  const safePage = Math.min(rowPage, totalPages)
  const pageStudents = filteredStudents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const invalidCount = useMemo(
    () => Object.values(scores).filter(value => value && !VALID_LEVEL_CODES.has(String(value).toUpperCase())).length,
    [scores]
  )

  const changedEntries = useMemo(() => {
    if (!markbook) return []
    const entries = []
    for (const student of markbook.students) {
      for (const area of markbook.learningAreas) {
        const key = `${student.id}:${area.id}`
        const value = normalizeScore(scores[key])
        if (!value) continue
        if (value !== markbook.baseline[key]) {
          entries.push({ studentId: student.id, learningAreaId: area.id, score: value })
        }
      }
    }
    return entries
  }, [scores, markbook])

  const applyColumnFill = () => {
    if (!markbook) return
    if (!fillAreaId || !fillLevel) {
      setBulkError('Choose a learning area and a KJSEA level to fill.'); return
    }
    setBulkError('')
    setScores(prev => {
      const next = { ...prev }
      for (const student of markbook.students) {
        next[`${student.id}:${fillAreaId}`] = fillLevel
      }
      return next
    })
  }

  const resetChanges = () => {
    if (!markbook) return
    setScores({ ...markbook.baseline })
    setBulkError('')
  }

  const handleMatrixSave = async () => {
    if (invalidCount > 0) {
      setBulkError(`Fix ${invalidCount} invalid cell${invalidCount === 1 ? '' : 's'}. Use EE1–EE2, ME1–ME2, AE1–AE2, or BE1–BE2.`)
      return
    }
    if (changedEntries.length === 0) {
      setBulkError('No changes to save.'); return
    }
    setBulkSubmitting(true); setBulkError('')
    try {
      const { data } = await assessmentAPI.saveMatrix({
        term: selTerm,
        year: selYear,
        entries: changedEntries,
      })
      const result = data.data ?? {}
      setShowBulk(false)
      setResultRefreshKey(key => key + 1)
      notifySuccess(
        `Saved ${result.total ?? changedEntries.length} result${(result.total ?? changedEntries.length) === 1 ? '' : 's'}` +
        (result.updated ? ` (${result.updated} updated)` : '') + '.'
      )
    } catch (err) {
      setBulkError(apiErrorMessage(err, 'Failed to save assessments.'))
    } finally {
      setBulkSubmitting(false)
    }
  }

  const resultStart = resultTotal === 0 ? 0 : (resultPage - 1) * resultPageSize + 1
  const resultEnd = Math.min(resultPage * resultPageSize, resultTotal)

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Grades & Assessments"
          subtitle="CBC KJSEA 8-level results across Pre-Primary to Senior School learning areas"
          actions={
            <div className="flex gap-2 flex-wrap">
              {canEnter && (
                <>
                  <Button variant="secondary" onClick={openImportModal}>
                    <Upload className="w-4 h-4" />Import Marks
                  </Button>
                  <Button onClick={openBulk}>
                    <ClipboardEdit className="w-4 h-4" />Enter Marks
                  </Button>
                  <Button variant="secondary" onClick={() => handleExport('csv')}><Download className="w-4 h-4" />CSV</Button>
                  <Button variant="secondary" onClick={() => handleExport('excel')}><Download className="w-4 h-4" />Excel</Button>
                </>
              )}
            </div>
          }
        />

        {error && (
          <Alert type={error.startsWith('✓') ? 'success' : 'error'} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {/* Filters */}
        <Card>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <Select
              label="Term"
              value={filters.term}
              onChange={e => {
                setFilters({ ...filters, term: e.target.value })
                setResultPage(1)
                setExpandedKey('')
              }}
              options={TERM_OPTIONS}
              placeholder="All terms"
            />
            <Select
              label="Year"
              value={filters.year}
              onChange={e => {
                setFilters({ ...filters, year: e.target.value })
                setResultPage(1)
                setExpandedKey('')
              }}
              options={yearOptions}
              placeholder="All years"
            />
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by student name or admission no…"
                value={search}
                onChange={e => {
                  setSearch(e.target.value)
                  setResultPage(1)
                  setExpandedKey('')
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') fetchGrades({ page: 1 })
                }}
                className="input-field pl-9 w-full"
              />
            </div>
            <Button onClick={() => fetchGrades({ page: 1 })} disabled={loading}>Apply</Button>
          </div>
        </Card>

        {/* Score legend */}
        <div className="flex flex-wrap gap-2">
          {SCORE_LEVELS.map(lvl => (
            <div key={lvl.code} className="flex items-center gap-2 bg-white border border-surface-200 rounded-xl px-3 py-1.5 shadow-soft">
              <Badge variant={scoreBadge(lvl.code)}>{lvl.code}</Badge>
              <span className="text-xs text-slate-500">{lvl.label} · {lvl.points} pts</span>
            </div>
          ))}
        </div>

        {/* Results grouped per learner */}
        <Card>
          {loading ? <SkeletonTable rows={8} cols={5} /> : results.length === 0 ? (
            <EmptyState icon={BarChart3} title="No assessments found"
              description={search ? 'No results match your search.' : canEnter ? 'Use "Enter Marks" to record KJSEA EE1–BE2 levels for each learning area.' : 'No assessments recorded yet.'}
              action={canEnter && !search && <Button onClick={openBulk}><ClipboardEdit className="w-4 h-4" />Enter Marks</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper">
                <table className="data-table">
                  <thead><tr>
                    <th className="w-10"></th>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Learning Areas</th>
                    <th>Mean Level</th>
                    <th>Term</th>
                  </tr></thead>
                  <tbody>
                    {results.map((group) => {
                      const key = group.key ?? `${group.student?.id}:${group.term}:${group.year ?? ''}`
                      const expanded = expandedKey === key
                      const kjsea = group.kjsea ?? {}
                      const subjects = kjsea.subjects ?? []
                      const assessedCount = kjsea.assessedCount ?? 0
                      const totalPoints = kjsea.totalPoints ?? 0
                      const maxPoints = kjsea.maxPoints ?? assessedCount * 8
                      const cls = group.student?.class
                      const classSub = [
                        cls?.grade ? formatGrade(cls.grade) : '',
                        cls?.pathway ? pathwayLabel(cls.pathway) : '',
                      ].filter(Boolean).join(' · ')
                      return (
                        <Fragment key={key}>
                          <tr className={expanded ? 'bg-surface-50' : undefined}>
                            <td>
                              <button
                                type="button"
                                onClick={() => setExpandedKey(expanded ? '' : key)}
                                aria-expanded={expanded}
                                aria-label={`${expanded ? 'Hide' : 'Show'} learning area results for ${group.student?.fullName ?? 'student'}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-surface-200 text-slate-500 hover:bg-white hover:text-brand-600 transition-colors"
                              >
                                <ChevronRight className={`w-4 h-4 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                              </button>
                            </td>
                            <td>
                              <p className="font-medium text-slate-800">{group.student?.fullName ?? `#${group.student?.id}`}</p>
                              <p className="text-xs text-slate-400">{group.student?.admissionNo ?? '—'}</p>
                            </td>
                            <td className="text-xs text-slate-500">
                              {cls ? (
                                <>
                                  <p className="font-medium text-slate-700">{cls.name}</p>
                                  {classSub && <p className="text-[11px] text-slate-400">{classSub}</p>}
                                </>
                              ) : '—'}
                            </td>
                            <td>
                              <p className="font-medium text-slate-700">
                                {assessedCount} area{assessedCount === 1 ? '' : 's'}
                              </p>
                              <p className="text-xs text-slate-400">{totalPoints} / {maxPoints} pts</p>
                            </td>
                            <td>
                              {kjsea.meanLevel ? (
                                <div className="flex items-center gap-2">
                                  <Badge variant={scoreBadge(kjsea.meanLevel.code)}>{kjsea.meanLevel.code}</Badge>
                                  <span className="text-xs text-slate-500">{Number(kjsea.meanPoints).toFixed(2)} / 8</span>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td>
                              <Badge variant="brand">
                                Term {group.term}{group.year ? ` · ${group.year}` : ''}
                              </Badge>
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="bg-surface-50">
                              <td colSpan={6} style={{ padding: 0 }}>
                                <div className="px-4 py-4 sm:px-6 border-l-4 border-brand-500">
                                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                      Learning area breakdown
                                    </p>
                                    <span className="text-xs text-slate-400">
                                      {assessedCount} assessed · {totalPoints} of {maxPoints} points
                                    </span>
                                  </div>
                                  {subjects.length === 0 ? (
                                    <p className="text-xs text-slate-400">No learning areas recorded for this term.</p>
                                  ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                                      {subjects.map(subject => (
                                        <div
                                          key={subject.key}
                                          className="flex items-center justify-between gap-3 bg-white border border-surface-200 rounded-xl px-3 py-2"
                                        >
                                          <span className="text-xs font-medium text-slate-700 truncate" title={subject.name}>
                                            {subject.name}
                                          </span>
                                          {subject.assessed ? (
                                            <span className="flex items-center gap-1.5 shrink-0">
                                              <Badge variant={scoreBadge(subject.level?.code)}>{subject.level?.code}</Badge>
                                              <span className="text-[11px] text-slate-400 w-9 text-right">{subject.points} pts</span>
                                            </span>
                                          ) : (
                                            <span className="text-xs text-slate-400 shrink-0">Not assessed</span>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 mt-2 border-t border-surface-200">
                <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
                  <span>
                    Showing {resultStart}–{resultEnd} of {resultTotal} student result{resultTotal === 1 ? '' : 's'}
                  </span>
                  <select
                    value={resultPageSize}
                    onChange={e => {
                      setResultPageSize(Number(e.target.value))
                      setResultPage(1)
                      setExpandedKey('')
                    }}
                    aria-label="Results per page"
                    className="text-xs border border-surface-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    {RESULT_PAGE_SIZES.map(size => (
                      <option key={size} value={size}>{size} per page</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { setResultPage(p => Math.max(1, Math.min(p, resultTotalPages) - 1)); setExpandedKey('') }}
                    disabled={loading || resultPage <= 1}
                  >
                    Prev
                  </Button>
                  <span className="text-xs text-slate-500">
                    Page {Math.min(resultPage, resultTotalPages)} of {resultTotalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { setResultPage(p => Math.min(resultTotalPages, Math.min(p, resultTotalPages) + 1)); setExpandedKey('') }}
                    disabled={loading || resultPage >= resultTotalPages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      </div>

      {/* ── KJSEA Markbook Modal ─────────────────────────────────────────── */}
      <Modal
        isOpen={showBulk}
        onClose={() => !bulkSubmitting && setShowBulk(false)}
        title={bulkStep === 1 ? 'Enter CBC Results' : `CBC Markbook · ${markbook?.classInfo?.name ?? ''}`}
        size="xl"
        actions={
          bulkStep === 1 ? [
            <Button key="c" variant="secondary" onClick={() => setShowBulk(false)} disabled={loadingMarkbook}>Cancel</Button>,
            <Button key="n" onClick={openMarkbook} disabled={loadingMarkbook}>
              {loadingMarkbook ? 'Loading…' : 'Open Markbook →'}
            </Button>,
          ] : [
            <Button key="b" variant="secondary" onClick={() => { setBulkStep(1); setBulkError('') }} disabled={bulkSubmitting}>
              ← Back
            </Button>,
            <Button key="s" onClick={handleMatrixSave} disabled={bulkSubmitting || invalidCount > 0 || changedEntries.length === 0}>
              {bulkSubmitting
                ? 'Saving…'
                : invalidCount > 0
                  ? `Fix ${invalidCount} invalid cell${invalidCount === 1 ? '' : 's'}`
                  : changedEntries.length > 0
                    ? `Save ${changedEntries.length} change${changedEntries.length === 1 ? '' : 's'}`
                    : 'Save changes'}
            </Button>,
          ]
        }
      >
        {bulkError && (
          <div className="mb-4 flex items-start gap-2 border border-red-200 bg-red-50 text-red-700 rounded-xl px-4 py-3 text-sm">
            <span className="flex-1">{bulkError}</span>
            <button type="button" onClick={() => setBulkError('')} className="shrink-0 opacity-60 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Step 1 — Class / Term / Year */}
        {bulkStep === 1 && (
          <div className="space-y-4">
            <div className="bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 text-sm text-brand-700">
              Select a class, term, and year to open the markbook. You can record all learning areas for every learner on one grid; only changed cells are saved.
            </div>
            <Combobox
              label="Class" required
              value={selClassId}
              onChange={v => { setSelClassId(v); setBulkError('') }}
              options={classes.map(c => ({ value: c.id, label: classOptionLabel(c) }))}
              placeholder="Type to search class…"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Term" required
                value={selTerm}
                onChange={e => setSelTerm(e.target.value)}
                options={TERM_OPTIONS}
                placeholder="Select term…"
              />
              <Select
                label="Year" required
                value={selYear}
                onChange={e => setSelYear(e.target.value)}
                options={selYearOptions}
                placeholder="Select year…"
              />
            </div>
          </div>
        )}

        {/* Step 2 — Student × Learning Area grid */}
        {bulkStep === 2 && markbook && (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 text-sm text-brand-700">
              <span>
                <strong>{markbook.classInfo?.name}</strong> · {formatGrade(markbook.classInfo?.grade)}
                {markbook.classInfo?.pathway
                  ? ` (${pathwayLabel(markbook.classInfo.pathway)} pathway)`
                  : isSeniorGrade(markbook.classInfo?.grade) ? ' (core subjects only)' : ''}
                {' '}· Term {selTerm} · {selYear} · {markbook.students.length} learner{markbook.students.length === 1 ? '' : 's'} · {markbook.learningAreas.length} learning area{markbook.learningAreas.length === 1 ? '' : 's'}
              </span>
              <span className="text-xs font-semibold text-brand-700/80 shrink-0">
                {changedEntries.length} unsaved change{changedEntries.length === 1 ? '' : 's'}
              </span>
            </div>

            {isSeniorGrade(markbook.classInfo?.grade) && !normalizePathway(markbook.classInfo?.pathway) && (
              <Alert type="info">
                This Senior School class has no pathway set, so the markbook shows core subjects only. Choose STEM, Social Sciences, or Arts & Sports Science on the class to include pathway subjects.
                {user?.role === 'ADMIN' && (
                  <> <Link to="/classes" className="font-semibold underline">Manage classes</Link></>
                )}
              </Alert>
            )}

            {markbook.learningAreas.length === 0 ? (
              <Alert type="warning">
                No learning areas are configured for {formatGrade(markbook.classInfo?.grade)}
                {markbook.classInfo?.pathway ? ` (${pathwayLabel(markbook.classInfo.pathway)} pathway)` : ''}. Add or sync learning areas for the grade before entering marks.
                {user?.role === 'ADMIN' && (
                  <> <Link to="/learning-areas" className="font-semibold underline">Manage learning areas</Link></>
                )}
              </Alert>
            ) : markbook.students.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">No students enrolled in this class.</p>
            ) : (
              <>
                {/* Toolbar */}
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Find learner by name or admission no…"
                        value={studentSearch}
                        onChange={e => { setStudentSearch(e.target.value); setRowPage(1) }}
                        className="input-field pl-9 w-full"
                      />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-slate-500">
                        {filteredStudents.length === 0 ? '0' : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredStudents.length)}`} of {filteredStudents.length}
                      </span>
                      <Button size="sm" variant="secondary" onClick={() => setRowPage(p => Math.max(1, Math.min(p, totalPages) - 1))} disabled={safePage <= 1}>
                        Prev
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setRowPage(p => Math.min(totalPages, Math.min(p, totalPages) + 1))} disabled={safePage >= totalPages}>
                        Next
                      </Button>
                      <span className="text-xs text-slate-500">Page {safePage} / {totalPages}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between bg-surface-50 border border-surface-200 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-slate-500">Bulk fill column:</span>
                      <select
                        value={fillAreaId}
                        onChange={e => setFillAreaId(e.target.value)}
                        className="text-xs border border-surface-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        <option value="">Learning area…</option>
                        {markbook.learningAreas.map(area => (
                          <option key={area.id} value={area.id}>{area.name}</option>
                        ))}
                      </select>
                      <select
                        value={fillLevel}
                        onChange={e => setFillLevel(e.target.value)}
                        className="text-xs border border-surface-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        <option value="">Level…</option>
                        {SCORE_LEVELS.map(lvl => (
                          <option key={lvl.code} value={lvl.code}>{lvl.code} ({lvl.points} pts)</option>
                        ))}
                      </select>
                      <Button size="sm" variant="secondary" onClick={applyColumnFill} disabled={!fillAreaId || !fillLevel}>
                        Fill all
                      </Button>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      {invalidCount > 0 && (
                        <span className="text-xs font-semibold text-red-600">
                          {invalidCount} invalid cell{invalidCount === 1 ? '' : 's'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={resetChanges}
                        disabled={changedEntries.length === 0 && invalidCount === 0}
                        className="text-xs text-slate-500 hover:text-slate-700 disabled:opacity-40 underline underline-offset-2"
                      >
                        Reset changes
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-400">
                  Type a KJSEA level (e.g. <span className="font-semibold">EE1</span>, <span className="font-semibold">ME2</span>, <span className="font-semibold">BE2</span>) or leave blank to skip.
                  Enter / ↑ / ↓ move between learners. Blank cells are skipped; existing saved results are kept.
                </p>

                {/* Grid */}
                <div className="border border-surface-200 rounded-xl overflow-hidden">
                  <div className="overflow-auto max-h-[52vh]">
                    <table className="w-full border-collapse text-sm min-w-max">
                      <thead className="sticky top-0 z-20 bg-surface-50">
                        <tr>
                          <th className="sticky left-0 z-30 bg-surface-50 text-left text-xs font-semibold text-slate-500 px-3 py-2 border-b border-surface-200 min-w-[190px] max-w-[220px]">
                            Student
                          </th>
                          {markbook.learningAreas.map(area => (
                            <th key={area.id} className="text-center text-xs font-semibold text-slate-500 px-1.5 py-2 border-b border-surface-200 min-w-[72px]">
                              <span className="block truncate max-w-[110px] mx-auto" title={area.name}>{area.name}</span>
                              {isSeniorGrade(markbook.classInfo?.grade) && (
                                <span className="block truncate max-w-[110px] mx-auto text-[10px] font-normal text-slate-400">
                                  {area.pathway ? pathwayLabel(area.pathway) : 'Core'}
                                </span>
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pageStudents.map((student, rowIdx) => (
                          <tr key={student.id} className="border-b border-surface-100 last:border-b-0">
                            <td className="sticky left-0 z-10 bg-white px-3 py-1.5 max-w-[220px]">
                              <p className="text-xs font-medium text-slate-800 truncate" title={student.fullName}>{student.fullName}</p>
                              <p className="text-[10px] text-slate-400">{student.admissionNo}</p>
                            </td>
                            {markbook.learningAreas.map((area, colIdx) => {
                              const cellKey = `${student.id}:${area.id}`
                              const value = scores[cellKey] ?? ''
                              const invalid = value !== '' && !VALID_LEVEL_CODES.has(String(value).toUpperCase())
                              const bandClass = SCORE_SELECT_BY_BAND[scoreBand(value)] ?? 'bg-white border-surface-200 text-slate-600'
                              return (
                                <td key={area.id} className="px-1 py-1 text-center">
                                  <input
                                    type="text"
                                    inputMode="text"
                                    autoComplete="off"
                                    spellCheck={false}
                                    maxLength={3}
                                    value={value}
                                    data-markbook-cell={`${rowIdx}:${colIdx}`}
                                    onChange={e => handleCellChange(student.id, area.id, e.target.value)}
                                    onFocus={e => e.target.select()}
                                    onKeyDown={e => handleCellKeyDown(e, rowIdx, colIdx)}
                                    aria-label={`${student.fullName} ${area.name} KJSEA level`}
                                    className={`w-14 sm:w-16 text-center text-xs font-semibold uppercase border rounded-lg px-1 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-colors ${
                                      invalid ? 'bg-red-50 border-red-300 text-red-700' : bandClass
                                    }`}
                                  />
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* ── Bulk Import Marks Modal ──────────────────────────────────────── */}
      <Modal
        isOpen={showImport}
        onClose={() => !importUploading && setShowImport(false)}
        title="Import Marks (Excel / CSV)"
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowImport(false)} disabled={importUploading}>
            Close
          </Button>,
          <Button
            key="i"
            onClick={handleImportMarks}
            disabled={importUploading || importDownloading || !importClassId || !importTerm || !importYear || !importFile}
          >
            {importUploading ? 'Importing…' : 'Import Marks'}
          </Button>,
        ]}
      >
        {importError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span className="flex-1">{importError}</span>
            <button type="button" onClick={() => setImportError('')} className="shrink-0 opacity-60 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 mb-4 text-sm text-brand-700">
          Pick a class, term, and year, download the template, fill in KJSEA levels (EE1–BE2), then upload the saved .xlsx or .csv file. Blank cells are skipped and existing marks for that term and year not in the file are kept.
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Combobox
              label="Class" required
              value={importClassId}
              onChange={v => { setImportClassId(v); setImportError(''); setImportResult(null) }}
              options={classes.map(c => ({ value: c.id, label: classOptionLabel(c) }))}
              placeholder="Type to search class…"
              disabled={importUploading}
            />
            <Select
              label="Term" required
              value={importTerm}
              onChange={e => { setImportTerm(e.target.value); setImportError(''); setImportResult(null) }}
              options={TERM_OPTIONS}
              placeholder="Select term…"
              disabled={importUploading}
            />
            <Select
              label="Year" required
              value={importYear}
              onChange={e => { setImportYear(e.target.value); setImportError(''); setImportResult(null) }}
              options={importYearOptions}
              placeholder="Select year…"
              disabled={importUploading}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleDownloadTemplate}
              disabled={importDownloading || importUploading || !importClassId || !importTerm || !importYear}
            >
              <Download className="w-4 h-4" />
              {importDownloading ? 'Preparing template…' : 'Download Template (.xlsx)'}
            </Button>
            <span className="text-xs text-slate-400">
              Template includes the class roster, grade learning areas, and any existing marks.
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Marks file</label>
            <label
              htmlFor="marks-import-file"
              className={`flex items-center gap-3 border-2 border-dashed rounded-xl px-4 py-4 cursor-pointer transition-colors ${
                importUploading ? 'opacity-60 cursor-not-allowed border-surface-200' : 'border-surface-300 hover:border-brand-400 hover:bg-brand-50/40'
              }`}
            >
              <Upload className="w-5 h-5 text-brand-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-700 truncate">
                  {importFile ? importFile.name : 'Choose .xlsx or .csv file'}
                </p>
                <p className="text-xs text-slate-400">
                  {importFile ? `${Math.max(1, Math.round(importFile.size / 1024))} KB · click to change` : 'Click to browse your device'}
                </p>
              </div>
              <input
                id="marks-import-file"
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                disabled={importUploading}
                onChange={e => {
                  const file = e.target.files?.[0] ?? null
                  e.target.value = ''
                  setImportFile(file)
                  setImportError('')
                  setImportResult(null)
                }}
              />
            </label>
          </div>

          {importResult && (
            <div className={`rounded-xl border p-4 text-sm ${
              importResult.errorCount > 0
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}>
              <p className="font-semibold">
                {importResult.total > 0
                  ? `Imported ${importResult.total} mark${importResult.total === 1 ? '' : 's'}`
                  : 'No marks were imported'}
              </p>
              <p className="mt-1">
                Created {importResult.created ?? 0} · Updated {importResult.updated ?? 0} · Row errors {importResult.errorCount ?? 0}
              </p>
              {importResult.errors?.length > 0 && (
                <ul className="mt-2 list-disc pl-5 space-y-0.5 max-h-36 overflow-y-auto">
                  {importResult.errors.map((item, idx) => (
                    <li key={`${item.row}-${idx}`}>Row {item.row}: {item.message}</li>
                  ))}
                </ul>
              )}
              {importResult.errorCount > (importResult.errors?.length ?? 0) && (
                <p className="mt-1 text-xs">
                  Showing first {importResult.errors.length} of {importResult.errorCount} row errors.
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>
    </Layout>
  )
}
