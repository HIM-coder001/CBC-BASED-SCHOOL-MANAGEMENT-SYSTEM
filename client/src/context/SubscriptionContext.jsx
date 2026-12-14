import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { billingAPI } from '../api'
import { useAuthStore } from '../store'

const SubscriptionContext = createContext(null)

const FALLBACK = {
  subscription: null,
  loading: false,
  error: null,
  refresh: async () => null,
  hasFeature: () => true,
  isLocked: false,
  isGrace: false,
}

export function SubscriptionProvider({ children }) {
  const user = useAuthStore((state) => state.user)
  const isInitialized = useAuthStore((state) => state.isInitialized)
  const [subscription, setSubscription] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const canLoad = Boolean(isInitialized && user && user.role !== 'PLATFORM_ADMIN')
  const userId = user?.id
  const schoolId = user?.schoolId

  const refresh = useCallback(async () => {
    if (!canLoad) {
      setSubscription(null)
      setLoading(false)
      setError(null)
      return null
    }
    setLoading(true)
    try {
      const { data } = await billingAPI.getSubscription()
      setSubscription(data.data)
      setError(null)
      return data.data
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load subscription status.')
      return null
    } finally {
      setLoading(false)
    }
  }, [canLoad, userId, schoolId])

  useEffect(() => {
    if (!canLoad) {
      setSubscription(null)
      setLoading(false)
      setError(null)
      return
    }
    refresh()
  }, [canLoad, refresh])

  const hasFeature = useCallback((feature) => {
    if (!feature || !subscription) return true
    return Array.isArray(subscription.entitlements) && subscription.entitlements.includes(feature)
  }, [subscription])

  const value = useMemo(() => ({
    subscription,
    loading,
    error,
    refresh,
    hasFeature,
    isLocked: subscription?.status === 'LOCKED',
    isGrace: subscription?.status === 'GRACE',
  }), [subscription, loading, error, refresh, hasFeature])

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>
}

export const useSubscription = () => useContext(SubscriptionContext) ?? FALLBACK
