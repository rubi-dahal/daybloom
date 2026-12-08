import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/database'
import { syncDate } from '../db/actions'
import { addDaysKey, toDateKey } from '../lib/dates'
import { resolveDayTypeId, sortByStart } from '../lib/routine'
import type { Category, DateKey, Occurrence } from '../types/models'

/** Current time, refreshed every `intervalMs` and when the tab becomes visible. */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, intervalMs)
    const onVisible = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}

/** Today's DateKey; rolls over at local midnight. */
export function useTodayKey(): DateKey {
  const now = useNow(30_000)
  return toDateKey(now)
}

export function useCategories(): Category[] {
  return useLiveQuery(() => db.categories.orderBy('order').toArray(), [], [] as Category[])
}

export function useCategoryMap(): Map<string, Category> {
  const categories = useCategories()
  return new Map(categories.map((category) => [category.id, category]))
}

/**
 * Occurrences for a date (and the evening before, for blocks crossing
 * midnight). Keeps the stored records in step with the routine.
 */
export function useDayOccurrences(date: DateKey): { today: Occurrence[]; previous: Occurrence[]; cancelled: Occurrence[]; loading: boolean } {
  const todayKey = useTodayKey()
  const previousDate = addDaysKey(date, -1)
  const routineVersion = useLiveQuery(async () => {
    const [items, types, assignments] = await Promise.all([
      db.routineItems.toArray(),
      db.dayTypes.toArray(),
      db.dayAssignments.where('date').anyOf([date, previousDate]).toArray(),
    ])
    return JSON.stringify([items.map((item) => [item.id, item.updatedAt]), types, assignments])
  }, [date, previousDate])

  useEffect(() => {
    if (routineVersion === undefined) return
    void syncDate(previousDate, todayKey).then(() => syncDate(date, todayKey))
  }, [routineVersion, date, previousDate, todayKey])

  const result = useLiveQuery(async () => {
    const rows = await db.occurrences.where('date').anyOf([date, previousDate]).toArray()
    return rows
  }, [date, previousDate])

  const rows = result ?? []
  return {
    today: sortByStart(rows.filter((row) => row.date === date && !row.cancelled)),
    previous: sortByStart(rows.filter((row) => row.date === previousDate && !row.cancelled)),
    cancelled: rows.filter((row) => row.date === date && row.cancelled),
    loading: result === undefined,
  }
}

export function useDayTypeFor(date: DateKey): string | null | undefined {
  return useLiveQuery(async () => {
    const [types, assignments] = await Promise.all([db.dayTypes.toArray(), db.dayAssignments.where('date').equals(date).toArray()])
    return resolveDayTypeId(date, types, assignments)
  }, [date])
}
