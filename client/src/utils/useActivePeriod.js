import { useEffect, useState } from 'react'
import { academicAPI, analyticsAPI } from '../api'
import { resolveActiveFeePeriod } from './feePeriod'
import { resolveDefaultAcademicPeriod } from './academicPeriod'

export function useActivePeriod(enabled = true) {
  const [period, setPeriod] = useState(() => resolveDefaultAcademicPeriod([]))
  const [ready, setReady] = useState(!enabled)

  useEffect(() => {
    if (!enabled) {
      setReady(true)
      return undefined
    }
    let cancelled = false
    setReady(false)
    ;(async () => {
      const [yearsRes, feeRes] = await Promise.allSettled([
        academicAPI.getYears(),
        analyticsAPI.feePeriods(),
      ])
      if (cancelled) return
      const years = yearsRes.status === 'fulfilled' ? yearsRes.value.data.data ?? [] : []
      const feePeriods = feeRes.status === 'fulfilled' ? feeRes.value.data.data ?? [] : []
      setPeriod(resolveActiveFeePeriod(feePeriods, years))
      setReady(true)
    })()
    return () => { cancelled = true }
  }, [enabled])

  return { period, ready }
}
