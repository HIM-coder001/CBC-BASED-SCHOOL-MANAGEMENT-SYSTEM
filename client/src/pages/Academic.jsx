import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  Card, Button, Input, Select, Modal, PageHeader, Badge, StatCard, Skeleton, EmptyState, ConfirmModal,
} from '../components/ui'
import Pagination from '../components/Pagination'
import { ActiveFilters, DirectorySearch, ErrorBanner } from '../components/directory'
import { academicAPI, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { formatDateOnly, todayLocalISO } from '../utils/dateOnly'
import { notifySuccess } from '../utils/toast'
import {
  CalendarDays, Calendar, Clock, Lock, Plus, RefreshCw, BookOpen, Trash2,
} from 'lucide-react'

const PAGE_SIZE = 4
const YEAR_MIN = 2000
const YEAR_MAX = 2100
const MS_PER_DAY = 86400000
const TERM_PRESETS = ['Term 1', 'Term 2', 'Term 3']

const sortTerms = (terms = []) => [...terms].sort((a, b) => (
  String(a.startDate ?? '').localeCompare(String(b.startDate ?? ''))
))

const termSchedule = (term) => {
  const start = String(term.startDate ?? '').slice(0, 10)
  const end = String(term.endDate ?? '').slice(0, 10)
  const startMs = Date.parse(`${start}T00:00:00Z`)
  const endMs = Date.parse(`${end}T00:00:00Z`)
  const todayMs = Date.parse(`${todayLocalISO()}T00:00:00Z`)

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { status: 'upcoming', label: 'Not dated', badge: 'gray', detail: 'Dates not set' }
  }

  const totalDays = Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY) + 1)
  const weeks = Math.max(1, Math.round(totalDays / 7))

  if (todayMs < startMs) {
    const daysUntilStart = Math.max(1, Math.round((startMs - todayMs) / MS_PER_DAY))
    return {
      status: 'upcoming',
      label: 'Upcoming',
      badge: 'info',
      detail: `Starts in ${daysUntilStart} day${daysUntilStart === 1 ? '' : 's'} · ${weeks} week${weeks === 1 ? '' : 's'}`,
    }
  }
  if (todayMs > endMs) {
    return {
      status: 'completed',
      label: 'Completed',
      badge: 'gray',
      detail: `Completed · ${weeks} week${weeks === 1 ? '' : 's'}`,
    }
  }

  const elapsedDays = Math.floor((todayMs - startMs) / MS_PER_DAY)
  const currentWeek = Math.min(weeks, Math.floor(elapsedDays / 7) + 1)
  const daysLeft = Math.max(0, Math.round((endMs - todayMs) / MS_PER_DAY))
  return {
    status: 'ongoing',
    label: 'Ongoing',
    badge: 'success',
    detail: `Week ${currentWeek} of ${weeks} · ${daysLeft === 0 ? 'ends today' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}`,
  }
}

const emptyTermForm = (academicYearId = '') => ({
  name: 'Term 1',
  startDate: '',
  endDate: '',
  academicYearId: academicYearId ? String(academicYearId) : '',
})

