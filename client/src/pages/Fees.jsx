import { useState, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, Modal, Alert, EmptyState, SkeletonTable, PageHeader, Badge, StatCard, ConfirmModal } from '../components/ui'
import { feeAPI, academicAPI, analyticsAPI, fetchAllStudents, apiErrorMessage } from '../api'
import { notifyError, notifySuccess } from '../utils/toast'
import { resolveActiveFeePeriod } from '../utils/feePeriod'
import { CBC_FORM_GRADES, formatGrade as formatCbcGrade, gradeRank } from '../utils/cbc'

import { DollarSign, Plus, Trash2, Pencil, CreditCard, Users, TrendingUp, AlertCircle, RefreshCw, Settings, CheckCircle2, Search, X } from 'lucide-react'

const NOW = new Date()
const CURRENT_YEAR = NOW.getFullYear()
const CURRENT_MONTH = NOW.getMonth() + 1
const CURRENT_TERM = String(CURRENT_MONTH <= 4 ? 1 : CURRENT_MONTH <= 8 ? 2 : 3)
const DEFAULT_YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1]
const DEFAULT_GRADES = CBC_FORM_GRADES

const TERMS   = [{value:'1',label:'Term 1'},{value:'2',label:'Term 2'},{value:'3',label:'Term 3'}]
const METHODS = [{value:'CASH',label:'Cash'},{value:'MPESA',label:'M-Pesa'},{value:'BANK',label:'Bank Transfer'}]

const STATUS_BADGE = { PAID: 'success', PARTIAL: 'warning', UNPAID: 'danger' }

const fmt = (val) => `KES ${Number(val || 0).toLocaleString()}`
const formatGrade = (grade) => (grade ? formatCbcGrade(grade) : '—')
const termLabel = (term) => TERMS.find(t => t.value === String(term))?.label ?? `Term ${term}`
const inlineErrorClass = 'bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3'

