import { useEffect, useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/database'
import { syncDate } from '../db/actions'
import { addDaysKey, nowMinutes } from '../lib/dates'
import { computeSuggestions, visibleSuggestions, type Learning, type Suggestion } from '../lib/suggestions'
import { useAppStore } from '../store/appStore'
import { useTodayKey } from './useData'

/** Suggestions for today, recalculated whenever the data changes. */
export function useSuggestions(): { suggestions: Suggestion[]; learning: Learning[]; loading: boolean } {
  const today = useTodayKey()
  const settings = useAppStore((state) => state.settings)

  useEffect(() => {
    void syncDate(addDaysKey(today, -1)).then(() => syncDate(today)).then(() => syncDate(addDaysKey(today, 1)))
  }, [today])

  const data = useLiveQuery(async () => {
    const from = addDaysKey(today, -42)
    const [items, occurrences, goals, sessions, categories] = await Promise.all([
      db.routineItems.toArray(),
      db.occurrences.where('date').between(from, addDaysKey(today, 1), true, true).toArray(),
      db.goals.toArray(),
      db.focusSessions.where('date').aboveOrEqual(from).toArray(),
      db.categories.toArray(),
    ])
    return { items, occurrences, goals, sessions, categories }
  }, [today])

  return useMemo(() => {
    if (!data) return { suggestions: [], learning: [], loading: true }
    const result = computeSuggestions({
      today, nowMinutes: nowMinutes(), ...data,
      wakeTime: settings.wakeTime, sleepTime: settings.sleepTime, weekStartsOn: settings.weekStartsOn,
    })
    return { suggestions: visibleSuggestions(result.suggestions, settings.dismissedSuggestions, today), learning: result.learning, loading: false }
  }, [data, today, settings.wakeTime, settings.sleepTime, settings.weekStartsOn, settings.dismissedSuggestions])
}
