import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../components/Layout'
import {
  Card,
  Button,
  Input,
  Select,
  Modal,
  EmptyState,
  SkeletonTable,
  PageHeader,
  Badge,
  StatCard,
  ConfirmModal,
} from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DetailDrawer,
  DirectorySearch,
  ErrorBanner,
  PersonAvatar,
  formatClassLabel,
} from '../components/directory'
import { attendanceAPI, studentAPI, classAPI, fetchAllStudents, apiErrorMessage } from '../api'
import { notifySuccess, notifyError } from '../utils/toast'
import { useAuthStore } from '../store'
import { useActivePeriod } from '../utils/useActivePeriod'
import { formatDateOnly, todayLocalISO } from '../utils/dateOnly'
import {
  CalendarCheck,
  Plus,
  CheckSquare,
  Eye,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
} from 'lucide-react'

const TERMS = ['1', '2', '3']
const TERM_OPTIONS = TERMS.map(term => ({ value: term, label: `Term ${term}` }))
const STATUS_OPTIONS = [
  { value: 'PRESENT', label: 'Present' },
  { value: 'ABSENT', label: 'Absent' },
  { value: 'LATE', label: 'Late' },
  { value: 'EXCUSED', label: 'Excused' },
]
const STATUS_LABEL = Object.fromEntries(STATUS_OPTIONS.map(status => [status.value, status.label]))
const STATUS_BADGE = {
  PRESENT: 'success',
  ABSENT: 'danger',
  LATE: 'warning',
  EXCUSED: 'info',
}
const STATUS_ACTIVE = {
  PRESENT: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  ABSENT: 'border-red-300 bg-red-50 text-red-700',
  LATE: 'border-amber-300 bg-amber-50 text-amber-700',
  EXCUSED: 'border-blue-300 bg-blue-50 text-blue-700',
}
const EMPTY_FILTERS = { classId: '', term: '', year: '' }
const EMPTY_SINGLE_FORM = {
  studentId: '',
  date: todayLocalISO(),
  status: 'PRESENT',
  remarks: '',
  term: '',
  year: '',
}
const PAGE_SIZE = 10
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

const rateOf = (row) => {
  const raw = row.percentage ?? (row.total > 0 ? (row.present / row.total) * 100 : 0)
  const value = Number(raw)
  return Number.isFinite(value) ? value : 0
}