export default function Fees() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTermParam = searchParams.get('term')
  const initialYearParam = searchParams.get('year')
  const hasExplicitPeriod = /^[123]$/.test(initialTermParam ?? '') && /^\d{4}$/.test(initialYearParam ?? '')

  const [tab, setTab]               = useState('overview')
  const [overview, setOverview]     = useState([])
  const [structures, setStructures] = useState([])
  const [students, setStudents]     = useState([])
  const [loading, setLoading]       = useState(true)
  const [loadErrors, setLoadErrors] = useState({ overview: '', structures: '', students: '' })
  const [defaultersError, setDefaultersError] = useState('')
  const [defaulters, setDefaulters] = useState([])
  const [defaultersTick, setDefaultersTick] = useState(0)

  const [filterTerm, setFilterTerm] = useState(hasExplicitPeriod ? initialTermParam : CURRENT_TERM)
  const [filterYear, setFilterYear] = useState(hasExplicitPeriod ? initialYearParam : String(CURRENT_YEAR))
  const [filterGrade, setFilterGrade] = useState(searchParams.get('grade') || '')
  const [ledgerPeriods, setLedgerPeriods] = useState([])
  const [periodReady, setPeriodReady] = useState(hasExplicitPeriod)

  const [showStructureModal, setShowStructureModal] = useState(false)
  const [editingStructure, setEditingStructure] = useState(null)
  const [showPaymentModal, setShowPaymentModal]     = useState(false)
  const [structureForm, setStructureForm] = useState({ grade: DEFAULT_GRADES[0], term: CURRENT_TERM, year: String(CURRENT_YEAR), amount: '', description: '' })
  const [paymentForm, setPaymentForm]     = useState({ studentId: '', amount: '', method: 'CASH', mpesaRef: '', notes: '', term: CURRENT_TERM, year: String(CURRENT_YEAR) })
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [modalError, setModalError] = useState('')
  const [saving, setSaving] = useState(false)
  const [generatingInvoices, setGeneratingInvoices] = useState(false)
  const [deleteStructureId, setDeleteStructureId] = useState(null)
  const [deletingStructure, setDeletingStructure] = useState(false)

  const [showSetupWizard, setShowSetupWizard] = useState(false)
  const [setupStep, setSetupStep] = useState(1)
  const [setupTerm, setSetupTerm] = useState(CURRENT_TERM)
  const [setupYear, setSetupYear] = useState(String(CURRENT_YEAR))
  const [setupRows, setSetupRows] = useState([])
  const [setupError, setSetupError] = useState('')
  const [savingSetup, setSavingSetup] = useState(false)

  const initialPeriodApplied = useRef(hasExplicitPeriod)
  const overviewRequestRef = useRef(0)

  useEffect(() => { loadStaticData() }, [])
  useEffect(() => { if (periodReady) loadOverview() }, [periodReady, filterTerm, filterYear, filterGrade])

  useEffect(() => {
    let active = true
    Promise.allSettled([
      academicAPI.getYears(),
      analyticsAPI.feePeriods(),
    ]).then(([yearsRes, periodsRes]) => {
      if (!active) return
      const records = yearsRes.status === 'fulfilled' ? yearsRes.value.data.data ?? [] : []
      const periods = periodsRes.status === 'fulfilled' ? periodsRes.value.data.data ?? [] : []
      setLedgerPeriods(periods)
      if (!initialPeriodApplied.current) {
        const resolved = resolveActiveFeePeriod(periods, records)
        initialPeriodApplied.current = true
        setFilterTerm(resolved.term)
        setFilterYear(resolved.year)
        setStructureForm(prev => ({ ...prev, term: resolved.term, year: resolved.year }))
        setPaymentForm(prev => ({ ...prev, term: resolved.term, year: resolved.year }))
        setSetupTerm(resolved.term)
        setSetupYear(resolved.year)
      }
    }).finally(() => {
      if (active) setPeriodReady(true)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!periodReady) return
    const next = new URLSearchParams()
    next.set('term', filterTerm)
    next.set('year', filterYear)
    if (filterGrade) next.set('grade', filterGrade)
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true })
    }
  }, [periodReady, filterTerm, filterYear, filterGrade, searchParams, setSearchParams])

  useEffect(() => {
    if (!periodReady || tab !== 'defaulters') return
    let active = true
    setDefaultersError('')
    feeAPI.getDefaulters({ term: filterTerm, year: filterYear, grade: filterGrade || undefined })
      .then(r => { if (active) setDefaulters(r.data.data ?? []) })
      .catch(err => {
        if (!active) return
        setDefaulters([])
        setDefaultersError(apiErrorMessage(err, 'Failed to load defaulters.'))
      })
    return () => { active = false }
  }, [periodReady, tab, filterTerm, filterYear, filterGrade, defaultersTick])

  useEffect(() => {
    if (!showSetupWizard) return
    const term = String(setupTerm).trim()
    const yearNum = Number(setupYear)
    const exact = new Map()
    const prior = []
    structures.forEach((structure) => {
      const grade = String(structure.grade)
      if (String(structure.term) === term && Number(structure.year) === yearNum) {
        exact.set(grade, structure)
      } else if (
        Number(structure.year) < yearNum
        || (Number(structure.year) === yearNum && Number(structure.term) < Number(term))
      ) {
        prior.push(structure)
      }
    })
    prior.sort((a, b) => Number(b.year) - Number(a.year) || Number(b.term) - Number(a.term))
    const latestPriorByGrade = new Map()
    prior.forEach((structure) => {
      const grade = String(structure.grade)
      if (!latestPriorByGrade.has(grade)) latestPriorByGrade.set(grade, structure)
    })

    const learnerCounts = new Map()
    const gradeSet = new Set(DEFAULT_GRADES)
    structures.forEach((structure) => { if (structure.grade) gradeSet.add(String(structure.grade)) })
    students.forEach((student) => {
      const grade = student.class?.grade
      if (!grade) return
      const key = String(grade)
      gradeSet.add(key)
      learnerCounts.set(key, (learnerCounts.get(key) ?? 0) + 1)
    })

    const rows = [...gradeSet]
      .sort((a, b) => gradeRank(a) - gradeRank(b) || String(a).localeCompare(String(b)))
      .map((grade) => {
        const existing = exact.get(grade) ?? null
        const source = existing ?? latestPriorByGrade.get(grade) ?? null
        return {
          grade,
          label: formatGrade(grade),
          learnerCount: learnerCounts.get(grade) ?? 0,
          existing,
          prefilled: !existing && Boolean(latestPriorByGrade.get(grade)),
          amount: source ? String(source.amount) : '',
          description: source?.description ?? '',
        }
      })
    setSetupRows(rows)
  }, [showSetupWizard, setupTerm, setupYear, structures, students])

  const allYearOptions = useMemo(() => {
    const years = new Set(DEFAULT_YEARS.map(String))
    structures.forEach((structure) => years.add(String(structure.year)))
    ledgerPeriods.forEach((period) => years.add(String(period.year)))
    years.add(String(CURRENT_YEAR))
    years.add(String(filterYear))
    years.add(String(setupYear))
    return [...years]
      .sort((a, b) => Number(b) - Number(a))
      .map((year) => ({ value: year, label: year }))
  }, [structures, ledgerPeriods, filterYear, setupYear])

  const gradeOptions = useMemo(() => {
    const grades = new Set(DEFAULT_GRADES)
    structures.forEach(s => { if (s.grade) grades.add(String(s.grade)) })
    students.forEach(s => { if (s.class?.grade) grades.add(String(s.class.grade)) })
    return [...grades]
      .sort((a, b) => gradeRank(a) - gradeRank(b) || String(a).localeCompare(String(b)))
      .map(grade => ({ value: grade, label: formatGrade(grade) }))
  }, [structures, students])

  const selectedStructures = useMemo(() => structures.filter(
    (structure) => String(structure.term) === filterTerm && Number(structure.year) === Number(filterYear)
  ), [structures, filterTerm, filterYear])

  const selectedGradesCount = useMemo(
    () => new Set(selectedStructures.map((structure) => String(structure.grade))).size,
    [selectedStructures]
  )
  const termIsSetUp = selectedGradesCount > 0
  const hasLedgerOnly = !termIsSetUp && overview.length > 0

  const studentsWithGradeCount = useMemo(
    () => students.filter((student) => Boolean(student.class?.grade)).length,
    [students]
  )
  const unassignedCount = Math.max(0, students.length - studentsWithGradeCount)
  const matchingStudentCount = useMemo(() => {
    if (!filterGrade) return students.length
    return students.filter((student) => String(student.class?.grade ?? '') === filterGrade).length
  }, [students, filterGrade])
  const unbilledCount = Math.max(0, matchingStudentCount - overview.length)
  const selectedGradeHasStructure = !filterGrade
    || selectedStructures.some((structure) => String(structure.grade) === filterGrade)

  const paymentStudentMatches = useMemo(() => {
    const query = studentSearch.trim().toLowerCase()
    if (!query) return students
    return students.filter((student) => [
      student.fullName,
      student.admissionNo,
      student.class?.name,
      student.class?.stream,
      student.class?.grade,
    ].some((value) => String(value ?? '').toLowerCase().includes(query)))
  }, [students, studentSearch])

  const selectedPaymentStudent = useMemo(
    () => students.find((student) => String(student.id) === String(selectedStudentId)) ?? null,
    [students, selectedStudentId]
  )

  const selectedPaymentBalance = useMemo(() => {
    if (String(paymentForm.term) !== String(filterTerm) || String(paymentForm.year) !== String(filterYear)) return null
    const row = overview.find((item) => String(item.student?.id) === String(selectedStudentId))
    return row ? Number(row.balance ?? 0) : null
  }, [overview, selectedStudentId, paymentForm.term, paymentForm.year, filterTerm, filterYear])

  const setupExistingGradeCount = useMemo(() => new Set(
    structures
      .filter((structure) => String(structure.term) === String(setupTerm) && Number(structure.year) === Number(setupYear))
      .map((structure) => String(structure.grade))
  ).size, [structures, setupTerm, setupYear])

  const setupConfiguredRows = useMemo(() => setupRows.filter((row) => {
    const raw = String(row.amount ?? '').trim()
    if (raw === '') return false
    const amount = Number(raw)
    return Number.isFinite(amount) && amount > 0
  }), [setupRows])

  const setupLearnerCount = useMemo(
    () => setupConfiguredRows.reduce((total, row) => total + row.learnerCount, 0),
    [setupConfiguredRows]
  )
  const setupExpected = useMemo(
    () => setupConfiguredRows.reduce((total, row) => total + Number(row.amount) * row.learnerCount, 0),
    [setupConfiguredRows]
  )

  const loadOverview = async ({ term = filterTerm, year = filterYear, grade = filterGrade } = {}) => {
    const requestId = ++overviewRequestRef.current
    setLoading(true)
    try {
      const res = await feeAPI.getOverview({ term, year, grade: grade || undefined })
      if (requestId !== overviewRequestRef.current) return
      setOverview(res.data.data ?? [])
      setLoadErrors(prev => ({ ...prev, overview: '' }))
    } catch (err) {
      if (requestId !== overviewRequestRef.current) return
      setOverview([])
      setLoadErrors(prev => ({ ...prev, overview: apiErrorMessage(err, 'Failed to load student fee balances.') }))
    } finally {
      if (requestId === overviewRequestRef.current) setLoading(false)
    }
  }

  const loadStaticData = async () => {
    const [structuresRes, studentsRes] = await Promise.allSettled([
      feeAPI.getStructures(),
      fetchAllStudents(),
    ])
    if (structuresRes.status === 'fulfilled') {
      setStructures(structuresRes.value.data.data ?? [])
      setLoadErrors(prev => ({ ...prev, structures: '' }))
    } else {
      setLoadErrors(prev => ({ ...prev, structures: apiErrorMessage(structuresRes.reason, 'Failed to load fee structures.') }))
    }
    if (studentsRes.status === 'fulfilled') {
      setStudents(studentsRes.value)
      setLoadErrors(prev => ({ ...prev, students: '' }))
    } else {
      setLoadErrors(prev => ({ ...prev, students: apiErrorMessage(studentsRes.reason, 'Failed to load students.') }))
    }
  }

  const refreshAll = async () => {
    await Promise.all([loadOverview(), loadStaticData()])
    setDefaultersTick(tick => tick + 1)
  }

  const handleRefresh = () => {
    setLoadErrors({ overview: '', structures: '', students: '' })
    setDefaultersError('')
    refreshAll()
  }

  const openStructureModal = (structure = null) => {
    setModalError('')
    setEditingStructure(structure)
    if (structure) {
      setStructureForm({
        grade: String(structure.grade),
        term: String(structure.term),
        year: String(structure.year),
        amount: String(structure.amount),
        description: structure.description ?? '',
      })
    } else {
      setStructureForm({
        grade: DEFAULT_GRADES[0],
        term: filterTerm,
        year: filterYear,
        amount: '',
        description: '',
      })
    }
    setShowStructureModal(true)
  }

  const closeStructureModal = () => {
    setShowStructureModal(false)
    setEditingStructure(null)
    setModalError('')
  }

  const handleSaveStructure = async (e) => {
    e.preventDefault(); setModalError(''); setSaving(true)
    const wasEditing = Boolean(editingStructure)
    try {
      const savedTerm = structureForm.term
      const savedYear = String(structureForm.year)
      const savedGrade = structureForm.grade
      const res = await feeAPI.createStructure({
        ...structureForm,
        amount: Number(structureForm.amount),
        year: Number(structureForm.year),
      })
      const applied = res.data?.data?.appliedStudents ?? 0
      closeStructureModal()

      const filterChanged = savedTerm !== filterTerm || savedYear !== filterYear || filterGrade !== ''
      if (filterChanged) {
        setFilterGrade('')
        setFilterTerm(savedTerm)
        setFilterYear(savedYear)
      }
      await loadStaticData()
      if (!filterChanged) await loadOverview()
      setDefaultersTick(tick => tick + 1)

      notifySuccess(applied > 0
        ? `Fee structure ${wasEditing ? 'updated' : 'saved'} and applied to ${applied} ${formatGrade(savedGrade)} learner${applied === 1 ? '' : 's'} for ${termLabel(savedTerm)} ${savedYear}.`
        : `Fee structure ${wasEditing ? 'updated' : 'saved'}, but no ${formatGrade(savedGrade)} learners are currently enrolled to bill.`)
    } catch (err) { setModalError(apiErrorMessage(err, 'Failed to save fee structure.')) }
    finally { setSaving(false) }
  }

  const handleDeleteStructure = async () => {
    setDeletingStructure(true)
    try {
      await feeAPI.deleteStructure(deleteStructureId)
      notifySuccess('Fee structure deleted successfully.')
      setDeleteStructureId(null)
      await refreshAll()
    } catch (err) {
      notifyError(apiErrorMessage(err, 'Failed to delete fee structure.'))
      setDeleteStructureId(null)
    } finally {
      setDeletingStructure(false)
    }
  }

  const handleSyncInvoices = async () => {
    setGeneratingInvoices(true)
    try {
      const res = await feeAPI.generateInvoices({ term: filterTerm, year: Number(filterYear) })
      const count = res.data.data?.created ?? 0
      await refreshAll()
      notifySuccess(count > 0
        ? `Invoice ledger synced for ${count} learner${count === 1 ? '' : 's'} in ${termLabel(filterTerm)} ${filterYear}.`
        : `No learners matched the fee setup for ${termLabel(filterTerm)} ${filterYear}.`)
    } catch (err) {
      notifyError(apiErrorMessage(err, 'Failed to sync invoices. Make sure fee structures exist for this term and year.'))
    } finally {
      setGeneratingInvoices(false)
    }
  }

  const openPaymentModal = () => {
    setModalError('')
    setSelectedStudentId('')
    setStudentSearch('')
    setPaymentForm({
      studentId: '',
      amount: '',
      method: 'CASH',
      mpesaRef: '',
      notes: '',
      term: filterTerm,
      year: filterYear,
    })
    setShowPaymentModal(true)
  }

  const closePaymentModal = () => {
    setShowPaymentModal(false)
    setModalError('')
    setStudentSearch('')
  }

  const handleSelectPaymentStudent = (studentId) => {
    setSelectedStudentId(studentId)
    const matchesWorkspacePeriod = String(paymentForm.term) === String(filterTerm)
      && String(paymentForm.year) === String(filterYear)
    const row = matchesWorkspacePeriod
      ? overview.find((item) => String(item.student?.id) === String(studentId))
      : null
    const balance = row ? Number(row.balance ?? 0) : 0
    setPaymentForm((prev) => ({ ...prev, amount: balance > 0 ? String(balance) : '' }))
  }

  const handleClearPaymentStudent = () => {
    setSelectedStudentId('')
    setStudentSearch('')
    setPaymentForm((prev) => ({ ...prev, amount: '' }))
  }

  const handleRecordPayment = async (e) => {
    e.preventDefault()
    setModalError('')
    if (!selectedStudentId) {
      setModalError('Select a learner to record a payment for.')
      return
    }
    setSaving(true)
    try {
      const savedTerm = String(paymentForm.term)
      const savedYear = String(paymentForm.year)
      const paidAmount = Number(paymentForm.amount)
      await feeAPI.recordPayment({
        ...paymentForm,
        amount: paidAmount,
        studentId: Number(selectedStudentId),
        year: Number(savedYear),
      })
      setShowPaymentModal(false)
      setSelectedStudentId('')
      setStudentSearch('')
      setPaymentForm({ studentId: '', amount: '', method: 'CASH', mpesaRef: '', notes: '', term: filterTerm, year: filterYear })

      const filterChanged = savedTerm !== filterTerm || savedYear !== filterYear
      if (filterChanged) {
        setFilterGrade('')
        setFilterTerm(savedTerm)
        setFilterYear(savedYear)
        await loadStaticData()
        setDefaultersTick(tick => tick + 1)
      } else {
        await refreshAll()
      }
      notifySuccess(`Payment of ${fmt(paidAmount)} recorded for ${termLabel(savedTerm)} ${savedYear}.`)
    } catch (err) { setModalError(apiErrorMessage(err, 'Failed to record payment.')) }
    finally { setSaving(false) }
  }

  const openSetupWizard = () => {
    setSetupTerm(filterTerm)
    setSetupYear(filterYear)
    setSetupStep(1)
    setSetupError('')
    setShowSetupWizard(true)
  }

  const closeSetupWizard = () => {
    if (savingSetup) return
    setShowSetupWizard(false)
    setSetupStep(1)
    setSetupError('')
  }

  const updateSetupRow = (grade, field, value) => {
    setSetupRows(rows => rows.map(row => (row.grade === grade ? { ...row, [field]: value } : row)))
  }

  const handleSetupContinue = () => {
    if (!setupTerm || !setupYear) {
      setSetupError('Select a term and year to continue.')
      return
    }
    setSetupError('')
    setSetupStep(2)
  }

  const handleSetupSubmit = async () => {
    setSetupError('')
    const invalidRows = setupRows.filter((row) => {
      const raw = String(row.amount ?? '').trim()
      if (raw === '') return Boolean(row.existing)
      const amount = Number(raw)
      return !Number.isFinite(amount) || amount <= 0
    })
    if (invalidRows.length > 0) {
      setSetupError(`Enter a positive amount for ${invalidRows.map(row => row.label).join(', ')}. Blank grades without an existing fee are skipped.`)
      return
    }

    const payload = setupConfiguredRows.map((row) => ({
      grade: row.grade,
      amount: Number(row.amount),
      description: String(row.description ?? '').trim(),
    }))
    if (payload.length === 0) {
      setSetupError('Enter an amount for at least one grade, or leave grades blank to skip them.')
      return
    }

    setSavingSetup(true)
    try {
      const savedTerm = String(setupTerm)
      const savedYear = String(setupYear)
      const res = await feeAPI.setupTerm({
        term: savedTerm,
        year: Number(savedYear),
        structures: payload,
      })
      const applied = res.data?.data?.appliedStudents ?? 0
      const grades = res.data?.data?.gradesConfigured ?? payload.length
      setShowSetupWizard(false)
      setSetupStep(1)

      const filterChanged = savedTerm !== filterTerm || savedYear !== filterYear || filterGrade !== ''
      if (filterChanged) {
        setFilterGrade('')
        setFilterTerm(savedTerm)
        setFilterYear(savedYear)
      }
      await loadStaticData()
      if (!filterChanged) await loadOverview({ term: savedTerm, year: savedYear, grade: filterGrade })
      setDefaultersTick(tick => tick + 1)

      notifySuccess(applied > 0
        ? `${termLabel(savedTerm)} ${savedYear} set up for ${grades} grade${grades === 1 ? '' : 's'}. Invoices synced for ${applied} learner${applied === 1 ? '' : 's'}.`
        : `${termLabel(savedTerm)} ${savedYear} set up for ${grades} grade${grades === 1 ? '' : 's'}. No learners are in those grades yet; new learners will be billed automatically.`)
    } catch (err) {
      setSetupError(apiErrorMessage(err, 'Failed to save term fee setup.'))
    } finally {
      setSavingSetup(false)
    }
  }

  // Summary stats — coerce to Number() because MySQL Decimal fields come back as strings
  const totalExpected  = overview.reduce((s, r) => s + Number(r.totalFees), 0)
  const totalCollected = overview.reduce((s, r) => s + Number(r.totalPaid),  0)
  const totalBalance   = overview.reduce((s, r) => s + Number(r.balance),    0)
  const unpaidCount    = overview.filter(r => Number(r.balance) > 0).length
  const displayError   = Object.values(loadErrors).filter(Boolean).join(' ')

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader title="Fees Management" subtitle="Set term fees once, then track the invoice ledger and payments"
          actions={
            <div className="flex gap-2 flex-wrap">
              <Button variant="secondary" onClick={openSetupWizard}>
                <Settings className="w-4 h-4" />Set Up Multiple Grades
              </Button>
              <Button onClick={openPaymentModal}>
                <CreditCard className="w-4 h-4" />Record Payment
              </Button>
            </div>
          }
        />

        {displayError && (
          <Alert type="error" onClose={() => setLoadErrors({ overview: '', structures: '', students: '' })}>
            {displayError}
          </Alert>
        )}

        <Card>
          <div className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-semibold text-slate-800">
                    {termLabel(filterTerm)} {filterYear}
                  </h2>
                  <Badge variant={termIsSetUp ? 'success' : 'warning'}>
                    {termIsSetUp
                      ? `Set up · ${selectedGradesCount} grade${selectedGradesCount === 1 ? '' : 's'}`
                      : hasLedgerOnly
                        ? `No fee setup · ${overview.length} invoice${overview.length === 1 ? '' : 's'}`
                        : 'Not set up yet'}
                  </Badge>
                  {filterGrade && <Badge variant="brand">{formatGrade(filterGrade)} only</Badge>}
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  {termIsSetUp
                    ? `${overview.length} billed learner${overview.length === 1 ? '' : 's'} in this selection${!loading && !loadErrors.overview && unbilledCount > 0 ? ` · ${unbilledCount} not billed yet` : ''}.`
                    : hasLedgerOnly
                      ? `Invoices exist in the ledger, but no fee structure is set up for ${termLabel(filterTerm)} ${filterYear}. Set up term fees so new billing stays consistent.`
                      : `Choose Set Up Multiple Grades to set amounts for several grades at once and bill learners for ${termLabel(filterTerm)} ${filterYear}.`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant={termIsSetUp ? 'secondary' : 'primary'} onClick={openSetupWizard}>
                  <Settings className="w-4 h-4" />{termIsSetUp ? 'Edit Term Grades' : 'Set Up Multiple Grades'}
                </Button>
                <Button variant="secondary" onClick={handleRefresh}>
                  <RefreshCw className="w-4 h-4" />Refresh
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <Select label="Term" value={filterTerm} onChange={e => { initialPeriodApplied.current = true; setFilterTerm(e.target.value) }} options={TERMS} />
              <Select label="Year" value={filterYear} onChange={e => { initialPeriodApplied.current = true; setFilterYear(e.target.value) }} options={allYearOptions} />
              <Select label="Grade (optional)" value={filterGrade} onChange={e => setFilterGrade(e.target.value)} options={gradeOptions} placeholder="All grades" />
              <Button variant="secondary" disabled={generatingInvoices} onClick={handleSyncInvoices}>
                <RefreshCw className={`w-4 h-4 ${generatingInvoices ? 'animate-spin' : ''}`} />
                {generatingInvoices ? 'Syncing…' : 'Sync Invoices'}
              </Button>
            </div>

            {!loading && !loadErrors.overview && termIsSetUp && unbilledCount > 0 && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-800">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  {filterGrade && !selectedGradeHasStructure
                    ? `${formatGrade(filterGrade)} has no fee setup for ${termLabel(filterTerm)} ${filterYear}. Use Edit Term Grades to add it.`
                    : `${unbilledCount} learner${unbilledCount === 1 ? '' : 's'} in this selection ${unbilledCount === 1 ? 'is' : 'are'} not billed yet. Use Sync Invoices to reconcile the invoice ledger with current fee structures.`}
                </span>
              </div>
            )}
          </div>
        </Card>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard title="Expected"   value={fmt(totalExpected)}  icon={DollarSign}  color="brand" />
          <StatCard title="Collected"  value={fmt(totalCollected)} icon={TrendingUp}  color="emerald" />
          <StatCard title="Balance"    value={fmt(totalBalance)}   icon={AlertCircle} color="rose" />
          <StatCard title="In Arrears" value={`${unpaidCount} students`}             icon={Users}       color="amber" />
        </div>

        <div className="flex gap-1 bg-surface-100 p-1 rounded-xl w-fit max-w-full overflow-x-auto">
          {[['overview','Student Balances'],['defaulters','Defaulters'],['structures','Fee Structures']].map(([k,l]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap
                ${tab === k ? 'bg-white text-slate-800 shadow-soft' : 'text-slate-500 hover:text-slate-700'}`}>
              {l}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <Card>
            {loading ? <SkeletonTable rows={6} cols={6} /> : overview.length === 0 ? (
              selectedStructures.length === 0 ? (
                <EmptyState icon={DollarSign}
                  title={`${termLabel(filterTerm)} ${filterYear} is not set up yet`}
                  description="Set grade amounts for this term to automatically bill matching learners and start tracking payments."
                  action={<Button onClick={openSetupWizard}><Settings className="w-4 h-4" />Set Up Multiple Grades</Button>} />
              ) : (
                <EmptyState icon={Users}
                  title="No learners billed for this selection"
                  description={filterGrade
                    ? `No invoices match ${formatGrade(filterGrade)} in ${termLabel(filterTerm)} ${filterYear}.`
                    : `No invoices exist yet for ${termLabel(filterTerm)} ${filterYear}. Sync invoices to bill learners matching the fee setup.`}
                  action={
                    <Button variant="secondary" disabled={generatingInvoices} onClick={handleSyncInvoices}>
                      <RefreshCw className={`w-4 h-4 ${generatingInvoices ? 'animate-spin' : ''}`} />
                      {generatingInvoices ? 'Syncing…' : 'Sync Invoices'}
                    </Button>
                  } />
              )
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead><tr><th>Student</th><th>Admission No.</th><th>Grade</th><th>Expected</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
                  <tbody>
                    {overview.map((r) => (
                      <tr key={r.invoiceId ?? r.student.id}>
                        <td className="font-medium text-slate-800">{r.student.fullName}</td>
                        <td><span className="font-mono text-xs bg-surface-100 px-2 py-0.5 rounded">{r.student.admissionNo}</span></td>
                        <td className="text-slate-500">{formatGrade(r.student.class?.grade)}</td>
                        <td className="text-slate-600">{fmt(r.totalFees)}</td>
                        <td className="text-emerald-600 font-medium">{fmt(r.totalPaid)}</td>
                        <td className={`font-semibold ${Number(r.balance) > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                          {fmt(r.balance)}
                        </td>
                        <td><Badge variant={STATUS_BADGE[r.status] ?? 'gray'}>{r.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {tab === 'defaulters' && (
          <Card>
            {defaultersError ? (
              <Alert type="error">{defaultersError}</Alert>
            ) : defaulters.length === 0 ? (
              <EmptyState icon={Users} title="No defaulters" description="No unpaid or partial invoices for the selected term, year, and grade." />
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead><tr><th>Student</th><th>Class</th><th>Due</th><th>Paid</th><th>Parent phone</th></tr></thead>
                  <tbody>
                    {defaulters.map(inv => (
                      <tr key={inv.id}>
                        <td>{inv.student?.fullName}</td>
                        <td>{inv.student?.class?.name}</td>
                        <td>{fmt(Number(inv.amountDue) - Number(inv.amountPaid))}</td>
                        <td>{fmt(inv.amountPaid)}</td>
                        <td>{inv.student?.parent?.phone ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {tab === 'structures' && (
          <Card>
            {structures.length === 0 ? (
              <EmptyState icon={DollarSign} title="No fee structures"
                description="Set up a whole term at once, or add a fee for a single grade."
                action={
                  <div className="flex gap-2 flex-wrap justify-center">
                    <Button onClick={openSetupWizard}><Settings className="w-4 h-4" />Set Up Multiple Grades</Button>
                    <Button variant="secondary" onClick={() => openStructureModal()}><Plus className="w-4 h-4" />Add Single Grade</Button>
                  </div>
                } />
            ) : (
              <div className="space-y-3">
                <div className="flex justify-end gap-2 flex-wrap">
                  <Button size="sm" onClick={openSetupWizard}>
                    <Settings className="w-4 h-4" />Set Up Multiple Grades
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => openStructureModal()}>
                    <Plus className="w-4 h-4" />Add Single Grade
                  </Button>
                </div>
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead><tr><th>Grade</th><th>Term</th><th>Year</th><th>Amount (KES)</th><th>Description</th><th>Actions</th></tr></thead>
                    <tbody>
                      {structures.map(s => (
                        <tr key={s.id}>
                          <td><Badge variant="brand">{formatGrade(s.grade)}</Badge></td>
                          <td><Badge variant="info">{termLabel(s.term)}</Badge></td>
                          <td className="text-slate-500">{s.year}</td>
                          <td className="font-semibold text-slate-800">{fmt(s.amount)}</td>
                          <td className="text-slate-400 text-xs">{s.description || '—'}</td>
                          <td>
                            <div className="flex items-center gap-1">
                              <button onClick={() => openStructureModal(s)}
                                aria-label={`Edit ${formatGrade(s.grade)} ${termLabel(s.term)} ${s.year}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50 transition-colors">
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button onClick={() => setDeleteStructureId(s.id)}
                                aria-label={`Delete ${formatGrade(s.grade)} ${termLabel(s.term)} ${s.year}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Term setup wizard */}
      <Modal isOpen={showSetupWizard} onClose={closeSetupWizard} title="Set Up Multiple Grades" size="xl"
        actions={setupStep === 1 ? [
          <Button key="c" variant="secondary" onClick={closeSetupWizard}>Cancel</Button>,
          <Button key="n" onClick={handleSetupContinue}>Continue</Button>,
        ] : [
          <Button key="b" variant="secondary" disabled={savingSetup} onClick={() => { setSetupError(''); setSetupStep(1) }}>Back</Button>,
          <Button key="s" disabled={savingSetup} onClick={handleSetupSubmit}>
            {savingSetup ? 'Saving & billing…' : 'Save & Bill Learners'}
          </Button>,
        ]}>
        {setupStep === 1 ? (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400 uppercase tracking-wide">
              <span className="w-6 h-6 rounded-full bg-brand-600 text-white flex items-center justify-center normal-case text-sm">1</span>
              <span className="text-slate-700">Choose term and year</span>
              <span className="text-slate-300">/</span>
              <span>2 Enter grade amounts</span>
            </div>
            <div className="bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 text-sm text-brand-700">
              Add fee structures for as many grades as you need in one save. On the next step, amounts already set for this term or the previous term are prefilled so you only adjust what changed.
            </div>
            {setupError && <div className={inlineErrorClass}>{setupError}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select label="Term" required value={setupTerm} onChange={e => { setSetupError(''); setSetupTerm(e.target.value) }} options={TERMS} />
              <Select label="Year" required value={setupYear} onChange={e => { setSetupError(''); setSetupYear(e.target.value) }} options={allYearOptions} />
            </div>
            <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 text-sm text-slate-600 space-y-1">
              <p className="font-medium text-slate-800">{termLabel(setupTerm)} {setupYear}</p>
              {setupExistingGradeCount > 0 ? (
                <p>{setupExistingGradeCount} grade fee{setupExistingGradeCount === 1 ? '' : 's'} already exist{setupExistingGradeCount === 1 ? 's' : ''} for this term. Continue to review or update them.</p>
              ) : (
                <p>No fee setup exists for this term yet.</p>
              )}
              <p className="text-xs text-slate-400">
                {studentsWithGradeCount} learner{studentsWithGradeCount === 1 ? '' : 's'} with a class and grade can be billed automatically.
                {unassignedCount > 0 ? ` ${unassignedCount} learner${unassignedCount === 1 ? '' : 's'} without a class will be skipped until assigned.` : ''}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-400 uppercase tracking-wide">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span>Step 1 done</span>
                  <span className="text-slate-300">/</span>
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center normal-case text-xs">2</span>
                  <span className="text-slate-700">Enter grade amounts</span>
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  {termLabel(setupTerm)} {setupYear} · leave a grade blank to skip it. Existing amounts are prefilled.
                </p>
              </div>
              <Badge variant="brand">{setupConfiguredRows.length} grade{setupConfiguredRows.length === 1 ? '' : 's'} ready</Badge>
            </div>

            {setupError && <div className={inlineErrorClass}>{setupError}</div>}
            {loadErrors.students && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-800">
                Learner counts could not be loaded, so the counts below may be incomplete.
              </div>
            )}

            <div className="table-wrapper border border-surface-200 rounded-xl">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Grade</th>
                    <th>Learners</th>
                    <th>Term fee (KES)</th>
                    <th>Description (optional)</th>
                    <th>Expected</th>
                  </tr>
                </thead>
                <tbody>
                  {setupRows.map((row) => {
                    const amount = Number(String(row.amount ?? '').trim())
                    const hasAmount = String(row.amount ?? '').trim() !== '' && Number.isFinite(amount) && amount > 0
                    return (
                      <tr key={row.grade}>
                        <td>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-slate-800">{row.label}</span>
                            {row.existing && <Badge variant="success">Existing</Badge>}
                            {row.prefilled && <Badge variant="gray">From previous term</Badge>}
                          </div>
                        </td>
                        <td className="text-slate-600">{row.learnerCount}</td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={row.amount}
                            onChange={e => updateSetupRow(row.grade, 'amount', e.target.value)}
                            placeholder="Skip"
                            aria-label={`${row.label} term fee`}
                            className="input-field text-sm w-32"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={row.description}
                            onChange={e => updateSetupRow(row.grade, 'description', e.target.value)}
                            placeholder="e.g. Tuition + lunch"
                            aria-label={`${row.label} description`}
                            maxLength={500}
                            className="input-field text-sm w-full min-w-[9rem]"
                          />
                        </td>
                        <td className="text-slate-600 whitespace-nowrap">
                          {hasAmount ? fmt(amount * row.learnerCount) : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-sm text-slate-600">
                {setupConfiguredRows.length} grade{setupConfiguredRows.length === 1 ? '' : 's'} · {setupLearnerCount} learner{setupLearnerCount === 1 ? '' : 's'} will be billed
              </span>
              <span className="text-sm sm:text-base font-semibold text-slate-800">Expected total: {fmt(setupExpected)}</span>
            </div>

            <div className="bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 text-sm text-brand-700">
              Saving updates invoices for learners in these grades. Recorded payments are preserved and balances recalculate automatically.
            </div>
          </div>
        )}
      </Modal>

      {/* Single grade fee modal */}
      <Modal isOpen={showStructureModal} onClose={closeStructureModal}
        title={editingStructure ? 'Edit Fee Structure' : 'Add Single Grade Fee'}
        actions={[
          <Button key="c" variant="secondary" onClick={closeStructureModal}>Cancel</Button>,
          <Button key="s" onClick={handleSaveStructure} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>,
        ]}>
        {modalError && <div className={`${inlineErrorClass} mb-4`}>{modalError}</div>}
        <form onSubmit={handleSaveStructure} className="space-y-4">
          <div className="bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 text-sm text-brand-700">
            {editingStructure
              ? 'Update the amount or description. Saved changes are applied to matching invoices and recorded payments are preserved.'
              : 'Set the term fee for one grade. Saving applies it to matching learners and to new learners added later.'}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select label="Grade" required disabled={Boolean(editingStructure)} value={structureForm.grade}
              onChange={e => setStructureForm({ ...structureForm, grade: e.target.value })} options={gradeOptions} />
            <Select label="Term" required disabled={Boolean(editingStructure)} value={structureForm.term}
              onChange={e => setStructureForm({ ...structureForm, term: e.target.value })} options={TERMS} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select label="Year" required disabled={Boolean(editingStructure)} value={structureForm.year}
              onChange={e => setStructureForm({ ...structureForm, year: e.target.value })} options={allYearOptions} />
            <Input label="Amount (KES)" type="number" required min="1" value={structureForm.amount}
              onChange={e => setStructureForm({ ...structureForm, amount: e.target.value })} placeholder="e.g. 15000" />
          </div>
          <Input label="Description (optional)" value={structureForm.description}
            onChange={e => setStructureForm({ ...structureForm, description: e.target.value })} placeholder="e.g. Tuition + lunch" />
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal isOpen={showPaymentModal} onClose={closePaymentModal} title="Record Payment"
        actions={[
          <Button key="c" variant="secondary" onClick={closePaymentModal}>Cancel</Button>,
          <Button key="s" onClick={handleRecordPayment} disabled={saving}>{saving ? 'Saving…' : 'Record'}</Button>,
        ]}>
        {modalError && <div className={`${inlineErrorClass} mb-4`}>{modalError}</div>}
        <p className="text-sm text-slate-500 mb-4">
          Search for a learner by name, admission number or class. Term and year default to the workspace you are viewing.
        </p>
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {students.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-4">No students found. Add students first.</p>
          ) : (
            <>
              {!selectedPaymentStudent && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="payment-student-search" className="text-sm font-medium text-slate-700">Learner</label>
                    <span className="text-xs text-slate-400">
                      {paymentStudentMatches.length} of {students.length}
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="payment-student-search"
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
                      placeholder="Search by name, admission no or class…"
                      className="w-full rounded-xl border border-surface-200 bg-white pl-9 pr-9 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400"
                    />
                    {studentSearch && (
                      <button
                        type="button"
                        onClick={() => setStudentSearch('')}
                        aria-label="Clear learner search"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {selectedPaymentStudent && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">{selectedPaymentStudent.fullName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {selectedPaymentStudent.admissionNo} · {selectedPaymentStudent.class?.name ?? 'No class'}
                    </p>
                    {selectedPaymentBalance != null && (
                      <p className={`text-xs mt-0.5 ${selectedPaymentBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {selectedPaymentBalance > 0
                          ? `Outstanding for ${termLabel(filterTerm)} ${filterYear}: ${fmt(selectedPaymentBalance)}`
                          : `No outstanding balance for ${termLabel(filterTerm)} ${filterYear}`}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearPaymentStudent}
                    className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    Change
                  </button>
                </div>
              )}

              {!selectedPaymentStudent && (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {paymentStudentMatches.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-4">
                      No learner matches “{studentSearch.trim()}”.
                    </p>
                  ) : paymentStudentMatches.map(s => {
                    const checked = String(selectedStudentId) === String(s.id)
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectPaymentStudent(s.id)}
                        className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all
                          ${checked ? 'bg-brand-50 border-brand-300' : 'bg-white border-surface-200 hover:border-brand-200'}`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${checked ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                          {checked
                            ? <CheckCircle2 className="w-4 h-4" />
                            : <span className="text-xs font-semibold">{(s.fullName ?? '?')[0]}</span>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">{s.fullName}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {s.admissionNo} · {s.class?.name ?? 'No class'}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Input label="Amount (KES)" type="number" required min="1" value={paymentForm.amount} onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })} placeholder="e.g. 5000" />
            <Select label="Method" required value={paymentForm.method} onChange={e => setPaymentForm({ ...paymentForm, method: e.target.value })} options={METHODS} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select label="Term" required value={paymentForm.term} onChange={e => setPaymentForm({ ...paymentForm, term: e.target.value })} options={TERMS} />
            <Select label="Year" required value={paymentForm.year} onChange={e => setPaymentForm({ ...paymentForm, year: e.target.value })} options={allYearOptions} />
          </div>
          {paymentForm.method === 'MPESA' && (
            <Input label="M-Pesa Reference" value={paymentForm.mpesaRef} onChange={e => setPaymentForm({ ...paymentForm, mpesaRef: e.target.value })} placeholder="e.g. QHX7Y8Z9A0" />
          )}
          <Input label="Notes (optional)" value={paymentForm.notes} onChange={e => setPaymentForm({ ...paymentForm, notes: e.target.value })} />
        </form>
      </Modal>

      <ConfirmModal
        isOpen={!!deleteStructureId}
        onClose={() => setDeleteStructureId(null)}
        onConfirm={handleDeleteStructure}
        loading={deletingStructure}
        title="Delete Fee Structure"
        message="This removes the grade fee structure. If invoices have already been issued, deletion is blocked — update the amount instead."
      />
    </Layout>
  )
}
