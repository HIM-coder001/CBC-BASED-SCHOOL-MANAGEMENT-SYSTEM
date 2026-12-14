import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../store'
import Layout from '../components/Layout'
import { StatCard, Card, Badge, LoadingSpinner } from '../components/ui'
import { analyticsAPI } from '../api'
import {
  Users, GraduationCap, School, CalendarCheck,
  ClipboardList, BarChart3, Award, FileText, ArrowRight,
  Wallet, Receipt, MessageSquare, UserX, CheckCircle2,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, Cell,
} from 'recharts'

const QUICK_LINKS = [
  { path: '/attendance',   label: 'Attendance',   Icon: CalendarCheck, color: 'text-emerald-600 bg-emerald-50', roles: ['ADMIN','TEACHER','STUDENT'] },
  { path: '/assignments',  label: 'Assignments',  Icon: ClipboardList, color: 'text-amber-600 bg-amber-50',    roles: ['ADMIN','TEACHER','STUDENT'] },
  { path: '/grades',       label: 'Grades',       Icon: BarChart3,     color: 'text-brand-600 bg-brand-50',    roles: ['ADMIN','TEACHER','STUDENT'] },
  { path: '/competencies', label: 'Competencies', Icon: Award,         color: 'text-violet-600 bg-violet-50',  roles: ['ADMIN','TEACHER','STUDENT'] },
  { path: '/report-cards', label: 'Report Cards', Icon: FileText,      color: 'text-rose-600 bg-rose-50',      roles: ['ADMIN','TEACHER','STUDENT'] },
  { path: '/parent-portal',label: 'Parent Portal',Icon: Users,         color: 'text-rose-600 bg-rose-50',      roles: ['PARENT'] },
]

const SCORE_COLORS = { EE: '#10b981', ME: '#3b82f6', AE: '#f59e0b', BE: '#ef4444' }

const SUBSCRIPTION_META = {
  ACTIVE:   { label: 'Active',        variant: 'success' },
  TRIALING: { label: 'Free trial',    variant: 'info' },
  GRACE:    { label: 'Grace period',  variant: 'warning' },
  LOCKED:   { label: 'Locked',        variant: 'danger' },
}

const PENDING_META = {
  unpaidInvoices:     { Icon: Receipt,      color: 'text-rose-600 bg-rose-50' },
  ungradedSubmissions:{ Icon: ClipboardList,color: 'text-amber-600 bg-amber-50' },
  unreadMessages:     { Icon: MessageSquare,color: 'text-brand-600 bg-brand-50' },
  absentToday:        { Icon: CalendarCheck,color: 'text-orange-600 bg-orange-50' },
  unassignedStudents: { Icon: UserX,        color: 'text-violet-600 bg-violet-50' },
}

const formatKES = (value) => `KSh ${Math.round(Number(value) || 0).toLocaleString('en-KE')}`

const formatDate = (value) => (
  value
    ? new Date(value).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—'
)

const subscriptionDetail = (subscription) => {
  if (!subscription) return ''
  if (subscription.status === 'ACTIVE') {
    const days = Number(subscription.daysRemaining) || 0
    const when = formatDate(subscription.periodEnd)
    return days > 0
      ? `${days} day${days === 1 ? '' : 's'} remaining. Current period ends ${when}.`
      : `Current period ends ${when}.`
  }
  if (subscription.status === 'TRIALING') {
    const days = Number(subscription.daysRemaining) || 0
    return `Trial ends ${formatDate(subscription.activeUntil)} (${days} day${days === 1 ? '' : 's'} left).`
  }
  if (subscription.status === 'GRACE') {
    const days = Number(subscription.graceDaysRemaining) || 0
    return `${days} grace day${days === 1 ? '' : 's'} left. The account is read-only until you renew.`
  }
  if (subscription.status === 'LOCKED') return 'Subscription expired. Renew to restore access.'
  return ''
}

