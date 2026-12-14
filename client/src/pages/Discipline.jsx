import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  ShieldAlert, CalendarDays, Plus, Trash2, Eye, AlertTriangle, Clock, MapPin,
} from 'lucide-react'
import {
  Card, Button, Input, Select, TextArea, Modal, EmptyState, SkeletonTable, Skeleton,
  PageHeader, Badge, StatCard, ConfirmModal,
} from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters, DetailDrawer, DirectorySearch, ErrorBanner, InfoField, PersonAvatar, StudentPicker,
} from '../components/directory'
import { disciplineAPI, apiErrorMessage } from '../api'
import { formatDateOnly, todayLocalISO } from '../utils/dateOnly'
import { notifyError, notifySuccess } from '../utils/toast'
import { useAuthStore } from '../store'

const PAGE_SIZE = 8
const SEVERITY_OPTIONS = [
  { value: 'MINOR', label: 'Minor' },
  { value: 'MODERATE', label: 'Moderate' },
  { value: 'MAJOR', label: 'Major' },
]
const SEVERITY_BADGE = { MINOR: 'info', MODERATE: 'warning', MAJOR: 'danger' }
const SEVERITY_ACTIVE = {
  MINOR: 'border-sky-200 bg-sky-50 text-sky-700',
  MODERATE: 'border-amber-200 bg-amber-50 text-amber-700',
  MAJOR: 'border-red-200 bg-red-50 text-red-700',
}

const severityOf = (record) => String(record?.severity || 'MINOR').toUpperCase()
const severityLabel = (record) => {
  const value = severityOf(record)
  return value.charAt(0) + value.slice(1).toLowerCase()
}

const eventBounds = (event) => {
  const start = String(event?.startDate || '').slice(0, 10)
  const end = String(event?.endDate || event?.startDate || '').slice(0, 10)
  return { start, end }
}

const eventStatus = (event, today) => {
  const { start, end } = eventBounds(event)
  if (today < start) return 'Upcoming'
  if (today > end) return 'Past'
  return 'Ongoing'
}

const eventDateRange = (event) => {
  const { start, end } = eventBounds(event)
  if (!start) return '—'
  if (event?.endDate && end !== start) return `${formatDateOnly(start)} – ${formatDateOnly(end)}`
  return formatDateOnly(start)
}

