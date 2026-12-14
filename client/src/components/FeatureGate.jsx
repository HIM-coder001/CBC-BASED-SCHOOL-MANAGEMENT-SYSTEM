import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import Layout from './Layout'
import { useAuthStore } from '../store'
import { useSubscription } from '../context/SubscriptionContext'

export default function FeatureGate({ feature, children }) {
  const { user } = useAuthStore()
  const { subscription, loading, hasFeature } = useSubscription()

  if (loading && !subscription) return null
  if (hasFeature(feature)) return children

  const isAdmin = user?.role === 'ADMIN'
  const planName = subscription?.plan?.name ?? 'current'

  return (
    <Layout>
      <div className="card p-8 max-w-lg mx-auto text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Not included in your plan</h1>
        <p className="text-sm text-slate-500 mt-2">
          This feature is not available on the {planName} plan. Upgrade to Shule or Taasisi to unlock it.
        </p>
        {isAdmin ? (
          <Link to="/billing" className="btn-primary inline-flex items-center gap-2 mt-6">
            View plans
          </Link>
        ) : (
          <p className="text-sm text-slate-600 mt-4 rounded-xl bg-surface-50 border border-surface-200 p-4">
            Contact your school administrator to upgrade the school plan.
          </p>
        )}
      </div>
    </Layout>
  )
}