function StatusPicker({ value, onChange, disabled = false }) {
  return (
    <div role="group" aria-label="Attendance status" className="grid grid-cols-4 gap-1.5">
      {STATUS_OPTIONS.map(option => {
        const active = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={`rounded-lg border px-1.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              active
                ? STATUS_ACTIVE[option.value]
                : 'border-surface-200 bg-white text-slate-500 hover:bg-surface-50'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export default function Attendance() {
  const { user } = useAuthStore()
  const isStudent = user?.role === 'STUDENT'
  const isStaff = ['ADMIN', 'TEACHER'].includes(user?.role)
  const { period, ready } = useActivePeriod(isStaff)

  const [report, setReport] = useState([])
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [filtersReady, setFiltersReady] = useState(false)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [rateFilter, setRateFilter] = useState('')
  const [page, setPage] = useState(1)

  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(EMPTY_SINGLE_FORM)
  const [modalError, setModalError] = useState('')
  const [singleSaving, setSingleSaving] = useState(false)
  const [singleClassId, setSingleClassId] = useState('')
  const [singleStudents, setSingleStudents] = useState([])
  const [singleLoading, setSingleLoading] = useState(false)
  const singleRequestRef = useRef(0)

  const [showBulkModal, setShowBulkModal] = useState(false)
  const [bulkClassId, setBulkClassId] = useState('')
  const [bulkDate, setBulkDate] = useState(() => todayLocalISO())
  const [bulkTerm, setBulkTerm] = useState('')
  const [bulkYear, setBulkYear] = useState('')
  const [bulkRows, setBulkRows] = useState([])
  const [bulkExistingCount, setBulkExistingCount] = useState(0)
  const [bulkLoading, setBulkLoading] = useState(false)
  const [bulkSubmitting, setBulkSubmitting] = useState(false)
  const [bulkError, setBulkError] = useState('')
  const bulkRequestRef = useRef(0)

  const [myAttendance, setMyAttendance] = useState(null)

  const [detailStudent, setDetailStudent] = useState(null)
  const [detailAttendance, setDetailAttendance] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailRequestRef = useRef(0)

  const [editingRecord, setEditingRecord] = useState(null)
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')
  const [deleteRecord, setDeleteRecord] = useState(null)
  const [deletingRecord, setDeletingRecord] = useState(false)

  const fetchMyAttendance = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data: meRes } = await studentAPI.getMe()
      const me = meRes?.data
      if (!me) return
      const { data } = await attendanceAPI.getStudentAttendance(me.id)
      setMyAttendance(data?.data ?? null)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load your attendance.'))
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchClasses = useCallback(async () => {
    try {
      const allClasses = []
      let pageNumber = 1
      let pageRecords = []
      do {
        const { data } = await classAPI.getAll({ page: pageNumber, limit: 200 })
        pageRecords = Array.isArray(data.data) ? data.data : []
        allClasses.push(...pageRecords)
        pageNumber += 1
      } while (pageRecords.length === 200 && pageNumber <= 50)
      setClasses(allClasses)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load classes.'))
    }
  }, [])

  const fetchReport = useCallback(async (activeFilters, silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const params = {}
      if (activeFilters.classId) params.classId = activeFilters.classId
      if (activeFilters.term) params.term = activeFilters.term
      if (activeFilters.year) params.year = activeFilters.year
      const { data } = await attendanceAPI.getReport(params)
      setReport(Array.isArray(data.data) ? data.data : [])
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load attendance report.'))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isStudent) return
    fetchMyAttendance()
  }, [isStudent, fetchMyAttendance])

  useEffect(() => {
    if (!isStaff) return
    fetchClasses()
  }, [isStaff, fetchClasses])

  useEffect(() => {
    if (!isStaff || !ready || filtersReady) return
    setFilters(prev => ({
      ...prev,
      term: period?.term ? String(period.term) : '',
      year: period?.year ? String(period.year) : '',
    }))
    setFiltersReady(true)
  }, [isStaff, ready, filtersReady, period?.term, period?.year])

  useEffect(() => {
    if (!isStaff || !filtersReady) return
    fetchReport(filters)
  }, [isStaff, filtersReady, filters, fetchReport])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [filters, rateFilter, debouncedSearch])

  const classOptions = useMemo(
    () => classes
      .map(cls => ({ value: String(cls.id), label: formatClassLabel(cls) }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    [classes]
  )

  const yearOptions = useMemo(() => {
    const base = Number(period?.year) || new Date().getFullYear()
    const years = new Set()
    for (let offset = -3; offset <= 2; offset += 1) years.add(String(base + offset))
    if (filters.year) years.add(String(filters.year))
    return [...years]
      .filter(year => {
        const value = Number(year)
        return Number.isInteger(value) && value >= 2000 && value <= 2100
      })
      .sort((a, b) => Number(b) - Number(a))
      .map(year => ({ value: year, label: year }))
  }, [period?.year, filters.year])

  const totals = useMemo(() => report.reduce((acc, row) => {
    acc.present += Number(row.present ?? 0)
    acc.absent += Number(row.absent ?? 0)
    acc.late += Number(row.late ?? 0)
    acc.excused += Number(row.excused ?? 0)
    acc.total += Number(row.total ?? 0)
    return acc
  }, { present: 0, absent: 0, late: 0, excused: 0, total: 0 }), [report])

  const overallRate = totals.total > 0 ? ((totals.present / totals.total) * 100).toFixed(1) : '0.0'
  const overallRateNum = parseFloat(overallRate)

  const baseFiltered = useMemo(() => {
    const q = debouncedSearch.toLowerCase()
    if (!q) return report
    return report.filter(row => `${row.studentName ?? ''} ${row.admissionNo ?? ''}`.toLowerCase().includes(q))
  }, [report, debouncedSearch])

  const rateCounts = useMemo(() => {
    let good = 0
    for (const row of baseFiltered) {
      if (rateOf(row) >= 75) good += 1
    }
    return { ALL: baseFiltered.length, GOOD: good, LOW: baseFiltered.length - good }
  }, [baseFiltered])

  const filtered = useMemo(() => {
    if (!rateFilter) return baseFiltered
    if (rateFilter === 'GOOD') return baseFiltered.filter(row => rateOf(row) >= 75)
    return baseFiltered.filter(row => rateOf(row) < 75)
  }, [baseFiltered, rateFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasClientFilters = Boolean(search.trim() || rateFilter)
  const hasSelectionFilters = Boolean(filters.classId || filters.term || filters.year)

  const activeFilters = []
  if (search.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: "${search.trim()}"`,
      onRemove: () => setSearch(''),
    })
  }
  if (filters.classId) {
    activeFilters.push({
      key: 'class',
      label: `Class: ${classOptions.find(option => option.value === filters.classId)?.label ?? filters.classId}`,
      onRemove: () => setFilters(prev => ({ ...prev, classId: '' })),
    })
  }
  if (filters.term) {
    activeFilters.push({
      key: 'term',
      label: `Term ${filters.term}`,
      onRemove: () => setFilters(prev => ({ ...prev, term: '' })),
    })
  }
  if (filters.year) {
    activeFilters.push({
      key: 'year',
      label: `Year: ${filters.year}`,
      onRemove: () => setFilters(prev => ({ ...prev, year: '' })),
    })
  }
  if (rateFilter) {
    activeFilters.push({
      key: 'rate',
      label: rateFilter === 'GOOD' ? 'Attendance: 75% and above' : 'Attendance: below 75%',
      onRemove: () => setRateFilter(''),
    })
  }

  const clearClientFilters = () => {
    setSearch('')
    setRateFilter('')
  }

  const clearAllFilters = () => {
    setSearch('')
    setRateFilter('')
    setFilters(EMPTY_FILTERS)
  }

  const loadSingleStudents = useCallback(async (classId) => {
    const requestId = ++singleRequestRef.current
    if (!classId) {
      setSingleStudents([])
      setSingleLoading(false)
      return
    }
    setSingleLoading(true)
    setSingleStudents([])
    try {
      const list = await fetchAllStudents({ classId })
      if (singleRequestRef.current !== requestId) return
      setSingleStudents(list)
    } catch (err) {
      if (singleRequestRef.current !== requestId) return
      setModalError(apiErrorMessage(err, 'Failed to load learners for this class.'))
    } finally {
      if (singleRequestRef.current === requestId) setSingleLoading(false)
    }
  }, [])

  const openSingleModal = () => {
    setModalError('')
    const initialClassId = filters.classId || ''
    setSingleClassId(initialClassId)
    setForm({
      ...EMPTY_SINGLE_FORM,
      date: todayLocalISO(),
      term: filters.term || (period?.term ? String(period.term) : ''),
      year: filters.year || (period?.year ? String(period.year) : ''),
    })
    setShowModal(true)
    if (initialClassId) {
      loadSingleStudents(initialClassId)
    } else {
      singleRequestRef.current += 1
      setSingleStudents([])
      setSingleLoading(false)
    }
  }

  const handleSingleClassChange = (classId) => {
    setSingleClassId(classId)
    setModalError('')
    setForm(prev => ({ ...prev, studentId: '' }))
    if (!classId) {
      singleRequestRef.current += 1
      setSingleStudents([])
      setSingleLoading(false)
      return
    }
    loadSingleStudents(classId)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setModalError('')
    if (!form.studentId) {
      setModalError('Select a learner first.')
      return
    }
    if (!form.term) {
      setModalError('Select a term.')
      return
    }
    const year = Number(form.year)
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setModalError('Enter a valid year between 2000 and 2100.')
      return
    }
    if (form.date > todayLocalISO()) {
      setModalError('Attendance cannot be recorded for a future date.')
      return
    }
    setSingleSaving(true)
    try {
      await attendanceAPI.create({
        studentId: Number(form.studentId),
        date: form.date,
        status: form.status,
        remarks: form.remarks.trim(),
        term: String(form.term),
        year,
      })
      setShowModal(false)
      setForm(prev => ({ ...prev, studentId: '', remarks: '' }))
      notifySuccess('Attendance recorded successfully.')
      await fetchReport(filters, true)
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to record attendance.'))
    } finally {
      setSingleSaving(false)
    }
  }

  const loadBulkRegister = useCallback(async (classId, date) => {
    if (!classId || !date) {
      bulkRequestRef.current += 1
      setBulkRows([])
      setBulkExistingCount(0)
      setBulkLoading(false)
      return
    }
    const requestId = ++bulkRequestRef.current
    setBulkLoading(true)
    setBulkError('')
    setBulkRows([])
    setBulkExistingCount(0)
    try {
      const [students, existingRes] = await Promise.all([
        fetchAllStudents({ classId }),
        attendanceAPI.getClassAttendance(classId, { date }),
      ])
      if (bulkRequestRef.current !== requestId) return
      const existingList = Array.isArray(existingRes.data?.data)
        ? existingRes.data.data
        : Array.isArray(existingRes.data)
          ? existingRes.data
          : []
      const existingByStudent = new Map(existingList.map(record => [Number(record.studentId), record]))
      let existingCount = 0
      const rows = students.map(student => {
        const existing = existingByStudent.get(Number(student.id))
        if (existing) existingCount += 1
        return {
          studentId: student.id,
          fullName: student.fullName,
          admissionNo: student.admissionNo,
          status: existing?.status ?? 'PRESENT',
          existing: Boolean(existing),
        }
      })
      setBulkRows(rows)
      setBulkExistingCount(existingCount)
    } catch (err) {
      if (bulkRequestRef.current !== requestId) return
      setBulkError(apiErrorMessage(err, 'Failed to load learners for this class.'))
    } finally {
      if (bulkRequestRef.current === requestId) setBulkLoading(false)
    }
  }, [])

  const openBulkModal = () => {
    setBulkError('')
    const initialClassId = filters.classId || ''
    const initialDate = todayLocalISO()
    setBulkClassId(initialClassId)
    setBulkDate(initialDate)
    setBulkTerm(filters.term || (period?.term ? String(period.term) : ''))
    setBulkYear(filters.year || (period?.year ? String(period.year) : ''))
    setBulkRows([])
    setBulkExistingCount(0)
    setShowBulkModal(true)
    if (initialClassId) loadBulkRegister(initialClassId, initialDate)
  }

  const handleBulkClassChange = (classId) => {
    setBulkClassId(classId)
    setBulkError('')
    if (!classId) {
      bulkRequestRef.current += 1
      setBulkRows([])
      setBulkExistingCount(0)
      setBulkLoading(false)
      return
    }
    loadBulkRegister(classId, bulkDate)
  }

  const handleBulkDateChange = (date) => {
    setBulkDate(date)
    setBulkError('')
    if (!date) {
      bulkRequestRef.current += 1
      setBulkRows([])
      setBulkExistingCount(0)
      setBulkLoading(false)
      return
    }
    if (bulkClassId) loadBulkRegister(bulkClassId, date)
  }

  const handleBulkStatusChange = (studentId, status) => {
    setBulkRows(rows => rows.map(row => (row.studentId === studentId ? { ...row, status } : row)))
  }

  const markAllPresent = () => {
    setBulkRows(rows => rows.map(row => ({ ...row, status: 'PRESENT' })))
  }

  const bulkCounts = useMemo(() => {
    const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 }
    for (const row of bulkRows) {
      if (counts[row.status] != null) counts[row.status] += 1
    }
    return counts
  }, [bulkRows])

  const handleBulkSubmit = async (event) => {
    event.preventDefault()
    setBulkError('')
    if (!bulkClassId || !bulkDate || !bulkTerm || !bulkYear) {
      setBulkError('Please fill in class, date, term, and year.')
      return
    }
    if (bulkDate > todayLocalISO()) {
      setBulkError('Attendance cannot be recorded for a future date.')
      return
    }
    const year = Number(bulkYear)
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setBulkError('Enter a valid year between 2000 and 2100.')
      return
    }
    if (bulkSubmitting || bulkLoading) return
    if (bulkRows.length === 0) {
      setBulkError('No learners found in this class.')
      return
    }
    setBulkSubmitting(true)
    try {
      const { data } = await attendanceAPI.bulkCreate({
        classId: Number(bulkClassId),
        date: bulkDate,
        term: String(bulkTerm),
        year,
        records: bulkRows.map(row => ({ studentId: row.studentId, status: row.status })),
      })
      const result = data?.data ?? {}
      setShowBulkModal(false)
      bulkRequestRef.current += 1
      setBulkClassId('')
      setBulkDate(todayLocalISO())
      setBulkTerm('')
      setBulkYear('')
      setBulkRows([])
      setBulkExistingCount(0)
      setBulkLoading(false)
      notifySuccess(`Register saved: ${result.created ?? 0} created, ${result.updated ?? 0} updated.`)
      await fetchReport(filters, true)
    } catch (err) {
      setBulkError(apiErrorMessage(err, 'Failed to save the attendance register.'))
    } finally {
      setBulkSubmitting(false)
    }
  }

  const loadStudentDetail = useCallback(async (row, activeFilters) => {
    if (!row) return
    const requestId = ++detailRequestRef.current
    setDetailLoading(true)
    setDetailError('')
    try {
      const params = {}
      if (activeFilters?.term) params.term = activeFilters.term
      if (activeFilters?.year) params.year = activeFilters.year
      const { data } = await attendanceAPI.getStudentAttendance(row.studentId, params)
      if (requestId !== detailRequestRef.current) return
      setDetailAttendance(data?.data ?? null)
    } catch (err) {
      if (requestId !== detailRequestRef.current) return
      setDetailAttendance(null)
      setDetailError(apiErrorMessage(err, 'Failed to load learner attendance.'))
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false)
    }
  }, [])

  const openDetail = (row) => {
    setDetailStudent(row)
    setDetailAttendance(null)
    setDetailError('')
    loadStudentDetail(row, filters)
  }

  const closeDetail = () => {
    detailRequestRef.current += 1
    setDetailStudent(null)
    setDetailAttendance(null)
    setDetailError('')
    setDetailLoading(false)
  }

  const openEditRecord = (record) => {
    setEditError('')
    setEditingRecord({
      id: record.id,
      status: record.status,
      remarks: record.remarks ?? '',
      date: record.date,
    })
  }

  const handleEditRecordSubmit = async (event) => {
    event.preventDefault()
    if (!editingRecord) return
    setEditError('')
    if (!editingRecord.status) {
      setEditError('Select a status for this record.')
      return
    }
    setEditSaving(true)
    try {
      await attendanceAPI.update(editingRecord.id, {
        status: editingRecord.status,
        remarks: editingRecord.remarks.trim(),
      })
      setEditingRecord(null)
      notifySuccess('Attendance record updated.')
      await fetchReport(filters, true)
      if (detailStudent) await loadStudentDetail(detailStudent, filters)
    } catch (err) {
      setEditError(apiErrorMessage(err, 'Failed to update attendance record.'))
    } finally {
      setEditSaving(false)
    }
  }

  const handleDeleteRecord = async () => {
    if (!deleteRecord) return
    setDeletingRecord(true)
    try {
      await attendanceAPI.delete(deleteRecord.id)
      setDeleteRecord(null)
      notifySuccess('Attendance record deleted.')
      await fetchReport(filters, true)
      if (detailStudent) await loadStudentDetail(detailStudent, filters)
    } catch (err) {
      setDeleteRecord(null)
      notifyError(apiErrorMessage(err, 'Failed to delete attendance record.'))
    } finally {
      setDeletingRecord(false)
    }
  }

  // ── STUDENT VIEW ──────────────────────────────────────────────────────────
  if (isStudent) {
    const att = myAttendance
    const pct = att?.total > 0 ? ((att.present / att.total) * 100).toFixed(1) : '0.0'
    const pctNum = parseFloat(pct)
    const records = att?.records ?? []

    return (
      <Layout>
        <div className="space-y-6">
          <PageHeader
            title="My Attendance"
            subtitle={att
              ? `${att.total} recorded ${att.total === 1 ? 'day' : 'days'} · ${pct}% attendance`
              : 'Your personal attendance record'}
          />
          <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

          {loading ? (
            <Card><SkeletonTable rows={4} cols={4} /></Card>
          ) : !att || att.total === 0 ? (
            <Card>
              <EmptyState
                icon={CalendarCheck}
                title="No attendance records"
                description="Your attendance will appear here once it has been recorded."
              />
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                  title="Attendance Rate"
                  value={`${pct}%`}
                  icon={CalendarCheck}
                  color={pctNum >= 75 ? 'emerald' : pctNum >= 50 ? 'amber' : 'rose'}
                  trend={`${att.total} ${att.total === 1 ? 'record' : 'records'}`}
                />
                <StatCard title="Present" value={att.present ?? 0} icon={CheckCircle2} color="emerald" />
                <StatCard title="Absent" value={att.absent ?? 0} icon={XCircle} color="rose" />
                <StatCard title="Late" value={att.late ?? 0} icon={Clock} color="amber" trend={`${att.excused ?? 0} excused`} />
              </div>

              <Card>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-800">Attendance History</h3>
                  <Badge variant="gray">{records.length} {records.length === 1 ? 'day' : 'days'}</Badge>
                </div>
                {records.length === 0 ? (
                  <EmptyState
                    icon={CalendarCheck}
                    title="No attendance history"
                    description="Daily records will appear here as they are marked."
                  />
                ) : (
                  <>
                    <div className="table-wrapper hidden md:block">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Status</th>
                            <th>Term</th>
                            <th>Remarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          {records.map((record, index) => (
                            <tr key={record.id ?? index}>
                              <td className="whitespace-nowrap text-slate-600">{formatDateOnly(record.date)}</td>
                              <td>
                                <Badge variant={STATUS_BADGE[record.status] ?? 'gray'}>
                                  {STATUS_LABEL[record.status] ?? record.status}
                                </Badge>
                              </td>
                              <td className="whitespace-nowrap text-slate-500">Term {record.term} · {record.year}</td>
                              <td className="text-slate-500">{record.remarks || <span className="italic text-slate-300">—</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-3 md:hidden">
                      {records.map((record, index) => (
                        <div key={record.id ?? index} className="rounded-xl border border-surface-200 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-slate-800">{formatDateOnly(record.date)}</p>
                              <p className="text-xs text-slate-400">Term {record.term} · {record.year}</p>
                            </div>
                            <Badge variant={STATUS_BADGE[record.status] ?? 'gray'}>
                              {STATUS_LABEL[record.status] ?? record.status}
                            </Badge>
                          </div>
                          {record.remarks && (
                            <p className="mt-2 text-xs text-slate-500">{record.remarks}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Card>
            </>
          )}
        </div>
      </Layout>
    )
  }

  // ── ADMIN / TEACHER VIEW ──────────────────────────────────────────────────
  const detailRate = detailAttendance?.total > 0
    ? ((detailAttendance.present / detailAttendance.total) * 100).toFixed(1)
    : '0.0'
  const detailRateNum = parseFloat(detailRate)
  const detailRecords = detailAttendance?.records ?? []

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Attendance"
          subtitle="Take daily registers and review learner attendance summaries"
          actions={(
            <>
              <Button variant="secondary" onClick={openSingleModal}>
                <Plus className="h-4 w-4" />Mark Learner
              </Button>
              <Button onClick={openBulkModal}>
                <CheckSquare className="h-4 w-4" />Take Register
              </Button>
            </>
          )}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        {!loading && report.length > 0 && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              title="Attendance Rate"
              value={`${overallRate}%`}
              icon={CalendarCheck}
              color={overallRateNum >= 75 ? 'emerald' : overallRateNum >= 50 ? 'amber' : 'rose'}
              trend={`${totals.total} ${totals.total === 1 ? 'record' : 'records'}`}
            />
            <StatCard title="Present" value={totals.present} icon={CheckCircle2} color="emerald" />
            <StatCard title="Absent" value={totals.absent} icon={XCircle} color="rose" />
            <StatCard title="Late" value={totals.late} icon={Clock} color="amber" trend={`${totals.excused} excused`} />
          </div>
        )}

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setRateFilter('')}
                aria-pressed={!rateFilter}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  !rateFilter
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                }`}
              >
                All learners
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">
                  {rateCounts.ALL}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRateFilter('GOOD')}
                aria-pressed={rateFilter === 'GOOD'}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  rateFilter === 'GOOD'
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                }`}
              >
                <Badge variant="success">75% and above</Badge>
                <span className="text-[11px] font-semibold text-slate-500">{rateCounts.GOOD}</span>
              </button>
              <button
                type="button"
                onClick={() => setRateFilter('LOW')}
                aria-pressed={rateFilter === 'LOW'}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  rateFilter === 'LOW'
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                }`}
              >
                <Badge variant="danger">Below 75%</Badge>
                <span className="text-[11px] font-semibold text-slate-500">{rateCounts.LOW}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder="Search learner or admission no…"
                className="sm:max-w-none"
              />
              <Select
                aria-label="Filter by class"
                value={filters.classId}
                placeholder="All classes"
                onChange={event => setFilters(prev => ({ ...prev, classId: event.target.value }))}
                options={classOptions}
              />
              <Select
                aria-label="Filter by term"
                value={filters.term}
                placeholder="All terms"
                onChange={event => setFilters(prev => ({ ...prev, term: event.target.value }))}
                options={TERM_OPTIONS}
              />
              <Select
                aria-label="Filter by year"
                value={filters.year}
                placeholder="All years"
                onChange={event => setFilters(prev => ({ ...prev, year: event.target.value }))}
                options={yearOptions}
              />
            </div>
            <ActiveFilters
              filters={activeFilters}
              onClearAll={activeFilters.length > 0 ? clearAllFilters : undefined}
            />
          </div>

          {loading ? (
            <SkeletonTable rows={5} cols={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title={hasClientFilters
                ? 'No learners match your filters'
                : hasSelectionFilters
                  ? 'No attendance records for this selection'
                  : 'No attendance records yet'}
              description={hasClientFilters
                ? 'Try adjusting or clearing your search or attendance filter.'
                : hasSelectionFilters
                  ? 'Take a register or choose another class or period.'
                  : 'Take a register for a class to start building attendance records.'}
              action={hasClientFilters
                ? <Button variant="secondary" onClick={clearClientFilters}>Clear filters</Button>
                : <Button onClick={openBulkModal}><CheckSquare className="h-4 w-4" />Take Register</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Learner</th>
                      <th>Present</th>
                      <th>Absent</th>
                      <th>Late</th>
                      <th>Excused</th>
                      <th>Attendance</th>
                      <th className="text-right">View</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(row => {
                      const pct = rateOf(row)
                      return (
                        <tr key={row.studentId} className="cursor-pointer" onClick={() => openDetail(row)}>
                          <td>
                            <div className="flex items-center gap-3">
                              <PersonAvatar name={row.studentName || 'Learner'} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">
                                  {row.studentName ?? `Learner #${row.studentId}`}
                                </p>
                                {row.admissionNo && (
                                  <p className="text-xs text-slate-400">{row.admissionNo}</p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td><Badge variant="success">{row.present ?? 0}</Badge></td>
                          <td><Badge variant="danger">{row.absent ?? 0}</Badge></td>
                          <td><Badge variant="warning">{row.late ?? 0}</Badge></td>
                          <td><Badge variant="info">{row.excused ?? 0}</Badge></td>
                          <td>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-200">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500'
                                  }`}
                                  style={{ width: `${Math.min(pct, 100)}%` }}
                                />
                              </div>
                              <span className={`text-xs font-semibold ${
                                pct >= 75 ? 'text-emerald-600' : pct >= 50 ? 'text-amber-600' : 'text-red-600'
                              }`}>
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={event => { event.stopPropagation(); openDetail(row) }}
                              className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
                              aria-label={`View attendance for ${row.studentName || 'learner'}`}
                              title="View attendance history"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {visible.map(row => {
                  const pct = rateOf(row)
                  const tone = pct >= 75 ? 'text-emerald-600' : pct >= 50 ? 'text-amber-600' : 'text-red-600'
                  const bar = pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500'
                  return (
                    <div
                      key={row.studentId}
                      className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                      onClick={() => openDetail(row)}
                    >
                      <div className="flex items-start gap-3">
                        <PersonAvatar name={row.studentName || 'Learner'} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">
                            {row.studentName ?? `Learner #${row.studentId}`}
                          </p>
                          {row.admissionNo && (
                            <p className="text-xs text-slate-400">{row.admissionNo}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className={`text-sm font-bold ${tone}`}>{pct.toFixed(1)}%</p>
                          <p className="text-[11px] text-slate-400">attendance</p>
                        </div>
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); openDetail(row) }}
                          className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
                          aria-label={`View attendance for ${row.studentName || 'learner'}`}
                          title="View attendance history"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5">
                          <p className="text-sm font-semibold text-emerald-700">{row.present ?? 0}</p>
                          <p className="text-[10px] font-medium uppercase tracking-wide text-emerald-600">Present</p>
                        </div>
                        <div className="rounded-lg border border-red-200 bg-red-50 px-2 py-1.5">
                          <p className="text-sm font-semibold text-red-700">{row.absent ?? 0}</p>
                          <p className="text-[10px] font-medium uppercase tracking-wide text-red-600">Absent</p>
                        </div>
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5">
                          <p className="text-sm font-semibold text-amber-700">{row.late ?? 0}</p>
                          <p className="text-[10px] font-medium uppercase tracking-wide text-amber-600">Late</p>
                        </div>
                        <div className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5">
                          <p className="text-sm font-semibold text-blue-700">{row.excused ?? 0}</p>
                          <p className="text-[10px] font-medium uppercase tracking-wide text-blue-600">Excused</p>
                        </div>
                      </div>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-200">
                        <div className={`h-1.5 rounded-full ${bar}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>

              <Pagination
                totalItems={filtered.length}
                currentPage={page}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                summary={`${report.length} total`}
              />
            </>
          )}
        </Card>
      </div>

      <DetailDrawer
        open={Boolean(detailStudent)}
        onClose={closeDetail}
        title={detailStudent?.studentName || 'Learner'}
        subtitle={detailStudent?.admissionNo || 'Attendance history'}
        leading={<PersonAvatar name={detailStudent?.studentName || 'Learner'} size="md" />}
        footer={<Button variant="secondary" onClick={closeDetail}>Close</Button>}
      >
        {detailLoading ? (
          <SkeletonTable rows={4} cols={3} />
        ) : detailError ? (
          <ErrorBanner onClose={() => setDetailError('')}>{detailError}</ErrorBanner>
        ) : detailAttendance ? (
          <>
            <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">Attendance rate</p>
                  <p className="mt-1 text-2xl font-bold text-brand-700">{detailRate}%</p>
                </div>
                <Badge variant={detailRateNum >= 75 ? 'success' : detailRateNum >= 50 ? 'warning' : 'danger'}>
                  {detailRateNum >= 75 ? 'Good standing' : detailRateNum >= 50 ? 'Needs attention' : 'At risk'}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-brand-700/70">
                Based on {detailAttendance.total} recorded {detailAttendance.total === 1 ? 'day' : 'days'}
                {filters.term ? ` in Term ${filters.term}` : ''}
                {filters.year ? `, ${filters.year}` : ''}.
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-2.5">
                <p className="text-lg font-bold text-emerald-700">{detailAttendance.present ?? 0}</p>
                <p className="text-[10px] font-medium uppercase tracking-wide text-emerald-600">Present</p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50 px-2 py-2.5">
                <p className="text-lg font-bold text-red-700">{detailAttendance.absent ?? 0}</p>
                <p className="text-[10px] font-medium uppercase tracking-wide text-red-600">Absent</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-2 py-2.5">
                <p className="text-lg font-bold text-amber-700">{detailAttendance.late ?? 0}</p>
                <p className="text-[10px] font-medium uppercase tracking-wide text-amber-600">Late</p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-2 py-2.5">
                <p className="text-lg font-bold text-blue-700">{detailAttendance.excused ?? 0}</p>
                <p className="text-[10px] font-medium uppercase tracking-wide text-blue-600">Excused</p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Attendance History ({detailRecords.length})
              </p>
              {detailRecords.length === 0 ? (
                <p className="rounded-xl border border-dashed border-surface-200 px-3 py-4 text-center text-sm text-slate-400">
                  No attendance records found for this period.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detailRecords.map((record, index) => (
                    <li key={record.id ?? index} className="rounded-xl border border-surface-200 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800">{formatDateOnly(record.date)}</p>
                          <p className="text-xs text-slate-400">Term {record.term} · {record.year}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Badge variant={STATUS_BADGE[record.status] ?? 'gray'}>
                            {STATUS_LABEL[record.status] ?? record.status}
                          </Badge>
                          <button
                            type="button"
                            onClick={() => openEditRecord(record)}
                            className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
                            aria-label={`Edit attendance for ${formatDateOnly(record.date)}`}
                            title="Edit record"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteRecord(record)}
                            className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
                            aria-label={`Delete attendance for ${formatDateOnly(record.date)}`}
                            title="Delete record"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {record.remarks && (
                        <p className="mt-2 text-xs text-slate-500">{record.remarks}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : null}
      </DetailDrawer>

      <Modal
        isOpen={showModal}
        onClose={() => { if (!singleSaving) setShowModal(false) }}
        title="Mark Attendance"
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={singleSaving}>Cancel</Button>,
          <Button key="s" type="submit" form="attendance-single-form" disabled={singleSaving}>
            {singleSaving ? 'Saving…' : 'Save Attendance'}
          </Button>,
        ]}
      >
        {modalError && <div className="mb-4"><ErrorBanner onClose={() => setModalError('')}>{modalError}</ErrorBanner></div>}
        <form id="attendance-single-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Class"
              value={singleClassId}
              placeholder="Select a class"
              onChange={event => handleSingleClassChange(event.target.value)}
              options={classOptions}
              required
            />
            <Select
              label="Learner"
              value={form.studentId}
              placeholder={singleClassId
                ? singleLoading
                  ? 'Loading learners…'
                  : 'Select learner'
                : 'Select a class first'}
              onChange={event => setForm(prev => ({ ...prev, studentId: event.target.value }))}
              options={singleStudents.map(student => ({
                value: String(student.id),
                label: student.admissionNo ? `${student.fullName} (${student.admissionNo})` : student.fullName,
              }))}
              required
              disabled={!singleClassId || singleLoading}
            />
          </div>
          {singleClassId && singleLoading && (
            <p className="flex items-center gap-1.5 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />Loading learners…
            </p>
          )}
          {singleClassId && !singleLoading && singleStudents.length === 0 && !modalError && (
            <p className="text-xs text-slate-400">No learners found in this class.</p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Date"
              type="date"
              value={form.date}
              max={todayLocalISO()}
              onChange={event => setForm(prev => ({ ...prev, date: event.target.value }))}
              required
            />
            <Select
              label="Term"
              value={form.term}
              placeholder="Select term"
              onChange={event => setForm(prev => ({ ...prev, term: event.target.value }))}
              options={TERM_OPTIONS}
              required
            />
            <Input
              label="Year"
              type="number"
              min="2000"
              max="2100"
              value={form.year}
              onChange={event => setForm(prev => ({ ...prev, year: event.target.value }))}
              required
            />
          </div>

          <div className="space-y-1.5">
            <p className="block text-sm font-medium text-slate-700">
              Status<span className="ml-0.5 text-red-500">*</span>
            </p>
            <StatusPicker
              value={form.status}
              onChange={status => setForm(prev => ({ ...prev, status }))}
              disabled={singleSaving}
            />
          </div>

          <Input
            label="Remarks (optional)"
            value={form.remarks}
            onChange={event => setForm(prev => ({ ...prev, remarks: event.target.value }))}
            placeholder="e.g. Arrived at 8:15 am with a note"
            maxLength={500}
          />
        </form>
      </Modal>

      <Modal
        isOpen={showBulkModal}
        onClose={() => {
          if (!bulkSubmitting) {
            bulkRequestRef.current += 1
            setShowBulkModal(false)
          }
        }}
        title="Take Attendance Register"
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => { bulkRequestRef.current += 1; setShowBulkModal(false) }} disabled={bulkSubmitting}>Cancel</Button>,
          <Button
            key="s"
            type="submit"
            form="attendance-bulk-form"
            disabled={bulkSubmitting || bulkLoading || !bulkClassId || !bulkDate || bulkRows.length === 0}
          >
            {bulkSubmitting
              ? 'Saving register…'
              : bulkRows.length > 0
                ? `Save Register (${bulkRows.length})`
                : 'Save Register'}
          </Button>,
        ]}
      >
        {bulkError && <div className="mb-4"><ErrorBanner onClose={() => setBulkError('')}>{bulkError}</ErrorBanner></div>}
        <form id="attendance-bulk-form" onSubmit={handleBulkSubmit} className="space-y-4">
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-relaxed text-blue-800">
            {bulkClassId && bulkDate
              ? bulkExistingCount > 0
                ? `${bulkExistingCount} ${bulkExistingCount === 1 ? 'learner is' : 'learners are'} already recorded on ${formatDateOnly(bulkDate)}. Saved statuses are loaded below — saving updates those records and adds the rest. Existing remarks are kept.`
                : `Saving marks every learner in the selected class for ${formatDateOnly(bulkDate)}. Records are never duplicated for the same learner and date.`
              : 'Pick a class and date to load learners. Every learner starts as Present unless you change their status.'}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Class"
              value={bulkClassId}
              placeholder="Select a class"
              onChange={event => handleBulkClassChange(event.target.value)}
              options={classOptions}
              required
              disabled={bulkSubmitting}
            />
            <Input
              label="Date"
              type="date"
              value={bulkDate}
              max={todayLocalISO()}
              onChange={event => handleBulkDateChange(event.target.value)}
              required
              disabled={bulkSubmitting}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Term"
              value={bulkTerm}
              placeholder="Select term"
              onChange={event => setBulkTerm(event.target.value)}
              options={TERM_OPTIONS}
              required
              disabled={bulkSubmitting}
            />
            <Input
              label="Year"
              type="number"
              min="2000"
              max="2100"
              value={bulkYear}
              onChange={event => setBulkYear(event.target.value)}
              required
              disabled={bulkSubmitting}
            />
          </div>

          {bulkLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-surface-200 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading learners and saved records…
            </div>
          ) : bulkRows.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="success">Present {bulkCounts.PRESENT}</Badge>
                  <Badge variant="danger">Absent {bulkCounts.ABSENT}</Badge>
                  <Badge variant="warning">Late {bulkCounts.LATE}</Badge>
                  <Badge variant="info">Excused {bulkCounts.EXCUSED}</Badge>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={markAllPresent}
                  disabled={bulkSubmitting}
                >
                  Mark all present
                </Button>
              </div>

              <ul className="max-h-[46vh] divide-y divide-surface-200 overflow-y-auto rounded-xl border border-surface-200">
                {bulkRows.map(row => (
                  <li
                    key={row.studentId}
                    className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PersonAvatar name={row.fullName || 'Learner'} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{row.fullName}</p>
                        <p className="truncate text-xs text-slate-400">{row.admissionNo || 'No admission number'}</p>
                      </div>
                      {row.existing && <Badge variant="gray" className="shrink-0">Recorded</Badge>}
                    </div>
                    <div className="sm:w-[310px] sm:shrink-0">
                      <StatusPicker
                        value={row.status}
                        onChange={status => handleBulkStatusChange(row.studentId, status)}
                        disabled={bulkSubmitting}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : bulkClassId && bulkDate && !bulkError ? (
            <p className="rounded-xl border border-dashed border-surface-200 py-5 text-center text-sm text-slate-400">
              No learners found in this class.
            </p>
          ) : null}
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(editingRecord)}
        onClose={() => { if (!editSaving) { setEditingRecord(null); setEditError('') } }}
        title={editingRecord?.date ? `Edit Attendance · ${formatDateOnly(editingRecord.date)}` : 'Edit Attendance Record'}
        size="sm"
        actions={[
          <Button key="c" variant="secondary" onClick={() => { setEditingRecord(null); setEditError('') }} disabled={editSaving}>Cancel</Button>,
          <Button key="s" type="submit" form="attendance-record-form" disabled={editSaving}>
            {editSaving ? 'Saving…' : 'Save Changes'}
          </Button>,
        ]}
      >
        {editError && <div className="mb-4"><ErrorBanner onClose={() => setEditError('')}>{editError}</ErrorBanner></div>}
        {editingRecord && (
          <form id="attendance-record-form" onSubmit={handleEditRecordSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <p className="block text-sm font-medium text-slate-700">
                Status<span className="ml-0.5 text-red-500">*</span>
              </p>
              <StatusPicker
                value={editingRecord.status}
                onChange={status => setEditingRecord(prev => ({ ...prev, status }))}
                disabled={editSaving}
              />
            </div>
            <Input
              label="Remarks (optional)"
              value={editingRecord.remarks}
              onChange={event => setEditingRecord(prev => ({ ...prev, remarks: event.target.value }))}
              placeholder="Add a note for this day"
              maxLength={500}
              disabled={editSaving}
            />
          </form>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteRecord)}
        onClose={() => { if (!deletingRecord) setDeleteRecord(null) }}
        onConfirm={handleDeleteRecord}
        loading={deletingRecord}
        title="Delete Attendance Record"
        confirmLabel="Delete Record"
        message={deleteRecord
          ? `Delete the ${(STATUS_LABEL[deleteRecord.status] ?? 'attendance').toLowerCase()} record for ${detailStudent?.studentName || 'this learner'} on ${formatDateOnly(deleteRecord.date)}? This cannot be undone.`
          : ''}
      />
    </Layout>
  )
}
