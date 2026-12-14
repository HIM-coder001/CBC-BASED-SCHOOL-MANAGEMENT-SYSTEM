import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, Clock, Lock } from 'lucide-react'
import Sidebar from './Sidebar'
import { useAuthStore } from '../store'
import { useSubscription } from '../context/SubscriptionContext'

const formatDate = (value) => value
  ? new Date(value).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
  : ''

export default function Layout({ children }) {
  const { user } = useAuthStore()
  const { subscription } = useSubscription()
  const location = useLocation()
  const isPlatformAdmin = user?.role === 'PLATFORM_ADMIN'
  const isAdmin = user?.role === 'ADMIN'
  const onBilling = location.pathname === '/billing'
  const locked = Boolean(subscription?.isLocked) && !isPlatformAdmin

  if (locked && !(isAdmin && onBilling)) {
    return (
      <div className="flex min-h-screen bg-surface-50">
        <Sidebar />
        <main className="flex-1 min-w-0 overflow-x-hidden">
          <div className="h-14 md:hidden" />
          <div className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto w-full flex items-center justify-center min-h-[70vh]">
            <div className="card p-8 max-w-lg w-full text-center">
              <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
                <Lock className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">Subscription expired</h1>
              <p className="text-sm text-slate-500 mt-2">
                {subscription?.schoolName ? `${subscription.schoolName}'s` : "Your school's"} subscription {subscription?.activeUntil ? `ended on ${formatDate(subscription.activeUntil)}` : 'has no active coverage'} and access is currently locked.
              </p>
              {isAdmin ? (
                <Link to="/billing" className="btn-primary inline-flex items-center gap-2 mt-6">
                  Renew subscription
                </Link>
              ) : (
                <p className="text-sm text-slate-600 mt-4 rounded-xl bg-surface-50 border border-surface-200 p-4">
                  Please contact your school administrator to renew the subscription. Once renewed, you can sign in and continue where you left off.
                </p>
              )}
            </div>
          </div>
        </main>
      </div>
    )
  }

  const showBanner = subscription && !isPlatformAdmin && !onBilling && !subscription.isLocked
  const isGrace = subscription?.status === 'GRACE'
  const isTrial = subscription?.status === 'TRIALING'
  const expiringSoon = subscription?.status === 'ACTIVE' && subscription.daysRemaining <= 7

  return (
    <div className="flex min-h-screen bg-surface-50">
      <Sidebar />
      <main className="flex-1 min-w-0 overflow-x-hidden">
        {/* Mobile top-bar spacer */}
        <div className="h-14 md:hidden" />
        {showBanner && (isGrace || isTrial || expiringSoon) && (
          <div className={`border-b px-4 py-2.5 text-sm flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center ${
            isGrace
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}>
            {isGrace ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Clock className="w-4 h-4 shrink-0" />}
            <span>
              {isGrace && (
                <>Subscription ended {formatDate(subscription.activeUntil)}. <strong>Read-only mode</strong> — {subscription.graceDaysRemaining} day(s) left to renew before access locks.</>
              )}
              {isTrial && (
                <>Free trial ends {formatDate(subscription.trialEndsAt)} ({subscription.daysRemaining} day(s) left). Choose a plan to keep full access.</>
              )}
              {expiringSoon && (
                <>Subscription ends {formatDate(subscription.periodEnd)} ({subscription.daysRemaining} day(s) left). Renew to keep access uninterrupted.</>
              )}
            </span>
            {isAdmin && <Link to="/billing" className="font-semibold underline underline-offset-2">Manage billing</Link>}
          </div>
        )}
        <div className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {children}
        </div>
      </main>
    </div>
  )
}