export default function Dashboard() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const [summary, setSummary] = useState(null)
  const [selected, setSelected] = useState({ term: '', year: '' })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const requestRef = useRef(0)

  useEffect(() => {
    requestRef.current += 1
    if (user?.role !== 'ADMIN') {
      setSummary(null)
      setLoading(false)
      setRefreshing(false)
      setError('')
      return
    }
    fetchSummary()
  }, [user?.id, user?.role])

  const fetchSummary = async (params = {}) => {
    const requestId = ++requestRef.current
    const hasExisting = Boolean(summary)
    if (hasExisting) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const query = {}
      if (params.term) query.term = String(params.term)
      if (params.year) query.year = Number(params.year)
      const { data } = await analyticsAPI.summary(query)
      if (requestId !== requestRef.current) return
      const payload = data.data
      setSummary(payload)
      setSelected({ term: payload.filters.term, year: payload.filters.year })
    } catch (err) {
      if (requestId !== requestRef.current) return
      if (hasExisting && summary?.filters) {
        setSelected({ term: summary.filters.term, year: summary.filters.year })
        setError('Could not refresh dashboard data. Showing the previous results.')
      } else {
        setError(err.response?.data?.message || 'Could not load dashboard data. Check your connection and try again.')
      }
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }

  const handleFilterChange = (key, value) => {
    if (!summary) return
    const next = { ...selected, [key]: value }
    setSelected(next)
    fetchSummary(next)
  }

  const retry = () => {
    fetchSummary(summary ? { term: selected.term, year: selected.year } : {})
  }

  const visibleLinks = QUICK_LINKS.filter(l => l.roles.includes(user?.role))
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  const counts = summary?.counts
  const capacity = summary?.capacity
  const attendanceToday = summary?.attendanceToday
  const attendanceTrend = summary?.attendanceTrend ?? []
  const fees = summary?.fees
  const cbc = summary?.cbc
  const subscription = summary?.subscription
  const pendingActions = (summary?.pendingActions ?? []).filter(action => action.count > 0)
  const feesLink = summary?.filters
    ? `/fees?term=${encodeURIComponent(summary.filters.term)}&year=${encodeURIComponent(summary.filters.year)}`
    : '/fees'
  const hasAttendanceTrend = attendanceTrend.some(day => day.total > 0)
  const hasCbcData = (cbc?.total ?? 0) > 0
  const subscriptionMeta = SUBSCRIPTION_META[subscription?.status] ?? { label: subscription?.status ?? '—', variant: 'gray' }

  return (
    <Layout>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm text-slate-500 font-medium">{greeting} 👋</p>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-0.5 leading-tight">
              {user?.fullName ?? user?.email}
            </h1>
            <p className="text-xs md:text-sm text-slate-400 mt-0.5">
              {new Date().toLocaleDateString('en-KE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:justify-end">
            {isAdmin && summary?.filters && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select term"
                  className="input-field !w-auto py-1.5 text-sm"
                  value={selected.term}
                  disabled={loading || refreshing}
                  onChange={(e) => handleFilterChange('term', e.target.value)}
                >
                  {summary.filters.termOptions.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <select
                  aria-label="Select year"
                  className="input-field !w-auto py-1.5 text-sm"
                  value={selected.year}
                  disabled={loading || refreshing}
                  onChange={(e) => handleFilterChange('year', Number(e.target.value))}
                >
                  {summary.filters.yearOptions.map(year => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
                {refreshing && <span className="text-xs text-slate-400">Updating…</span>}
              </div>
            )}
            <div className="flex items-center gap-2 bg-white border border-surface-200 rounded-xl px-3 py-2 shadow-soft">
              <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shrink-0" />
              <span className="text-xs md:text-sm font-medium text-slate-600 whitespace-nowrap">System online</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={retry}
              disabled={loading || refreshing}
              className="btn-secondary shrink-0 justify-center"
            >
              Retry
            </button>
          </div>
        )}

        {/* Admin dashboard */}
        {isAdmin && (
          loading ? <LoadingSpinner /> : summary && (
            <>
              <div className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
                <StatCard
                  title="Total Students"
                  value={counts?.students ?? '—'}
                  icon={Users}
                  color={capacity?.reached ? 'rose' : 'brand'}
                  trend={capacity?.cap != null
                    ? `${capacity.usagePercent}% of ${capacity.cap} learner cap • ${capacity.remaining} left`
                    : 'Unlimited learner capacity'}
                />
                <StatCard title="Total Teachers" value={counts?.teachers ?? '—'} icon={GraduationCap} color="emerald" trend="Active staff" />
                <StatCard title="Total Classes" value={counts?.classes ?? '—'} icon={School} color="violet" trend="Across all grades" />
                <StatCard
                  title="Attendance Today"
                  value={attendanceToday?.recorded ? `${attendanceToday.rate}%` : '—'}
                  icon={CalendarCheck}
                  color={attendanceToday?.recorded ? 'emerald' : 'amber'}
                  trend={attendanceToday?.recorded
                    ? `${attendanceToday.present} of ${attendanceToday.total} learners present`
                    : 'Not recorded yet today'}
                />
              </div>

              <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
                {/* CBC score distribution */}
                <Card>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-800">CBC Score Distribution</h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {summary.filters.termLabel} {summary.filters.year} • {cbc?.total ?? 0} assessment{(cbc?.total ?? 0) === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  {!hasCbcData ? (
                    <p className="text-sm text-slate-400 text-center py-8">No assessments recorded for this term yet.</p>
                  ) : (
                    <>
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={cbc.distribution} margin={{ top: 4, right: 8, left: -12, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                          <XAxis dataKey="grade" tick={{ fontSize: 12, fill: '#64748b' }} />
                          <YAxis
                            domain={[0, 100]}
                            ticks={[0, 25, 50, 75, 100]}
                            tickFormatter={(value) => `${value}%`}
                            tick={{ fontSize: 12, fill: '#64748b' }}
                          />
                          <Tooltip
                            contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: 12 }}
                            formatter={(value, _name, props) => [`${value}% (${props.payload.count})`, props.payload.label]}
                          />
                          <Bar dataKey="percentage" radius={[6, 6, 0, 0]}>
                            {cbc.distribution.map((entry) => (
                              <Cell key={entry.grade} fill={SCORE_COLORS[entry.grade] ?? '#94a3b8'} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                      <div className="grid grid-cols-4 gap-2 mt-3">
                        {cbc.distribution.map((entry) => (
                          <div key={entry.grade} className="rounded-lg bg-surface-50 px-2.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: SCORE_COLORS[entry.grade] ?? '#94a3b8' }} />
                              <span className="text-xs font-semibold text-slate-600">{entry.grade}</span>
                            </div>
                            <p className="text-sm font-bold text-slate-800 mt-0.5">{entry.percentage}%</p>
                            <p className="text-[11px] text-slate-400">{entry.count}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </Card>

                {/* Attendance trend */}
                <Card>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-800">Attendance Trend</h2>
                      <p className="text-xs text-slate-400 mt-0.5">Last 7 days</p>
                    </div>
                  </div>
                  {!hasAttendanceTrend ? (
                    <p className="text-sm text-slate-400 text-center py-8">No attendance recorded in the last 7 days.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart data={attendanceTrend} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                        <YAxis tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} />
                        <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: 12 }} />
                        <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="present" name="Present" stackId="a" fill="#10b981" />
                        <Bar dataKey="absent" name="Absent" stackId="a" fill="#ef4444" />
                        <Bar dataKey="late" name="Late" stackId="a" fill="#f59e0b" />
                        <Bar dataKey="excused" name="Excused" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Card>
              </div>

              <div className={`grid grid-cols-1 lg:grid-cols-3 gap-5 transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
                {/* Fee collection */}
                <Card className="flex flex-col">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-800">Fee Collection</h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {summary.filters.termLabel} {summary.filters.year}
                      </p>
                    </div>
                    <Link to={feesLink} className="text-xs font-medium text-brand-600 hover:text-brand-700 shrink-0">View fees</Link>
                  </div>
                  <div className="mb-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Collected</p>
                    <p className="text-2xl font-bold text-slate-900 mt-0.5">{formatKES(fees?.collected)}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {fees?.collectionRate != null ? `${fees.collectionRate}% of expected fees` : 'No invoices billed for this term'}
                    </p>
                  </div>
                  <div className="h-2 rounded-full bg-surface-100 overflow-hidden mb-4">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, fees?.collectionRate ?? 0))}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-auto">
                    <div className="rounded-xl bg-surface-50 p-3">
                      <p className="text-xs font-medium text-slate-400">Expected</p>
                      <p className="text-sm font-semibold text-slate-700 mt-0.5 break-words">{formatKES(fees?.expected)}</p>
                    </div>
                    <div className="rounded-xl bg-rose-50/60 p-3">
                      <p className="text-xs font-medium text-rose-500">Outstanding</p>
                      <p className="text-sm font-semibold text-rose-700 mt-0.5 break-words">{formatKES(fees?.outstanding)}</p>
                    </div>
                  </div>
                </Card>

                {/* Subscription status */}
                <Card className="flex flex-col">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-800">Subscription</h2>
                      <p className="text-xs text-slate-400 mt-0.5">Plan &amp; billing status</p>
                    </div>
                    <Badge variant={subscriptionMeta.variant}>{subscriptionMeta.label}</Badge>
                  </div>
                  <p className="text-lg font-bold text-slate-900">{subscription?.planName ?? '—'} plan</p>
                  <p className="text-sm text-slate-500 mt-1 leading-relaxed">{subscriptionDetail(subscription)}</p>
                  <div className="mt-4 rounded-xl bg-surface-50 p-3">
                    <p className="text-xs font-medium text-slate-400">Learner capacity</p>
                    <p className="text-sm font-semibold text-slate-700 mt-0.5">
                      {capacity?.cap != null
                        ? `${capacity.usagePercent}% used • ${capacity.remaining} place${capacity.remaining === 1 ? '' : 's'} remaining`
                        : 'Unlimited learners'}
                    </p>
                  </div>
                  <Link
                    to="/billing"
                    className="mt-auto pt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700"
                  >
                    Manage subscription <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </Card>

                {/* Pending actions */}
                <Card className="flex flex-col">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-800">Pending Actions</h2>
                      <p className="text-xs text-slate-400 mt-0.5">Items needing attention</p>
                    </div>
                  </div>
                  {pendingActions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center flex-1">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
                      <p className="text-sm font-medium text-slate-700">All caught up</p>
                      <p className="text-xs text-slate-400 mt-1">Nothing needs your attention right now.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-surface-100 -mx-2">
                      {pendingActions.map((action) => {
                        const meta = PENDING_META[action.key] ?? { Icon: Wallet, color: 'text-slate-600 bg-surface-100' }
                        const Icon = meta.Icon
                        return (
                          <Link
                            key={action.key}
                            to={action.key === 'unpaidInvoices' ? feesLink : action.path}
                            className="flex items-center gap-3 px-2 py-2.5 rounded-lg hover:bg-surface-50 transition-colors group"
                          >
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${meta.color}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <span className="text-sm text-slate-700 flex-1 min-w-0 truncate group-hover:text-slate-900">
                              {action.label}
                            </span>
                            <Badge variant={action.severity === 'danger' ? 'danger' : action.severity === 'warning' ? 'warning' : 'info'}>
                              {action.count}
                            </Badge>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-brand-500 shrink-0 transition-colors" />
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </Card>
              </div>
            </>
          )
        )}

        {/* Quick access */}
        <Card>
          <h2 className="text-base font-semibold text-slate-800 mb-4">Quick Access</h2>
          <div className="grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-5 gap-2 md:gap-3">
            {visibleLinks.map(({ path, label, Icon, color }) => (
              <Link
                key={path}
                to={path}
                className="group flex flex-col items-center gap-2 p-3 md:p-4 rounded-xl border border-surface-200 bg-white hover:border-brand-300 hover:shadow-card transition-all"
              >
                <div className={`w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center ${color}`}>
                  <Icon className="w-4 h-4 md:w-5 md:h-5" />
                </div>
                <span className="text-xs font-semibold text-slate-600 group-hover:text-brand-600 text-center leading-tight">{label}</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </Layout>
  )
}
