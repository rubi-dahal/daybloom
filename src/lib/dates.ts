import { addDays, differenceInCalendarDays, format, startOfWeek } from 'date-fns'
import type { DateKey, TimeHM } from '../types/models'

export const MINUTES_PER_DAY = 1440

/** Local `yyyy-MM-dd` for a Date. Never uses toISOString (which is UTC). */
export function toDateKey(date: Date = new Date()): DateKey {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Parses a DateKey as local midnight. */
export function fromDateKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function isDateKey(value: unknown): value is DateKey {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = fromDateKey(value)
  return toDateKey(date) === value
}

export function isTime(value: unknown): value is TimeHM {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function addDaysKey(key: DateKey, days: number): DateKey {
  return toDateKey(addDays(fromDateKey(key), days))
}

export function daysBetween(fromKey: DateKey, toKey: DateKey): number {
  return differenceInCalendarDays(fromDateKey(toKey), fromDateKey(fromKey))
}

export function weekdayOf(key: DateKey): number {
  return fromDateKey(key).getDay()
}

export function weekStartKey(key: DateKey, weekStartsOn: number): DateKey {
  return toDateKey(startOfWeek(fromDateKey(key), { weekStartsOn: weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6 }))
}

/** Inclusive list of date keys. */
export function dateRange(fromKey: DateKey, toKey: DateKey): DateKey[] {
  const days: DateKey[] = []
  let cursor = fromKey
  let guard = 0
  while (cursor <= toKey && guard < 4000) {
    days.push(cursor)
    cursor = addDaysKey(cursor, 1)
    guard += 1
  }
  return days
}

export function timeToMinutes(time: TimeHM): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function minutesToTime(minutes: number): TimeHM {
  const normalized = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  const hours = Math.floor(normalized / 60)
  const mins = normalized % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

export function snapTo(minutes: number, step = 5): number {
  return Math.round(minutes / step) * step
}

/** Length of a block in minutes. An end at or before the start crosses midnight. */
export function durationMinutes(startTime: TimeHM, endTime: TimeHM): number {
  const start = timeToMinutes(startTime)
  let end = timeToMinutes(endTime)
  if (end <= start) end += MINUTES_PER_DAY
  return end - start
}

/** True when part of the block lands on the next day (ending at 00:00 does not). */
export function crossesMidnight(startTime: TimeHM, endTime: TimeHM): boolean {
  return timeToMinutes(startTime) + durationMinutes(startTime, endTime) > MINUTES_PER_DAY
}

/**
 * Splits a block into same-day segments. `{ start: 1380, end: 1440 }` then
 * `{ start: 0, end: 60, nextDay: true }` for 23:00–01:00.
 */
export function daySegments(startTime: TimeHM, endTime: TimeHM): Array<{ start: number; end: number; nextDay: boolean }> {
  const start = timeToMinutes(startTime)
  const end = start + durationMinutes(startTime, endTime)
  if (end <= MINUTES_PER_DAY) return [{ start, end, nextDay: false }]
  return [
    { start, end: MINUTES_PER_DAY, nextDay: false },
    { start: 0, end: end - MINUTES_PER_DAY, nextDay: true },
  ]
}

export function timesOverlap(aStart: TimeHM, aEnd: TimeHM, bStart: TimeHM, bEnd: TimeHM): boolean {
  // Compare on a two-day line so a block crossing midnight also meets early blocks.
  const expand = (s: TimeHM, e: TimeHM) => {
    const start = timeToMinutes(s)
    const end = start + durationMinutes(s, e)
    return [{ start, end }, { start: start + MINUTES_PER_DAY, end: end + MINUTES_PER_DAY }, { start: start - MINUTES_PER_DAY, end: end - MINUTES_PER_DAY }]
  }
  const a = expand(aStart, aEnd)[0]
  return expand(bStart, bEnd).some((b) => a.start < b.end && b.start < a.end)
}

/** Whether `now` (minutes) falls in a window that may cross midnight. */
export function inWindow(nowMinutes: number, startTime: TimeHM, endTime: TimeHM): boolean {
  const start = timeToMinutes(startTime)
  const end = timeToMinutes(endTime)
  if (start === end) return false
  if (start < end) return nowMinutes >= start && nowMinutes < end
  return nowMinutes >= start || nowMinutes < end
}

export function formatTime(time: TimeHM, use12h = true): string {
  if (!use12h) return time
  const minutes = timeToMinutes(time)
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  const suffix = hours >= 12 ? 'pm' : 'am'
  const display = hours % 12 === 0 ? 12 : hours % 12
  return mins === 0 ? `${display}${suffix}` : `${display}:${String(mins).padStart(2, '0')}${suffix}`
}

export function formatDuration(minutes: number): string {
  const rounded = Math.round(minutes)
  if (rounded < 60) return `${rounded} min`
  const hours = Math.floor(rounded / 60)
  const mins = rounded % 60
  return mins === 0 ? `${hours} h` : `${hours} h ${mins} min`
}

export function formatDateLong(key: DateKey): string {
  return format(fromDateKey(key), 'EEEE, MMMM d')
}

export function formatDateShort(key: DateKey): string {
  return format(fromDateKey(key), 'MMM d')
}

export function nowMinutes(date: Date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes()
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Weekday indices in display order for the chosen week start. */
export function orderedWeekdays(weekStartsOn: number): number[] {
  return Array.from({ length: 7 }, (_, index) => (weekStartsOn + index) % 7)
}
