import { windowsOf, type HolidayWindow } from './holidays.ts'
import type { CollegeHoliday, HolidayWindowType } from './types'

export const rankModes = {
  longest: '假期最长',
  shortest: '假期最短',
  earliest: '最早放假',
  latest: '最晚结束',
} as const
export type RankMode = keyof typeof rankModes

export interface RankedSchool {
  school: CollegeHoliday
  period: HolidayWindow
  rank: number
}

export function rankSchools(schools: CollegeHoliday[], season: HolidayWindowType, mode: RankMode) {
  const rows: RankedSchool[] = []
  for (const school of schools) {
    const period = windowsOf(school).find((w) => w.type === season)
    if (period) rows.push({ school, period, rank: 0 })
  }
  function value({ period }: RankedSchool) {
    switch (mode) {
      case 'longest': return -period.days
      case 'shortest': return period.days
      case 'earliest': return Date.parse(period.start)
      case 'latest': return -Date.parse(period.end)
    }
  }
  rows.sort((a, b) => value(a) - value(b) || a.school.university_name.localeCompare(b.school.university_name, 'zh'))
  rows.forEach((row, i) => {
    const previous = rows[i - 1]
    row.rank = previous && value(previous) === value(row) ? previous.rank : i + 1
  })
  return rows
}

export function summarizeYear(record: CollegeHoliday) {
  const periods = windowsOf(record)
  const winter = periods.find((w) => w.type === 'winter')
  const summer = periods.find((w) => w.type === 'summer')
  return { winter, summer, total: winter && summer ? winter.days + summer.days : null }
}
