'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, Pause, Play, RotateCcw } from 'lucide-react'
import { daysBetween } from '@/lib/holidays'
import type { TimeTravel } from '@/hooks/use-time-travel'
import { Button } from './ui/button'

interface Props {
  start: string
  end: string
  date: string
  time: TimeTravel
}

function advance(date: string, offset: number) {
  const next = new Date(date + 'T00:00:00Z')
  next.setUTCDate(next.getUTCDate() + offset)
  return next.toISOString().slice(0, 10)
}

export function HolidayTimeline({ start, end, date, time }: Props) {
  const [playing, setPlaying] = useState(false)
  const { setManualDate, setOffsetHours, resetToNow, isLive, offsetHours } = time
  const length = daysBetween(start, end)
  const current = date ? daysBetween(start, date) : 0

  useEffect(() => {
    if (!playing) return
    if (current >= length || current < 0 || offsetHours !== 0 || isLive) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setManualDate(advance(start, current + 1)), 420)
    return () => window.clearTimeout(timer)
  }, [playing, start, current, length, setManualDate, offsetHours, isLive])

  function selectDate(next: string | null) {
    setPlaying(false)
    setOffsetHours(0)
    setManualDate(next)
  }

  function toggle() {
    if (!playing) {
      setOffsetHours(0)
      setManualDate(current < 0 || current >= length ? start : date)
    }
    setPlaying(!playing)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-slate-50/80 px-3 py-2.5 sm:px-4">
      <Button size="sm" className="rounded-full" onClick={toggle} disabled={!date}>
        {playing ? <Pause /> : <Play fill="currentColor" />}
        {playing ? '暂停' : '播放'}
      </Button>
      <label className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
        <CalendarDays className="hidden size-4 sm:block" />
        <input className="max-w-36 bg-transparent tabular-nums" aria-label="地图日期" type="date"
          min="1900-01-01" max="2100-12-31" value={date}
          onChange={(e) => {
            if (e.target.validity.valid) selectDate(e.target.value || null)
          }} />
      </label>
      <div className="order-last flex w-full flex-1 basis-full items-center gap-2 text-xs tabular-nums text-muted-foreground md:order-none md:basis-36">
        <span>{start.slice(5)}</span>
        <input type="range" min={0} max={length} step={1} value={Math.min(length, Math.max(0, current))}
          aria-label="逐日查看假期" aria-valuetext={date}
          className="h-5 min-w-12 flex-1 cursor-pointer accent-blue-600"
          onChange={(e) => selectDate(advance(start, Number(e.target.value)))} />
        <span>{end.slice(5)}</span>
      </div>
      <Button variant="ghost" size="sm" className="ml-auto px-1.5" disabled={isLive}
        onClick={() => { setPlaying(false); resetToNow() }}>
        <RotateCcw />今天
      </Button>
    </div>
  )
}
