import { toDateKey } from './dates'

const FIRED_KEY = 'daybloom-reminders-fired'
const SNOOZE_KEY = 'daybloom-reminders-snoozed'

interface FiredStore {
  date: string
  keys: string[]
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** Keys already shown today. Resets each day. */
export function getFired(): Set<string> {
  const store = read<FiredStore>(FIRED_KEY, { date: toDateKey(), keys: [] })
  return new Set(store.date === toDateKey() ? store.keys : [])
}

export function markFired(key: string): void {
  const keys = getFired()
  keys.add(key)
  localStorage.setItem(FIRED_KEY, JSON.stringify({ date: toDateKey(), keys: [...keys] }))
  const snoozed = getSnoozed()
  if (key in snoozed) {
    delete snoozed[key]
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozed))
  }
}

export function getSnoozed(): Record<string, number> {
  const snoozed = read<Record<string, number>>(SNOOZE_KEY, {})
  const dayAgo = Date.now() - 86_400_000
  return Object.fromEntries(Object.entries(snoozed).filter(([, until]) => until > dayAgo))
}

export function snoozeReminder(key: string, minutes: number): void {
  const snoozed = getSnoozed()
  snoozed[key] = Date.now() + minutes * 60_000
  localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozed))
}
