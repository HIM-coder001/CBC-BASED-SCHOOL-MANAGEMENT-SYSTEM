import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, CheckCircle, Clock, CreditCard, Loader2, Lock, RefreshCw, ShieldCheck,
} from 'lucide-react'
import Layout from '../components/Layout'
import { Badge, Button, Card, EmptyState, PageHeader, SkeletonTable } from '../components/ui'
import { billingAPI } from '../api'
import { useAuthStore } from '../store'
import { useSubscription } from '../context/SubscriptionContext'

const STATUS_META = {
  ACTIVE: { label: 'Active', variant: 'success' },
  TRIALING: { label: 'Free trial', variant: 'info' },
  GRACE: { label: 'Read-only grace period', variant: 'warning' },
  LOCKED: { label: 'Locked', variant: 'danger' },
}

const money = (value) => `KES ${Number(value ?? 0).toLocaleString('en-KE')}`
const formatDate = (value) => value
  ? new Date(value).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—'

export default function Billing() {
  const { user } = useAuthStore()
  const { subscription, loading, error, refresh } = useSubscription()
  const [terms, setTerms] = useState([])
  const [payments, setPayments] = useState([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [selectedPlan, setSelectedPlan] = useState('')
  const [selectedTerm, setSelectedTerm] = useState('')
  const [phone, setPhone] = useState('')
  const [paying, setPaying] = useState(false)
  const [payMessage, setPayMessage] = useState('')
  const [payError, setPayError] = useState('')
  const pollRef = useRef(null)

  const loadBillingData = useCallback(async () => {
    setHistoryLoading(true)
    try {
      const [termsRes, paymentsRes] = await Promise.all([
        billingAPI.getTerms(),
        billingAPI.getPayments(),
      ])
      const termList = termsRes.data.data?.terms ?? []
      setTerms(termList)
      setPayments(paymentsRes.data.data ?? [])
      setSelectedTerm((current) => {
        if (current) return current
        return String((termList.find((term) => !term.covered) ?? termList[0])?.id ?? '')
      })
    } catch {
      setTerms([])
      setPayments([])
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user?.role === 'ADMIN') loadBillingData()
  }, [user?.role, loadBillingData])

  useEffect(() => {
    if (subscription?.planCode) setSelectedPlan((current) => current || subscription.planCode)
  }, [subscription?.planCode])

  useEffect(() => () => {
    if (pollRef.current) clearInterval(pollRef.current)
  }, [])

  const plans = subscription?.plans ?? []
  const selectedPlanInfo = plans.find((plan) => plan.code === selectedPlan)
  const isPlatformAdmin = user?.role === 'PLATFORM_ADMIN'
  const dashboardAction = (
    <Link to="/" className="btn-secondary inline-flex items-center gap-1.5">
      <ArrowLeft className="w-4 h-4" />
      Back to dashboard
    </Link>
  )
  const status = subscription?.status ?? 'LOCKED'
  const statusMeta = STATUS_META[status] ?? STATUS_META.LOCKED
  const cap = subscription?.studentCap
  const studentCount = subscription?.studentCount ?? 0
  const usagePct = cap ? Math.min(100, Math.round((studentCount / cap) * 100)) : 0

  const handlePay = async (event) => {
    event.preventDefault()
    setPayError('')
    setPayMessage('')
    if (!selectedPlan || !selectedTerm || !phone.trim()) {
      setPayError('Choose a plan and term, and enter your M-Pesa phone number.')
      return
    }
    setPaying(true)
    try {
      const { data } = await billingAPI.initiateMpesa({
        planCode: selectedPlan,
        termId: Number(selectedTerm),
        phone: phone.trim(),
      })
      const checkoutRequestId = data.data.checkoutRequestId
      setPayMessage('Prompt sent to your phone. Enter your M-Pesa PIN to complete the payment…')

      let attempts = 0
      pollRef.current = setInterval(async () => {
        attempts += 1
        try {
          const statusRes = await billingAPI.getPaymentStatus(checkoutRequestId)
          const payment = statusRes.data.data
          if (payment.status === 'COMPLETED') {
            clearInterval(pollRef.current)
            pollRef.current = null
            setPaying(false)
            setPayMessage('Payment confirmed. Your school subscription is now active.')
            setPhone('')
            await Promise.all([refresh(), loadBillingData()])
          } else if (payment.status === 'FAILED') {
            clearInterval(pollRef.current)
            pollRef.current = null
            setPaying(false)
            setPayError(payment.notes || 'Payment was cancelled or failed. Please try again.')
            setPayMessage('')
            await loadBillingData()
          } else if (attempts >= 20) {
            clearInterval(pollRef.current)
            pollRef.current = null
            setPaying(false)
            setPayError('Payment timed out. If you entered your PIN, wait a moment and refresh this page.')
            setPayMessage('')
          }
        } catch {
          // Ignore transient polling errors and keep checking.
        }
      }, 3000)
    } catch (err) {
      setPaying(false)
      setPayError(err.response?.data?.message || 'Could not start the M-Pesa payment. Please try again.')
    }
  }

  if (isPlatformAdmin) {
    return (
      <Layout>
        <PageHeader
          title="Billing & subscription"
          subtitle="School subscriptions are managed by each school administrator."
          actions={dashboardAction}
        />
        <Card><EmptyState icon={CreditCard} title="No school workspace" description="Sign in as a school administrator to manage a school subscription." /></Card>
      </Layout>
    )
  }

  if (loading && !subscription) {
    return (
      <Layout>
        <PageHeader
          title="Billing & subscription"
          subtitle="Loading your school's plan and billing details…"
          actions={dashboardAction}
        />
        <Card><SkeletonTable rows={5} cols={3} /></Card>
      </Layout>
    )
  }

  if (error && !subscription) {
    return (
      <Layout>
        <PageHeader
          title="Billing & subscription"
          subtitle="Manage your school's plan, term coverage and payments."
          actions={dashboardAction}
        />
        <Card className="p-6 text-center space-y-4">
          <p className="text-sm text-red-600">{error}</p>
          <Button variant="secondary" onClick={refresh}><RefreshCw className="w-4 h-4" />Try again</Button>
        </Card>
      </Layout>
    )
  }

  if (!subscription) return null

  return (
    <Layout>
      <PageHeader
        title="Billing & subscription"
        subtitle="Choose a termly plan, pay via M-Pesa and keep your school's access active."
        actions={dashboardAction}
      />

      <div className="space-y-6">
        {status === 'LOCKED' && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Your school is locked until you recharge.</p>
              <p className="text-red-700 mt-0.5">Choose a plan and upcoming academic term below to restore access for everyone at your school.</p>
            </div>
          </div>
        )}
        {status === 'GRACE' && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Read-only period — {subscription.graceDaysRemaining} day(s) left</p>
              <p className="text-amber-700 mt-0.5">Your subscription ended on {formatDate(subscription.activeUntil)}. You can view data but cannot make changes until {formatDate(subscription.graceEndsAt)}. Renew now to avoid a lockout.</p>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="p-5 lg:col-span-2">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Current subscription</p>
                <h2 className="text-2xl font-bold text-slate-900 mt-1">{subscription.plan?.name ?? subscription.planCode}</h2>
                <p className="text-sm text-slate-500">{subscription.schoolName || 'Your school'} · {subscription.plan?.tagline}</p>
              </div>
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            </div>
            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              <div className="rounded-xl bg-surface-50 border border-surface-200 p-3">
                <p className="text-xs text-slate-400">Plan price</p>
                <p className="font-bold text-slate-800 mt-1">{money(subscription.plan?.price)}<span className="text-xs font-normal text-slate-400"> / term</span></p>
              </div>
              <div className="rounded-xl bg-surface-50 border border-surface-200 p-3">
                <p className="text-xs text-slate-400">{status === 'ACTIVE' ? 'Covered until' : status === 'TRIALING' ? 'Trial ends' : 'Coverage ended'}</p>
                <p className="font-bold text-slate-800 mt-1">{formatDate(subscription.activeUntil)}</p>
                {(status === 'ACTIVE' || status === 'TRIALING') && subscription.daysRemaining > 0 && (
                  <p className="text-xs text-slate-400 mt-0.5">{subscription.daysRemaining} day(s) remaining</p>
                )}
              </div>
              <div className="rounded-xl bg-surface-50 border border-surface-200 p-3">
                <p className="text-xs text-slate-400">Learner capacity</p>
                <p className="font-bold text-slate-800 mt-1">{studentCount}{cap != null ? ` / ${cap}` : ''}</p>
                <p className="text-xs text-slate-400 mt-0.5">{subscription.studentCapLabel}</p>
              </div>
            </div>
            {cap != null && (
              <div className="mt-4">
                <div className="flex justify-between text-xs text-slate-500 mb-1.5">
                  <span>Learner cap usage</span>
                  <span className={studentCount >= cap ? 'text-red-600 font-semibold' : ''}>{studentCount} of {cap} learners</span>
                </div>
                <div className="h-2 rounded-full bg-surface-100 overflow-hidden">
                  <div className={`h-2 rounded-full ${studentCount >= cap ? 'bg-red-500' : usagePct >= 85 ? 'bg-amber-500' : 'bg-brand-500'}`} style={{ width: `${usagePct}%` }} />
                </div>
                {studentCount >= cap && (
                  <p className="text-xs text-red-600 mt-2">Your plan is full. Upgrade to add more learners — your existing records are safe.</p>
                )}
              </div>
            )}
          </Card>

          <Card className="p-5 bg-gradient-to-br from-brand-50 to-white border-brand-200">
            <div className="flex items-center gap-2 text-brand-700 font-semibold text-sm mb-3">
              <ShieldCheck className="w-4 h-4" />How billing works
            </div>
            <ul className="space-y-2.5 text-sm text-slate-600">
              <li>• Plans are billed <strong>per term</strong> in Kenyan shillings.</li>
              <li>• Coverage follows your school&apos;s actual term dates in Academic Year.</li>
              <li>• Renewing early extends your existing coverage.</li>
              <li>• After expiry you get a {subscription.graceDays ?? 7}-day read-only period, then access locks until you recharge.</li>
            </ul>
          </Card>
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-900">Available plans</h2>
          <p className="text-sm text-slate-500 mb-4">All prices are per term in KES. Select the plan you want to pay for.</p>
          <div className="grid md:grid-cols-3 gap-4">
            {plans.map((plan) => {
              const active = selectedPlan === plan.code
              const isCurrent = subscription.planCode === plan.code
              return (
                <button
                  type="button"
                  key={plan.code}
                  onClick={() => setSelectedPlan(plan.code)}
                  className={`text-left rounded-2xl p-5 border transition-all flex flex-col ${active ? 'border-brand-500 ring-2 ring-brand-100 bg-white shadow-soft' : 'border-surface-200 bg-white hover:border-brand-300'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{plan.name}</span>
                    {isCurrent && <Badge variant="brand">Current plan</Badge>}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{plan.tagline}</p>
                  <p className="mt-4 mb-1">
                    <span className="text-2xl font-extrabold text-slate-900">{money(plan.price)}</span>
                    <span className="text-xs text-slate-400"> / term</span>
                  </p>
                  <p className="text-xs font-medium text-brand-600 mb-3">{plan.studentCapLabel}</p>
                  <ul className="space-y-1.5 text-xs text-slate-600 flex-1">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-brand-500 shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <span className={`mt-4 text-center text-xs font-semibold py-2 rounded-lg ${active ? 'bg-brand-600 text-white' : 'bg-surface-100 text-slate-600'}`}>
                    {active ? 'Selected' : 'Choose plan'}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <Card className="p-5">
          <div className="flex items-center gap-2 mb-1">
            <CreditCard className="w-5 h-5 text-brand-600" />
            <h2 className="text-lg font-bold text-slate-900">Pay & renew via M-Pesa</h2>
          </div>
          <p className="text-sm text-slate-500 mb-5">Pick the academic term you are paying for. Coverage runs from the term&apos;s start to end date (or extends your current coverage if you renew early).</p>

          {!terms.length && !historyLoading ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              No upcoming academic terms were found. Ask your school administrator to add your academic year and terms in <Link to="/academic" className="font-semibold underline">Academic Year</Link> before paying.
            </div>
          ) : (
            <form onSubmit={handlePay} className="grid md:grid-cols-4 gap-4 items-end">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">Plan</label>
                <select className="input-field" value={selectedPlan} onChange={(e) => setSelectedPlan(e.target.value)} required>
                  {plans.map((plan) => (
                    <option key={plan.code} value={plan.code}>{plan.name} — {money(plan.price)}/term</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Academic term</label>
                <select className="input-field" value={selectedTerm} onChange={(e) => setSelectedTerm(e.target.value)} required>
                  <option value="">Select term…</option>
                  {terms.map((term) => (
                    <option key={term.id} value={term.id}>
                      {term.label} ({formatDate(term.startDate)} – {formatDate(term.endDate)}){term.covered ? ' — covered' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">M-Pesa phone</label>
                <input className="input-field" placeholder="07XX XXX XXX" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </div>

              <div className="md:col-span-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between rounded-xl bg-surface-50 border border-surface-200 p-4">
                <div className="text-sm text-slate-600">
                  <span className="text-slate-500">Amount to pay:</span>{' '}
                  <strong className="text-slate-900">{money(selectedPlanInfo?.price)}</strong>
                  {selectedPlanInfo && <span className="text-slate-500"> for {selectedPlanInfo.name} — one term</span>}
                </div>
                <Button type="submit" disabled={paying || !subscription.mpesaConfigured}>
                  {paying ? <><Loader2 className="w-4 h-4 animate-spin" />Waiting for payment…</> : <><CreditCard className="w-4 h-4" />Send M-Pesa prompt</>}
                </Button>
              </div>

              {!subscription.mpesaConfigured && (
                <div className="md:col-span-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  M-Pesa online recharge is not configured yet. Contact EDU LINK support with your school name and selected term to pay via Paybill or bank transfer, and your subscription will be activated once confirmed.
                </div>
              )}
              {payMessage && (
                <div className="md:col-span-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                  <Clock className="w-4 h-4 shrink-0" />{payMessage}
                </div>
              )}
              {payError && (
                <div className="md:col-span-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{payError}</div>
              )}
            </form>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900">Payment history</h2>
            <Button variant="ghost" size="sm" onClick={loadBillingData} disabled={historyLoading}>
              <RefreshCw className={`w-4 h-4 ${historyLoading ? 'animate-spin' : ''}`} />Refresh
            </Button>
          </div>
          {historyLoading ? (
            <SkeletonTable rows={3} cols={4} />
          ) : payments.length === 0 ? (
            <EmptyState icon={CreditCard} title="No payments yet" description="Subscription payments will appear here after your first recharge." />
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Plan / term</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Reference</th>
                    <th>Coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{formatDate(payment.createdAt)}</td>
                      <td>
                        <span className="font-medium">{payment.plan}</span>
                        <span className="block text-xs text-slate-400">{payment.termName}</span>
                      </td>
                      <td>{money(payment.amount)}</td>
                      <td>
                        <Badge variant={payment.status === 'COMPLETED' ? 'success' : payment.status === 'PENDING' ? 'warning' : 'danger'}>
                          {payment.status}
                        </Badge>
                      </td>
                      <td className="text-xs">
                        {payment.method}
                        {(payment.mpesaReceipt || payment.reference) ? ` · ${payment.mpesaReceipt || payment.reference}` : ''}
                        {payment.notes && <span className="block text-slate-400">{payment.notes}</span>}
                      </td>
                      <td className="text-xs">
                        {payment.periodStart && payment.periodEnd
                          ? `${formatDate(payment.periodStart)} – ${formatDate(payment.periodEnd)}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </Layout>
  )
}