export default function Academic() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'

  const [years, setYears] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [pageError, setPageError] = useState('')

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)

  const [showYearModal, setShowYearModal] = useState(false)
  const [yearForm, setYearForm] = useState({ year: '', isCurrent: false })
  const [yearError, setYearError] = useState('')
  const [savingYear, setSavingYear] = useState(false)

  const [showTermModal, setShowTermModal] = useState(false)
  const [termForm, setTermForm] = useState(() => emptyTermForm())
  const [termError, setTermError] = useState('')
  const [savingTerm, setSavingTerm] = useState(false)

  const [termToLock, setTermToLock] = useState(null)
  const [lockingId, setLockingId] = useState(null)
  const [yearToDelete, setYearToDelete] = useState(null)
  const [deletingYear, setDeletingYear] = useState(false)

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    setPageError('')
    try {
      const { data } = await academicAPI.getYears()
      setYears(Array.isArray(data?.data) ? data.data : [])
    } catch (err) {
      setPageError(apiErrorMessage(err, 'Failed to load academic calendar.'))
    } finally {
      if (silent) setRefreshing(false)
      else setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => { setPage(1) }, [search, filter])

  const sortedYears = useMemo(() => (
    years.map(year => ({
      ...year,
      terms: sortTerms(year.terms),
    }))
  ), [years])

  const stats = useMemo(() => {
    const currentYear = sortedYears.find(year => year.isCurrent) ?? null
    const allTerms = sortedYears.flatMap(year => year.terms.map(term => ({ ...term, year: year.year })))
    const lockedCount = allTerms.filter(term => term.isLocked).length
    const currentYearTerms = currentYear
      ? currentYear.terms.map(term => ({ ...term, year: currentYear.year }))
      : []
    const remainingTerms = allTerms.filter(term => !currentYear || term.year !== currentYear.year)
    const activeTerm = [...currentYearTerms, ...remainingTerms].find(
      term => termSchedule(term).status === 'ongoing',
    ) ?? null
    return { currentYear, allTerms, lockedCount, activeTerm }
  }, [sortedYears])

  const filterPills = useMemo(() => [
    { key: 'all', label: 'All years', count: sortedYears.length },
    { key: 'current', label: 'Current year', count: sortedYears.filter(year => year.isCurrent).length },
    {
      key: 'locked',
      label: 'With locked terms',
      count: sortedYears.filter(year => year.terms.some(term => term.isLocked)).length,
    },
  ], [sortedYears])

  const filteredYears = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sortedYears
      .filter(year => {
        if (filter === 'current') return year.isCurrent
        if (filter === 'locked') return year.terms.some(term => term.isLocked)
        return true
      })
      .map(year => {
        if (!q) return { ...year, visibleTerms: year.terms }
        const yearText = `${year.year} ${year.isCurrent ? 'current' : ''}`.toLowerCase()
        if (yearText.includes(q)) return { ...year, visibleTerms: year.terms }
        const visibleTerms = year.terms.filter(term => {
          const schedule = termSchedule(term)
          const haystack = [
            term.name,
            formatDateOnly(term.startDate),
            formatDateOnly(term.endDate),
            schedule.label,
            term.isLocked ? 'locked' : '',
          ].join(' ').toLowerCase()
          return haystack.includes(q)
        })
        return { ...year, visibleTerms, yearText }
      })
      .filter(year => {
        if (!q) return true
        if (year.visibleTerms.length > 0) return true
        return `${year.year} ${year.isCurrent ? 'current' : ''}`.toLowerCase().includes(q)
      })
  }, [sortedYears, search, filter])

  const totalPages = Math.max(1, Math.ceil(filteredYears.length / PAGE_SIZE))
  const activePage = Math.min(page, totalPages)
  const pagedYears = filteredYears.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE)
  const visibleTermCount = filteredYears.reduce((sum, year) => sum + year.visibleTerms.length, 0)

  const activeFilters = []
  if (search.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: “${search.trim()}”`,
      onRemove: () => setSearch(''),
    })
  }
  if (filter !== 'all') {
    const pill = filterPills.find(item => item.key === filter)
    if (pill) {
      activeFilters.push({
        key: 'filter',
        label: pill.label,
        onRemove: () => setFilter('all'),
      })
    }
  }

  const clearFilters = () => {
    setSearch('')
    setFilter('all')
  }

  const openYearModal = () => {
    const maxYear = years.reduce((max, year) => Math.max(max, Number(year.year) || 0), 0)
    const suggested = maxYear ? Math.min(YEAR_MAX, maxYear + 1) : new Date().getFullYear()
    setYearForm({ year: String(suggested), isCurrent: false })
    setYearError('')
    setShowYearModal(true)
  }

  const closeYearModal = () => {
    if (savingYear) return
    setShowYearModal(false)
    setYearError('')
  }

  const openTermModal = (yearId = '') => {
    if (years.length === 0) return
    const preferred = years.find(year => String(year.id) === String(yearId))
      ?? years.find(year => year.isCurrent)
      ?? years[0]
    setTermForm(emptyTermForm(preferred?.id))
    setTermError('')
    setShowTermModal(true)
  }

  const closeTermModal = () => {
    if (savingTerm) return
    setShowTermModal(false)
    setTermError('')
  }

  const handleYearSubmit = async (event) => {
    event.preventDefault()
    const yearNum = Number(yearForm.year)
    if (!Number.isInteger(yearNum) || yearNum < YEAR_MIN || yearNum > YEAR_MAX) {
      setYearError(`Enter a valid academic year between ${YEAR_MIN} and ${YEAR_MAX}.`)
      return
    }
    if (years.some(year => Number(year.year) === yearNum)) {
      setYearError(`Academic year ${yearNum} already exists.`)
      return
    }
    setSavingYear(true)
    setYearError('')
    try {
      await academicAPI.createYear({ year: yearNum, isCurrent: Boolean(yearForm.isCurrent) })
      notifySuccess(`Academic year ${yearNum} added.`)
      setShowYearModal(false)
      setPage(1)
      await load({ silent: true })
    } catch (err) {
      setYearError(apiErrorMessage(err, 'Failed to add academic year.'))
    } finally {
      setSavingYear(false)
    }
  }

  const handleTermSubmit = async (event) => {
    event.preventDefault()
    const name = termForm.name.trim()
    if (!termForm.academicYearId) {
      setTermError('Select an academic year.')
      return
    }
    if (!name) {
      setTermError('Term name is required.')
      return
    }
    if (!termForm.startDate || !termForm.endDate) {
      setTermError('Start date and end date are required.')
      return
    }
    if (termForm.endDate < termForm.startDate) {
      setTermError('End date must be on or after the start date.')
      return
    }
    const selectedYear = years.find(year => String(year.id) === String(termForm.academicYearId))
    if (selectedYear && (selectedYear.terms ?? []).some(
      term => String(term.name).trim().toLowerCase() === name.toLowerCase(),
    )) {
      setTermError(`${name} already exists in ${selectedYear.year}.`)
      return
    }
    setSavingTerm(true)
    setTermError('')
    try {
      await academicAPI.createTerm({
        name,
        startDate: termForm.startDate,
        endDate: termForm.endDate,
        academicYearId: Number(termForm.academicYearId),
      })
      notifySuccess(`${name} added to ${selectedYear?.year ?? 'the academic year'}.`)
      setShowTermModal(false)
      setSearch('')
      setFilter('all')
      setPage(1)
      await load({ silent: true })
    } catch (err) {
      setTermError(apiErrorMessage(err, 'Failed to add term.'))
    } finally {
      setSavingTerm(false)
    }
  }

  const confirmLockTerm = async () => {
    if (!termToLock || lockingId) return
    setLockingId(termToLock.id)
    setPageError('')
    try {
      await academicAPI.lockTerm(termToLock.id)
      notifySuccess(`${termToLock.name} (${termToLock.year}) locked — marks entry is now disabled.`)
      setTermToLock(null)
      await load({ silent: true })
    } catch (err) {
      setTermToLock(null)
      setPageError(apiErrorMessage(err, 'Failed to lock term.'))
    } finally {
      setLockingId(null)
    }
  }

  const confirmDeleteYear = async () => {
    if (!yearToDelete || deletingYear) return
    setDeletingYear(true)
    setPageError('')
    try {
      await academicAPI.deleteYear(yearToDelete.id)
      notifySuccess(`Academic year ${yearToDelete.year} deleted.`)
      setYearToDelete(null)
      await load({ silent: true })
    } catch (err) {
      setYearToDelete(null)
      setPageError(apiErrorMessage(err, 'Failed to delete academic year.'))
    } finally {
      setDeletingYear(false)
    }
  }

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Academic Year"
          subtitle="Manage academic years, terms, and marks-entry lock periods"
          actions={(
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                className="inline-flex items-center gap-2"
                disabled={loading || refreshing}
                onClick={() => load({ silent: true })}
              >
                <RefreshCw className={`h-4 w-4 ${loading || refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              {isAdmin && (
                <>
                  <Button
                    variant="secondary"
                    className="inline-flex items-center gap-2"
                    disabled={loading || years.length === 0}
                    onClick={() => openTermModal()}
                  >
                    <Plus className="h-4 w-4" />
                    Add term
                  </Button>
                  <Button
                    className="inline-flex items-center gap-2"
                    disabled={loading}
                    onClick={openYearModal}
                  >
                    <Plus className="h-4 w-4" />
                    Add year
                  </Button>
                </>
              )}
            </div>
          )}
        />

        <ErrorBanner onClose={() => setPageError('')}>{pageError}</ErrorBanner>

        {loading ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <Card key={index} className="flex items-center gap-3">
                  <Skeleton className="h-11 w-11 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-6 w-20" />
                  </div>
                </Card>
              ))}
            </div>
            <Card className="p-0">
              <div className="space-y-4 border-b border-surface-200 p-4 sm:p-5">
                <Skeleton className="h-5 w-56" />
                <Skeleton className="h-10 w-full sm:max-w-xs" />
                <div className="flex flex-wrap gap-2">
                  <Skeleton className="h-7 w-24 rounded-full" />
                  <Skeleton className="h-7 w-28 rounded-full" />
                  <Skeleton className="h-7 w-36 rounded-full" />
                </div>
              </div>
              <div className="space-y-4 p-4 sm:p-5">
                {Array.from({ length: 2 }).map((_, index) => (
                  <div key={index} className="rounded-xl border border-surface-200 p-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-11 w-11 rounded-xl" />
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-3 w-36" />
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {Array.from({ length: 3 }).map((_, termIndex) => (
                        <Skeleton key={termIndex} className="h-28 w-full rounded-xl" />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Current academic year"
                value={stats.currentYear ? String(stats.currentYear.year) : 'Not set'}
                icon={CalendarDays}
                color="brand"
                trend={stats.currentYear
                  ? `${stats.currentYear.terms.length} term${stats.currentYear.terms.length === 1 ? '' : 's'} configured`
                  : 'Mark one year as current'}
              />
              <StatCard
                title="Active term"
                value={stats.activeTerm ? stats.activeTerm.name : 'Between terms'}
                icon={Clock}
                color={stats.activeTerm ? 'emerald' : 'amber'}
                trend={stats.activeTerm
                  ? `${formatDateOnly(stats.activeTerm.startDate)} – ${formatDateOnly(stats.activeTerm.endDate)}`
                  : 'No term is running today'}
              />
              <StatCard
                title="Terms configured"
                value={stats.allTerms.length}
                icon={BookOpen}
                color="violet"
                trend={`${stats.lockedCount} locked · ${stats.allTerms.length - stats.lockedCount} editable`}
              />
              <StatCard
                title="Academic years"
                value={sortedYears.length}
                icon={Calendar}
                color="emerald"
                trend={sortedYears.length === 0
                  ? 'No years on record'
                  : sortedYears.length === 1
                    ? `${sortedYears[0].year} on record`
                    : `${sortedYears[sortedYears.length - 1].year} – ${sortedYears[0].year} on record`}
              />
            </div>

            <Card className="p-0">
              <div className="space-y-4 border-b border-surface-200 p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <CalendarDays className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-slate-800">Academic years & terms</h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        The calendar used by attendance, assessments, fees, and report cards
                      </p>
                    </div>
                  </div>
                  <Badge variant="brand" className="self-start">
                    {sortedYears.length} year{sortedYears.length === 1 ? '' : 's'}
                  </Badge>
                </div>

                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <DirectorySearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search year, term or status…"
                    className="sm:max-w-xs"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {filterPills.map(item => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setFilter(item.key)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          filter === item.key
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
                </div>

                <ActiveFilters filters={activeFilters} onClearAll={clearFilters} />
              </div>

              {filteredYears.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title={years.length === 0 ? 'No academic years yet' : 'No calendar entries match'}
                  description={years.length === 0
                    ? (isAdmin
                      ? 'Add an academic year, then configure its terms so the school calendar is ready.'
                      : 'An administrator has not set up the academic calendar yet.')
                    : 'Try a different search term or filter.'}
                  action={years.length === 0
                    ? (isAdmin
                      ? (
                        <Button className="inline-flex items-center gap-2" onClick={openYearModal}>
                          <Plus className="h-4 w-4" />
                          Add academic year
                        </Button>
                      )
                      : null)
                    : <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
                />
              ) : (
                <>
                  <div className="divide-y divide-surface-100">
                    {pagedYears.map(year => {
                      const terms = year.visibleTerms
                      const lockedCount = terms.filter(term => term.isLocked).length
                      return (
                        <div key={year.id} className="p-4 sm:p-5">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-start gap-3">
                              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                                <CalendarDays className="h-5 w-5" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-base font-semibold text-slate-900">{year.year}</h3>
                                  {year.isCurrent && <Badge variant="brand">Current year</Badge>}
                                </div>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {terms.length} term{terms.length === 1 ? '' : 's'}
                                  {lockedCount > 0 ? ` · ${lockedCount} locked` : ''}
                                </p>
                              </div>
                            </div>
                            {isAdmin && (
                              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  className="inline-flex items-center gap-1.5"
                                  onClick={() => openTermModal(year.id)}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Add term
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="inline-flex items-center gap-1.5 text-red-600 hover:bg-red-50"
                                  onClick={() => setYearToDelete(year)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete year
                                </Button>
                              </div>
                            )}
                          </div>

                          {terms.length === 0 ? (
                            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-surface-300 bg-surface-50/60 px-4 py-8 text-center">
                              <CalendarDays className="h-6 w-6 text-slate-300" />
                              <p className="mt-2 text-sm font-medium text-slate-600">
                                No terms configured for {year.year}
                              </p>
                              <p className="mt-1 max-w-sm text-xs text-slate-400">
                                Add Term 1, Term 2 and Term 3 with their start and end dates so school operations use the right periods.
                              </p>
                              {isAdmin && (
                                <Button
                                  size="sm"
                                  className="mt-4 inline-flex items-center gap-1.5"
                                  onClick={() => openTermModal(year.id)}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Add first term
                                </Button>
                              )}
                            </div>
                          ) : (
                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                              {terms.map(term => {
                                const schedule = termSchedule(term)
                                const ongoing = schedule.status === 'ongoing'
                                return (
                                  <div
                                    key={term.id}
                                    className={`flex flex-col gap-3 rounded-xl border p-4 transition-colors ${
                                      ongoing
                                        ? 'border-emerald-200 bg-emerald-50/40'
                                        : 'border-surface-200 bg-white'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <h4 className="min-w-0 break-words text-sm font-semibold text-slate-900">
                                        {term.name}
                                      </h4>
                                      <div className="flex flex-wrap gap-1.5">
                                        <Badge variant={schedule.badge}>{schedule.label}</Badge>
                                        {term.isLocked && <Badge variant="warning">Locked</Badge>}
                                      </div>
                                    </div>

                                    <div className="space-y-1.5 text-xs text-slate-500">
                                      <p className="flex items-center gap-1.5">
                                        <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                        <span>
                                          {formatDateOnly(term.startDate)} – {formatDateOnly(term.endDate)}
                                        </span>
                                      </p>
                                      <p className="flex items-center gap-1.5">
                                        <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                        <span>{schedule.detail}</span>
                                      </p>
                                    </div>

                                    {isAdmin && !term.isLocked && (
                                      <div className="mt-auto pt-1">
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          className="inline-flex items-center gap-1.5"
                                          disabled={lockingId === term.id}
                                          onClick={() => setTermToLock({ ...term, year: year.year })}
                                        >
                                          <Lock className="h-3.5 w-3.5" />
                                          {lockingId === term.id ? 'Locking…' : 'Lock term'}
                                        </Button>
                                      </div>
                                    )}
                                    {term.isLocked && (
                                      <p className="mt-auto pt-1 text-[11px] font-medium text-amber-700">
                                        Marks entry is disabled for this term.
                                      </p>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <div className="border-t border-surface-200 px-4 py-3 sm:px-5">
                    <Pagination
                      totalItems={filteredYears.length}
                      currentPage={activePage}
                      pageSize={PAGE_SIZE}
                      onPageChange={setPage}
                      summary={`${visibleTermCount} visible term${visibleTermCount === 1 ? '' : 's'}`}
                    />
                  </div>
                </>
              )}
            </Card>
          </>
        )}

        <Modal
          isOpen={showYearModal}
          onClose={closeYearModal}
          title="Add academic year"
          size="sm"
          actions={[
            <Button key="cancel" type="button" variant="secondary" onClick={closeYearModal} disabled={savingYear}>
              Cancel
            </Button>,
            <Button key="submit" type="submit" form="add-year-form" disabled={savingYear}>
              {savingYear ? 'Adding…' : 'Add year'}
            </Button>,
          ]}
        >
          <form id="add-year-form" onSubmit={handleYearSubmit} noValidate className="space-y-4">
            <ErrorBanner onClose={() => setYearError('')}>{yearError}</ErrorBanner>
            <Input
              label="Academic year"
              type="number"
              min={YEAR_MIN}
              max={YEAR_MAX}
              step="1"
              required
              value={yearForm.year}
              onChange={event => setYearForm(current => ({ ...current, year: event.target.value }))}
              placeholder="e.g. 2027"
              hint={`Enter a four-digit year between ${YEAR_MIN} and ${YEAR_MAX}.`}
            />
            <label className="flex items-start gap-2.5 rounded-xl border border-surface-200 bg-surface-50/60 px-3 py-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-surface-300 accent-brand-600"
                checked={yearForm.isCurrent}
                onChange={event => setYearForm(current => ({ ...current, isCurrent: event.target.checked }))}
              />
              <span>
                <span className="block font-medium text-slate-800">Mark as current academic year</span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Any other year marked as current will be updated to keep only one current year.
                </span>
              </span>
            </label>
          </form>
        </Modal>

        <Modal
          isOpen={showTermModal}
          onClose={closeTermModal}
          title="Add term"
          size="md"
          actions={[
            <Button key="cancel" type="button" variant="secondary" onClick={closeTermModal} disabled={savingTerm}>
              Cancel
            </Button>,
            <Button key="submit" type="submit" form="add-term-form" disabled={savingTerm}>
              {savingTerm ? 'Adding…' : 'Add term'}
            </Button>,
          ]}
        >
          <form id="add-term-form" onSubmit={handleTermSubmit} noValidate className="space-y-4">
            <ErrorBanner onClose={() => setTermError('')}>{termError}</ErrorBanner>
            <Select
              label="Academic year"
              required
              value={termForm.academicYearId}
              placeholder="Select academic year"
              onChange={event => setTermForm(current => ({ ...current, academicYearId: event.target.value }))}
              options={years.map(year => ({
                value: String(year.id),
                label: `${year.year}${year.isCurrent ? ' (Current)' : ''}`,
              }))}
            />
            <div className="space-y-2">
              <Input
                label="Term name"
                required
                value={termForm.name}
                onChange={event => setTermForm(current => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Term 1"
                maxLength={100}
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-400">Quick pick:</span>
                {TERM_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={termForm.name === preset}
                    onClick={() => setTermForm(current => ({ ...current, name: preset }))}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      termForm.name === preset
                        ? 'border-brand-200 bg-brand-50 text-brand-700'
                        : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Start date"
                type="date"
                required
                value={termForm.startDate}
                onChange={event => setTermForm(current => ({ ...current, startDate: event.target.value }))}
              />
              <Input
                label="End date"
                type="date"
                required
                min={termForm.startDate || undefined}
                value={termForm.endDate}
                onChange={event => setTermForm(current => ({ ...current, endDate: event.target.value }))}
              />
            </div>
            <p className="rounded-xl border border-surface-200 bg-surface-50/60 px-3 py-2.5 text-xs text-slate-500">
              Terms are used by attendance, assessments, fees, and report cards. You can lock a term later to prevent further marks entry.
            </p>
          </form>
        </Modal>

        <ConfirmModal
          isOpen={!!yearToDelete}
          onClose={() => {
            if (deletingYear) return
            setYearToDelete(null)
          }}
          onConfirm={confirmDeleteYear}
          loading={deletingYear}
          loadingLabel="Deleting…"
          title="Delete academic year"
          confirmLabel={`Delete ${yearToDelete?.year ?? 'year'}`}
          message={`Delete academic year ${yearToDelete?.year ?? ''}${yearToDelete?.terms?.length ? ` and its ${yearToDelete.terms.length} term${yearToDelete.terms.length === 1 ? '' : 's'}` : ''}? Student and financial records are not affected. Years linked to timetable or billing records cannot be deleted.`}
        />

        <ConfirmModal
          isOpen={!!termToLock}
          onClose={() => {
            if (lockingId) return
            setTermToLock(null)
          }}
          onConfirm={confirmLockTerm}
          loading={!!lockingId}
          loadingLabel="Locking…"
          title="Lock term"
          confirmLabel="Lock term"
          message={`Locking ${termToLock?.name ?? 'this term'} (${termToLock?.year ?? ''}) permanently disables marks entry, assessment edits, and timetable changes for this term. This cannot be undone.`}
        />
      </div>
    </Layout>
  )
}
