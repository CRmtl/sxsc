/**
 * 日期 / 假期工具。
 */

import type { CollegeHoliday, CollegeStatus, Holiday, HolidayWindowType } from './types'

/** Date -> YYYY-MM-DD（按本地时区，因为用户看到的是“他所在的那一天”） */
export function toDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** YYYY-MM-DD -> 当天 00:00 的本地 Date */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

/* ------------------------------------------------------------------ */
/* 大学校历：一校一学年一行，一行里含寒假与暑假两个窗口                  */
/* ------------------------------------------------------------------ */

export interface HolidayWindow {
  type: HolidayWindowType
  /** YYYY-MM-DD */
  start: string
  /** YYYY-MM-DD，含首尾 */
  end: string
  /** 含首尾的天数 */
  days: number
}

/**
 * 取出一条校历记录里所有**有效**的假期窗口。
 * 起止日期必须都填了、且 end >= start 才算数 ——
 * 抓取时经常只拿到「寒假自 1 月 19 日起」这种半截信息，不能当成完整窗口。
 */
export function windowsOf(c: CollegeHoliday): HolidayWindow[] {
  const out: HolidayWindow[] = []
  if (c.winter_start && c.winter_end && c.winter_end >= c.winter_start) {
    out.push({
      type: 'winter',
      start: c.winter_start,
      end: c.winter_end,
      days: daysBetween(c.winter_start, c.winter_end) + 1,
    })
  }
  if (c.summer_start && c.summer_end && c.summer_end >= c.summer_start) {
    out.push({
      type: 'summer',
      start: c.summer_start,
      end: c.summer_end,
      days: daysBetween(c.summer_start, c.summer_end) + 1,
    })
  }
  return out.sort((a, b) => a.start.localeCompare(b.start))
}

export interface CollegeDayState {
  status: CollegeStatus
  /** 当前学年对应季节的假期，缺失时为空 */
  window: HolidayWindow | null
  /** before 时 = 距放假天数（正）；其余为负/0 */
  daysToStart: number
  /** during 时 = 距假期最后一天的天数（正）；其余为负/0 */
  daysToEnd: number
}

// A missing season must never inherit the other season's end date.
// Use mid-March and mid-September to include late returns. Explicit windows
// always win, including those spanning these boundaries.
export function seasonOn(dateKey: string) {
  const monthDay = dateKey.slice(5)
  const year = Number(dateKey.slice(0, 4)) + (monthDay >= '09-15' ? 1 : 0)
  const type: HolidayWindowType = monthDay >= '03-15' && monthDay < '09-15' ? 'summer' : 'winter'
  return { academicYear: `${year - 1}-${year}`, type }
}

export function collegeDayState(c: CollegeHoliday, dateKey: string): CollegeDayState {
  const windows = windowsOf(c)
  const season = seasonOn(dateKey)
  const active = windows.find((w) => w.start <= dateKey && dateKey <= w.end)
  const window = active ?? windows.find((w) => c.academic_year === season.academicYear && w.type === season.type)
  if (!window) return { status: 'unknown', window: null, daysToStart: 0, daysToEnd: 0 }
  return {
    status: active ? 'during' : dateKey < window.start ? 'before' : 'after',
    window,
    daysToStart: daysBetween(dateKey, window.start),
    daysToEnd: daysBetween(dateKey, window.end),
  }
}

/** 按大学归组：每所大学在某天的状态 */
export interface CollegeGroup {
  key: string
  university_name: string
  province: string
  city: string
  lat: number
  lng: number
  status: CollegeStatus
  /** 命中或最相关的学年记录 */
  current: CollegeHoliday
  /** current 里命中/最近的假期窗口 */
  window: HolidayWindow | null
  daysToStart: number
  daysToEnd: number
  /** 该校全部学年记录，按学年升序 */
  all: CollegeHoliday[]
}

export function groupByUniversity(holidays: CollegeHoliday[], dateKey: string): CollegeGroup[] {
  const byUni = new Map<string, CollegeHoliday[]>()
  for (const h of holidays) {
    const arr = byUni.get(h.university_name)
    if (arr) arr.push(h)
    else byUni.set(h.university_name, [h])
  }

  const groups: CollegeGroup[] = []
  const { academicYear } = seasonOn(dateKey)
  for (const [name, all] of byUni) {
    const sorted = [...all].sort((a, b) => a.academic_year.localeCompare(b.academic_year))

    const active = sorted.find((row) =>
      windowsOf(row).some((w) => w.start <= dateKey && dateKey <= w.end),
    )
    const current = sorted.find((row) => row.academic_year === academicYear)
    const best = active ?? current ?? sorted[sorted.length - 1]
    const bestState = collegeDayState(best, dateKey)

    groups.push({
      key: name,
      university_name: name,
      province: best.province,
      city: best.city,
      lat: best.lat,
      lng: best.lng,
      status: bestState.status,
      current: best,
      window: bestState.window,
      daysToStart: bestState.daysToStart,
      daysToEnd: bestState.daysToEnd,
      all: sorted,
    })
  }

  return groups.sort((a, b) => a.university_name.localeCompare(b.university_name, 'zh-Hans-CN'))
}

/** 查某天的节日/纪念日 */
export function holidayOn(holidays: Holiday[], dateKey: string): Holiday | null {
  return holidays.find((h) => h.date === dateKey) ?? null
}

/** “1 月 5 日 星期一” 这类中文日期 */
export function formatChineseDate(date: Date): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(date)
}

/** HH:mm:ss */
export function formatClock(date: Date, withSeconds = true): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  }).format(date)
}

/** 本地时区描述，例如 UTC+08:00（中国标准时间） */
export function describeTimezone(date: Date): string {
  const offsetMin = -date.getTimezoneOffset()
  const sign = offsetMin >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMin)
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  let zoneName = ''
  try {
    zoneName = Intl.DateTimeFormat('zh-CN', { timeZoneName: 'long' })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName')?.value ?? ''
  } catch {
    zoneName = ''
  }
  return `UTC${sign}${hh}:${mm}${zoneName ? `（${zoneName}）` : ''}`
}

/** 把小时偏移量格式化成 +3.25h / −12h 这种形式 */
export function formatHourOffset(hours: number): string {
  if (Math.abs(hours) < 1e-9) return '0h（当前）'
  const sign = hours > 0 ? '+' : '−'
  const abs = Math.abs(hours)
  const h = Math.floor(abs)
  const m = Math.round((abs - h) * 60)
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h${String(m).padStart(2, '0')}m`
}

/** 时间偏移后的日期时间（可跨天） */
export function shiftDate(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * 3_600_000)
}

/** 两个日期相差天数（本地口径） */
export function daysBetween(aKey: string, bKey: string): number {
  return Math.round(
    (Date.parse(`${bKey}T00:00:00Z`) - Date.parse(`${aKey}T00:00:00Z`)) / 86400000,
  )
}
