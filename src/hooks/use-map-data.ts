'use client'

import { useEffect, useState } from 'react'
import type { ApiResult, CollegeHoliday, Holiday, School } from '@/lib/types'

export interface CalendarData {
  holidays: CollegeHoliday[]
  festivals: Holiday[]
  calendarsAvailable: boolean
  festivalsAvailable: boolean
}

// The bundled calendars can render immediately, including during database outages.
// Fetch each dataset independently so a slow response never blocks the other layer.
function useMapRequest<T>(path: string, enabled: boolean) {
  const [data, setData] = useState<T>()
  const [loading, setLoading] = useState(enabled)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let disposed = false
    const timer = window.setTimeout(() => controller.abort(), 12000)
    setLoading(true)
    fetch(path, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status))
        const result: ApiResult<T> = await response.json()
        if (!result.ok) throw new Error(result.error)
        if (!disposed) {
          setData(result.data)
          setFailed(false)
        }
      })
      .catch(() => {
        if (!disposed) setFailed(true)
      })
      .finally(() => {
        window.clearTimeout(timer)
        if (!disposed) setLoading(false)
      })

    return () => {
      disposed = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [path, enabled, attempt])

  return { data, loading, failed, retry: () => setAttempt((value) => value + 1) }
}

export function useCalendarData(initial: CalendarData, online: boolean) {
  const request = useMapRequest<CalendarData>('/api/college-holidays', online)
  const data = request.data ?? initial
  return {
    ...data,
    calendarsAvailable: !request.failed && data.calendarsAvailable,
    festivalsAvailable: !request.failed && data.festivalsAvailable,
    loading: request.loading,
    retry: request.retry,
  }
}

export function useSchoolData(initial: School[], online: boolean) {
  const request = useMapRequest<{ schools: School[] }>('/api/schools', online)
  return {
    schools: request.data?.schools ?? initial,
    available: !online || (!request.failed && Boolean(request.data)),
    loading: request.loading,
    retry: request.retry,
  }
}
