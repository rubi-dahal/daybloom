import { differenceInCalendarDays, parseISO } from 'date-fns'

export interface RepeatRule {
  repeatRule: 'daily' | 'weekdays' | 'interval'
  weekdays?: number[]
  intervalDays?: number
  startDate: string
  endDate?: string
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function repeatMatchesDate(rule: RepeatRule, dateKey: string): boolean {
  const date = parseISO(dateKey)
  const start = parseISO(rule.startDate)
  if (date < start) return false
  if (rule.endDate && date > parseISO(rule.endDate)) return false

  if (rule.repeatRule === 'weekdays') {
    return (rule.weekdays ?? []).includes(date.getDay())
  }

  if (rule.repeatRule === 'interval') {
    const interval = Math.max(1, rule.intervalDays ?? 1)
    return differenceInCalendarDays(date, start) % interval === 0
  }

  return true
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function midnightSegments(startTime: string, endTime: string): Array<{ start: number; end: number }> {
  const start = timeToMinutes(startTime)
  let end = timeToMinutes(endTime)
  if (end <= start) end += 24 * 60
  return end <= 24 * 60
    ? [{ start, end }]
    : [{ start, end: 24 * 60 }, { start: 0, end: end - 24 * 60 }]
}

export function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const aSegments = midnightSegments(aStart, aEnd)
  const bSegments = midnightSegments(bStart, bEnd)
  return aSegments.some((a) => bSegments.some((b) => a.start < b.end && b.start < a.end))
}
