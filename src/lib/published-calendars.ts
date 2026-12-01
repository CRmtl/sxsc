import calendarData from '../../data/college-calendars.json'
import type { CollegeHoliday } from './types'

export const PUBLISHED_CALENDARS: CollegeHoliday[] = calendarData.calendars.map((record) => ({
  ...record,
  id: `calendar-${record.school_code}-${record.academic_year}`,
  version: 1,
}))

export const publishedCalendarById = new Map(PUBLISHED_CALENDARS.map((record) => [record.id, record]))