export default function Discipline() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const canRecord = ['ADMIN', 'TEACHER'].includes(user?.role)
  const today = todayLocalISO()

  const [records, setRecords] = useState([])
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  const [tab, setTab] = useState('incidents')
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [eventFilter, setEventFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedRecordId, setSelectedRecordId] = useState(null)

  const [recordModal, setRecordModal] = useState(false)
  const [recordForm, setRecordForm] = useState({
    studentId: '',
    date: today,
    severity: 'MINOR',
    incident: '',
    action: '',
  })
  const [recordError, setRecordError] = useState('')
  const [savingRecord, setSavingRecord] = useState(false)

  const [eventModal, setEventModal] = useState(false)
  const [eventForm, setEventForm] = useState({
    title: '',
    location: '',
    description: '',
    startDate: '',
    endDate: '',
  })
  const [eventError, setEventError] = useState('')
  const [savingEvent, setSavingEvent] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setPageError('')
    const results = await Promise.allSettled([
      disciplineAPI.getRecords(),
      disciplineAPI.getEvents(),
    ])
    if (results[0].status === 'fulfilled') {
      setRecords(results[0].value.data?.data ?? [])
    }
    if (results[1].status === 'fulfilled') {
      setEvents(results[1].value.data?.data ?? [])
    }
    const failed = results.find(result => result.status === 'rejected')
    if (failed) setPageError(apiErrorMessage(failed.reason, 'Failed to load discipline data.'))
    if (!silent) setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1) }, [tab, search, severityFilter, eventFilter])

  const selectedRecord = useMemo(
    () => records.find(record => record.id === selectedRecordId) ?? null,
    [records, selectedRecordId],
  )

  const stats = useMemo(() => {
    const major = records.filter(record => severityOf(record) === 'MAJOR').length
    const moderate = records.filter(record => severityOf(record) === 'MODERATE').length
    const thisMonth = records.filter(record => String(record.date || '').slice(0, 7) === today.slice(0, 7)).length
    const upcomingEvents = events.filter(event => eventBounds(event).end >= today).length
    return { major, moderate, thisMonth, upcomingEvents }
  }, [records, events, today])

  const severityCounts = useMemo(() => ({
    all: records.length,
    MINOR: records.filter(record => severityOf(record) === 'MINOR').length,
    MODERATE: records.filter(record => severityOf(record) === 'MODERATE').length,
    MAJOR: records.filter(record => severityOf(record) === 'MAJOR').length,
  }), [records])

  const eventCounts = useMemo(() => {
    const upcoming = events.filter(event => eventBounds(event).end >= today).length
    return { all: events.length, upcoming, past: events.length - upcoming }
  }, [events, today])

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter(record => {
      if (severityFilter !== 'all' && severityOf(record) !== severityFilter) return false
      if (!q) return true
      return [
        record.student?.fullName,
        record.student?.admissionNo,
        record.incident,
        record.action,
      ].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [records, search, severityFilter])

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return events.filter(event => {
      if (eventFilter !== 'all') {
        const upcoming = eventBounds(event).end >= today
        if (eventFilter === 'upcoming' && !upcoming) return false
        if (eventFilter === 'past' && upcoming) return false
      }
      if (!q) return true
      return [event.title, event.location, event.description]
        .filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [events, search, eventFilter, today])

  const pageTotal = tab === 'incidents' ? filteredRecords.length : filteredEvents.length
  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return tab === 'incidents'
      ? filteredRecords.slice(start, start + PAGE_SIZE)
      : filteredEvents.slice(start, start + PAGE_SIZE)
  }, [tab, page, filteredRecords, filteredEvents])

  const openRecordModal = () => {
    setRecordForm({
      studentId: '',
      date: today,
      severity: 'MINOR',
      incident: '',
      action: '',
    })
    setRecordError('')
    setRecordModal(true)
  }

  const openEventModal = () => {
    setEventForm({ title: '', location: '', description: '', startDate: today, endDate: '' })
    setEventError('')
    setEventModal(true)
  }

  const handleCreateRecord = async (event) => {
    event.preventDefault()
    if (!recordForm.studentId) {
      setRecordError('Select a learner.')
      return
    }
    const incident = recordForm.incident.trim()
    if (!incident) {
      setRecordError('Describe what happened.')
      return
    }
    if (recordForm.date && recordForm.date > today) {
      setRecordError('The incident date cannot be in the future.')
      return
    }
    setSavingRecord(true)
    setRecordError('')
    try {
      await disciplineAPI.createRecord({
        studentId: Number(recordForm.studentId),
        incident,
        action: recordForm.action.trim() || undefined,
        severity: recordForm.severity,
        date: recordForm.date || undefined,
      })
      notifySuccess('Incident recorded.')
      setRecordModal(false)
      setTab('incidents')
      await load({ silent: true })
    } catch (err) {
      setRecordError(apiErrorMessage(err, 'Could not record the incident.'))
    } finally {
      setSavingRecord(false)
    }
  }

  const handleCreateEvent = async (event) => {
    event.preventDefault()
    const title = eventForm.title.trim()
    if (!title) {
      setEventError('Event title is required.')
      return
    }
    if (!eventForm.startDate) {
      setEventError('Start date is required.')
      return
    }
    if (eventForm.endDate && eventForm.endDate < eventForm.startDate) {
      setEventError('End date cannot be before the start date.')
      return
    }
    setSavingEvent(true)
    setEventError('')
    try {
      await disciplineAPI.createEvent({
        title,
        location: eventForm.location.trim() || undefined,
        description: eventForm.description.trim() || undefined,
        startDate: eventForm.startDate,
        endDate: eventForm.endDate || undefined,
      })
      notifySuccess('School event added.')
      setEventModal(false)
      setTab('events')
      await load({ silent: true })
    } catch (err) {
      setEventError(apiErrorMessage(err, 'Could not add the school event.'))
    } finally {
      setSavingEvent(false)
    }
  }

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await disciplineAPI.deleteRecord(deleteTarget.id)
      notifySuccess('Incident deleted.')
      if (selectedRecordId === deleteTarget.id) setSelectedRecordId(null)
      setDeleteTarget(null)
      await load({ silent: true })
    } catch (err) {
      notifyError(apiErrorMessage(err, 'Could not delete the incident.'))
    } finally {
      setDeleting(false)
    }
  }

  const incidentFilterChips = []
  if (severityFilter !== 'all') {
    incidentFilterChips.push({
      key: 'severity',
      label: `Severity: ${severityFilter.charAt(0) + severityFilter.slice(1).toLowerCase()}`,
      onRemove: () => setSeverityFilter('all'),
    })
  }
  if (search.trim()) {
    const value = search.trim()
    incidentFilterChips.push({
      key: 'search',
      label: `Search: “${value.length > 22 ? `${value.slice(0, 22)}…` : value}”`,
      onRemove: () => setSearch(''),
    })
  }

  const eventFilterChips = []
  if (eventFilter !== 'all') {
    eventFilterChips.push({
      key: 'eventStatus',
      label: eventFilter === 'upcoming' ? 'Upcoming & ongoing' : 'Past events',
      onRemove: () => setEventFilter('all'),
    })
  }
  if (search.trim()) {
    const value = search.trim()
    eventFilterChips.push({
      key: 'search',
      label: `Search: “${value.length > 22 ? `${value.slice(0, 22)}…` : value}”`,
      onRemove: () => setSearch(''),
    })
  }

  const clearFilters = () => {
    setSearch('')
    if (tab === 'incidents') setSeverityFilter('all')
    else setEventFilter('all')
  }

  return (
    <Layout>
    <div className="space-y-6">
      <PageHeader
        title="Discipline & Events"
        subtitle="Record learner incidents and keep the school calendar in view"
        actions={canRecord && (
          <>
            {isAdmin && (
              <Button variant="secondary" className="inline-flex items-center gap-2" onClick={openEventModal}>
                <CalendarDays className="h-4 w-4" />
                Add Event
              </Button>
            )}
            <Button className="inline-flex items-center gap-2" onClick={openRecordModal}>
              <Plus className="h-4 w-4" />
              Record Incident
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
          <Card>
            <SkeletonTable rows={5} cols={4} />
          </Card>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Incidents Recorded"
              value={records.length}
              icon={ShieldAlert}
              color="brand"
              trend={`${stats.moderate} moderate · ${stats.major} major`}
            />
            <StatCard
              title="Major Incidents"
              value={stats.major}
              icon={AlertTriangle}
              color="rose"
              trend="Marked as major severity"
            />
            <StatCard
              title="This Month"
              value={stats.thisMonth}
              icon={Clock}
              color="amber"
              trend="Incidents recorded this month"
            />
            <StatCard
              title="Upcoming Events"
              value={stats.upcomingEvents}
              icon={CalendarDays}
              color="violet"
              trend={`${events.length} total event${events.length === 1 ? '' : 's'}`}
            />
          </div>

          <Card>
            <div className="flex flex-col gap-4 border-b border-surface-200 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('incidents')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    tab === 'incidents'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-surface-100 text-slate-600 hover:bg-surface-200'
                  }`}
                >
                  Incidents
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === 'incidents' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}>
                    {records.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('events')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    tab === 'events'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-surface-100 text-slate-600 hover:bg-surface-200'
                  }`}
                >
                  School Events
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === 'events' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}>
                    {events.length}
                  </span>
                </button>
              </div>

              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder={tab === 'incidents'
                  ? 'Search learner, incident or action taken…'
                  : 'Search events by title, venue or details…'}
                className="sm:max-w-md"
              />

              {tab === 'incidents' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'MINOR', label: 'Minor' },
                    { key: 'MODERATE', label: 'Moderate' },
                    { key: 'MAJOR', label: 'Major' },
                  ].map(item => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSeverityFilter(item.key)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        severityFilter === item.key
                          ? item.key === 'all'
                            ? 'border-brand-200 bg-brand-50 text-brand-700'
                            : SEVERITY_ACTIVE[item.key]
                          : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                      }`}
                    >
                      {item.label}
                      <span className="rounded-full bg-white/70 px-1.5 text-[11px] font-semibold text-slate-500">
                        {severityCounts[item.key]}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'all', label: 'All events', count: eventCounts.all },
                    { key: 'upcoming', label: 'Upcoming & ongoing', count: eventCounts.upcoming },
                    { key: 'past', label: 'Past', count: eventCounts.past },
                  ].map(item => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setEventFilter(item.key)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        eventFilter === item.key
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
              )}

              <ActiveFilters
                filters={tab === 'incidents' ? incidentFilterChips : eventFilterChips}
                onClearAll={clearFilters}
              />
            </div>

            <div className="pt-4">
              {tab === 'incidents' && (
                pageItems.length === 0 ? (
                  <EmptyState
                    icon={ShieldAlert}
                    title={search.trim() || severityFilter !== 'all'
                      ? 'No incidents match your filters'
                      : 'No incidents recorded'}
                    description={search.trim() || severityFilter !== 'all'
                      ? 'Try adjusting your search or severity filter.'
                      : 'Record incidents as they happen so the school keeps a clear history.'}
                    action={canRecord && !search.trim() && severityFilter === 'all' && (
                      <Button className="inline-flex items-center gap-2" onClick={openRecordModal}>
                        <Plus className="h-4 w-4" />
                        Record Incident
                      </Button>
                    )}
                  />
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-3 pr-4 font-semibold">Learner</th>
                            <th className="pb-3 pr-4 font-semibold">Severity</th>
                            <th className="pb-3 pr-4 font-semibold">Date</th>
                            <th className="pb-3 pr-4 font-semibold">Incident</th>
                            <th className="pb-3 text-right font-semibold">View</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100">
                          {pageItems.map(record => (
                            <tr
                              key={record.id}
                              onClick={() => setSelectedRecordId(record.id)}
                              className="cursor-pointer transition-colors hover:bg-surface-50"
                            >
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-3">
                                  <PersonAvatar name={record.student?.fullName} size="sm" />
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-slate-800">
                                      {record.student?.fullName || `Learner #${record.studentId}`}
                                    </p>
                                    <p className="truncate text-xs text-slate-400">
                                      {record.student?.admissionNo || '—'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 pr-4">
                                <Badge variant={SEVERITY_BADGE[severityOf(record)] ?? 'gray'}>
                                  {severityLabel(record)}
                                </Badge>
                              </td>
                              <td className="whitespace-nowrap py-3.5 pr-4 text-slate-600">
                                {formatDateOnly(record.date)}
                              </td>
                              <td className="py-3.5 pr-4">
                                <p className="max-w-xs truncate text-slate-600">{record.incident}</p>
                              </td>
                              <td className="py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={(event) => { event.stopPropagation(); setSelectedRecordId(record.id) }}
                                  aria-label={`View incident for ${record.student?.fullName || 'learner'}`}
                                  className="inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition-colors hover:bg-surface-100 hover:text-brand-600"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-3 md:hidden">
                      {pageItems.map(record => (
                        <button
                          key={record.id}
                          type="button"
                          onClick={() => setSelectedRecordId(record.id)}
                          className="w-full rounded-xl border border-surface-200 bg-white p-4 text-left transition-colors hover:border-brand-200 hover:bg-surface-50"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <PersonAvatar name={record.student?.fullName} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800">
                                  {record.student?.fullName || `Learner #${record.studentId}`}
                                </p>
                                <p className="text-xs text-slate-400">
                                  {record.student?.admissionNo || '—'} · {formatDateOnly(record.date)}
                                </p>
                              </div>
                            </div>
                            <Badge variant={SEVERITY_BADGE[severityOf(record)] ?? 'gray'}>
                              {severityLabel(record)}
                            </Badge>
                          </div>
                          <p className="mt-3 truncate text-sm text-slate-600">{record.incident}</p>
                          {record.action && (
                            <p className="mt-1 truncate text-xs text-slate-400">Action: {record.action}</p>
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )
              )}

              {tab === 'events' && (
                pageItems.length === 0 ? (
                  <EmptyState
                    icon={CalendarDays}
                    title={search.trim() || eventFilter !== 'all'
                      ? 'No events match your filters'
                      : 'No school events yet'}
                    description={search.trim() || eventFilter !== 'all'
                      ? 'Try a different search or event status.'
                      : 'Add school events so learners and staff can see what is coming up.'}
                    action={isAdmin && !search.trim() && eventFilter === 'all' && (
                      <Button className="inline-flex items-center gap-2" onClick={openEventModal}>
                        <CalendarDays className="h-4 w-4" />
                        Add Event
                      </Button>
                    )}
                  />
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-3 pr-4 font-semibold">Event</th>
                            <th className="pb-3 pr-4 font-semibold">Date</th>
                            <th className="pb-3 pr-4 font-semibold">Venue</th>
                            <th className="pb-3 pr-4 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100">
                          {pageItems.map(event => {
                            const status = eventStatus(event, today)
                            return (
                              <tr key={event.id} className="transition-colors hover:bg-surface-50">
                                <td className="py-3.5 pr-4">
                                  <p className="font-medium text-slate-800">{event.title}</p>
                                  {event.description && (
                                    <p className="mt-0.5 max-w-md truncate text-xs text-slate-400">
                                      {event.description}
                                    </p>
                                  )}
                                </td>
                                <td className="whitespace-nowrap py-3.5 pr-4 text-slate-600">
                                  {eventDateRange(event)}
                                </td>
                                <td className="py-3.5 pr-4 text-slate-600">
                                  {event.location || <span className="text-slate-300">—</span>}
                                </td>
                                <td className="py-3.5 pr-4">
                                  <Badge variant={status === 'Upcoming' ? 'info' : status === 'Ongoing' ? 'brand' : 'gray'}>
                                    {status}
                                  </Badge>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-3 md:hidden">
                      {pageItems.map(event => {
                        const status = eventStatus(event, today)
                        return (
                          <div key={event.id} className="rounded-xl border border-surface-200 p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800">{event.title}</p>
                                {event.location && (
                                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-400">
                                    <MapPin className="h-3 w-3" />
                                    {event.location}
                                  </p>
                                )}
                              </div>
                              <Badge variant={status === 'Upcoming' ? 'info' : status === 'Ongoing' ? 'brand' : 'gray'}>
                                {status}
                              </Badge>
                            </div>
                            <p className="mt-2 text-xs font-medium text-slate-500">{eventDateRange(event)}</p>
                            {event.description && (
                              <p className="mt-2 max-h-16 overflow-hidden whitespace-pre-line text-sm text-slate-600">
                                {event.description}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </>
                )
              )}

              {pageTotal > PAGE_SIZE && (
                <Pagination
                  totalItems={pageTotal}
                  currentPage={page}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              )}
            </div>
          </Card>
        </>
      )}

      <DetailDrawer
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecordId(null)}
        title={selectedRecord?.student?.fullName || 'Incident details'}
        subtitle={selectedRecord
          ? `${selectedRecord.student?.admissionNo || 'No admission no.'} · ${formatDateOnly(selectedRecord.date)}`
          : ''}
        leading={selectedRecord && <PersonAvatar name={selectedRecord.student?.fullName} size="lg" />}
        footer={selectedRecord && (
          <>
            <Button variant="secondary" onClick={() => setSelectedRecordId(null)}>Close</Button>
            {isAdmin && (
              <Button
                variant="danger"
                className="inline-flex items-center gap-2"
                onClick={() => setDeleteTarget(selectedRecord)}
              >
                <Trash2 className="h-4 w-4" />
                Delete Incident
              </Button>
            )}
          </>
        )}
      >
        {selectedRecord && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <InfoField label="Severity">
                <Badge variant={SEVERITY_BADGE[severityOf(selectedRecord)] ?? 'gray'}>
                  {severityLabel(selectedRecord)}
                </Badge>
              </InfoField>
              <InfoField label="Date">{formatDateOnly(selectedRecord.date)}</InfoField>
            </div>

            <InfoField label="Incident">
              <p className="whitespace-pre-wrap break-words">{selectedRecord.incident}</p>
            </InfoField>

            <InfoField label="Action taken">
              {selectedRecord.action
                ? <p className="whitespace-pre-wrap break-words">{selectedRecord.action}</p>
                : null}
            </InfoField>
          </>
        )}
      </DetailDrawer>

      <Modal
        isOpen={recordModal}
        onClose={() => setRecordModal(false)}
        title="Record incident"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setRecordModal(false)} disabled={savingRecord}>Cancel</Button>,
          <Button key="save" type="submit" form="incident-form" disabled={savingRecord}>
            {savingRecord ? 'Saving…' : 'Record Incident'}
          </Button>,
        ]}
      >
        <form id="incident-form" onSubmit={handleCreateRecord} className="space-y-4">
          <ErrorBanner onClose={() => setRecordError('')}>{recordError}</ErrorBanner>
          <StudentPicker
            label="Learner"
            required
            value={recordForm.studentId}
            onChange={value => setRecordForm(current => ({ ...current, studentId: value }))}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Date"
              type="date"
              required
              max={today}
              value={recordForm.date}
              onChange={event => setRecordForm(current => ({ ...current, date: event.target.value }))}
            />
            <Select
              label="Severity"
              required
              value={recordForm.severity}
              options={SEVERITY_OPTIONS}
              onChange={event => setRecordForm(current => ({ ...current, severity: event.target.value }))}
              placeholder="Select severity…"
            />
          </div>
          <TextArea
            label="What happened?"
            required
            rows={4}
            value={recordForm.incident}
            onChange={event => setRecordForm(current => ({ ...current, incident: event.target.value }))}
            placeholder="Describe the incident clearly and factually…"
          />
          <Input
            label="Action taken"
            value={recordForm.action}
            onChange={event => setRecordForm(current => ({ ...current, action: event.target.value }))}
            placeholder="e.g. Parent notified, guidance session scheduled"
          />
        </form>
      </Modal>

      <Modal
        isOpen={eventModal}
        onClose={() => setEventModal(false)}
        title="Add school event"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setEventModal(false)} disabled={savingEvent}>Cancel</Button>,
          <Button key="save" type="submit" form="event-form" disabled={savingEvent}>
            {savingEvent ? 'Saving…' : 'Add Event'}
          </Button>,
        ]}
      >
        <form id="event-form" onSubmit={handleCreateEvent} className="space-y-4">
          <ErrorBanner onClose={() => setEventError('')}>{eventError}</ErrorBanner>
          <Input
            label="Event title"
            required
            value={eventForm.title}
            onChange={event => setEventForm(current => ({ ...current, title: event.target.value }))}
            placeholder="e.g. Parents' Day"
          />
          <Input
            label="Venue"
            value={eventForm.location}
            onChange={event => setEventForm(current => ({ ...current, location: event.target.value }))}
            placeholder="e.g. School main hall"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start date"
              type="date"
              required
              value={eventForm.startDate}
              onChange={event => setEventForm(current => ({ ...current, startDate: event.target.value }))}
            />
            <Input
              label="End date"
              type="date"
              min={eventForm.startDate || undefined}
              value={eventForm.endDate}
              onChange={event => setEventForm(current => ({ ...current, endDate: event.target.value }))}
              hint="Optional for single-day events"
            />
          </div>
          <TextArea
            label="Description"
            rows={3}
            value={eventForm.description}
            onChange={event => setEventForm(current => ({ ...current, description: event.target.value }))}
            placeholder="Optional details about the event…"
          />
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        onConfirm={handleDeleteRecord}
        title="Delete incident?"
        message={deleteTarget
          ? `The incident record for ${deleteTarget.student?.fullName || 'this learner'} will be permanently removed.`
          : ''}
        confirmLabel="Delete Incident"
        loading={deleting}
      />
    </div>
    </Layout>
  )
}
