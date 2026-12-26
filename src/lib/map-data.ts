// Public map reads are independent: a failed dataset must not discard the others.
import { connection } from 'next/server'
import { getDataMode, getStore } from './data-source'
import { PUBLISHED_CALENDARS } from './published-calendars'

async function readList<T>(name: string, read: () => Promise<T[]>) {
  try {
    return { rows: await read(), available: true }
  } catch (error) {
    console.error(`[map] ${name} unavailable`, error)
    return { rows: [] as T[], available: false }
  }
}

export function readMapSchools() {
  return readList('schools', () => getStore().listSchools())
}

export async function readCollegeMap() {
  const store = getStore()
  const [calendars, festivals] = await Promise.all([
    readList('college_holidays', () => store.listCollegeHolidays()),
    readList('holidays', () => store.listHolidays()),
  ])
  const holidays = [...calendars.rows]
  if (getDataMode() === 'supabase') {
    const keys = new Set(holidays.map((row) => row.university_name + '/' + row.academic_year))
    for (const row of PUBLISHED_CALENDARS) {
      if (!keys.has(row.university_name + '/' + row.academic_year)) holidays.push(row)
    }
  }
  return {
    holidays,
    festivals: festivals.rows,
    calendarsAvailable: calendars.available,
    festivalsAvailable: festivals.available,
  }
}

// Online pages start with the versioned snapshot. Mock pages read the process
// store so that local submissions and rollbacks remain visible on navigation.
export async function initialCollegeMap() {
  if (getDataMode() === 'mock') {
    // Only the in-process demo store needs request-time rendering. Production
    // sends prebuilt public HTML and fetches current data in the browser.
    await connection()
    return readCollegeMap()
  }
  return {
    holidays: PUBLISHED_CALENDARS,
    festivals: [],
    calendarsAvailable: false,
    festivalsAvailable: false,
  }
}
