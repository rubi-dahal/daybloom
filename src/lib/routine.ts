import type { DateKey, DayAssignment, DayType, Occurrence, RepeatRule, RoutineItem } from '../types/models'
import { daySegments, daysBetween, durationMinutes, timeToMinutes, timesOverlap, weekdayOf } from './dates'

export function repeatMatchesDate(rule: RepeatRule, date: DateKey): boolean {
  if (date < rule.startDate) return false
  if (rule.endDate && date > rule.endDate) return false
  switch (rule.kind) {
    case 'once':
      return date === rule.startDate
    case 'weekdays':
      return (rule.weekdays ?? []).includes(weekdayOf(date))
    case 'interval': {
      const interval = Math.max(1, Math.floor(rule.intervalDays ?? 1))
      return daysBetween(rule.startDate, date) % interval === 0
    }
    case 'daily':
    default:
      return true
  }
}

export function describeRepeat(rule: RepeatRule): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  switch (rule.kind) {
    case 'once':
      return 'One time'
    case 'weekdays': {
      const days = [...(rule.weekdays ?? [])].sort()
      if (days.length === 7) return 'Every day'
      if (days.join() === '1,2,3,4,5') return 'Weekdays'
      if (days.join() === '0,6') return 'Weekends'
      return days.map((day) => names[day]).join(', ') || 'No days chosen'
    }
    case 'interval':
      return (rule.intervalDays ?? 1) <= 1 ? 'Every day' : `Every ${rule.intervalDays} days`
    default:
      return 'Every day'
  }
}

/** The day type for a date: explicit assignment first, then weekday default. */
export function resolveDayTypeId(date: DateKey, dayTypes: DayType[], assignments: DayAssignment[]): string | null {
  const assignment = assignments.find((item) => item.date === date)
  if (assignment) return assignment.dayTypeId
  const weekday = weekdayOf(date)
  const sorted = [...dayTypes].sort((a, b) => a.order - b.order)
  return sorted.find((type) => type.defaultWeekdays.includes(weekday))?.id ?? null
}

export function itemAppliesOn(item: RoutineItem, date: DateKey, dayTypeId: string | null): boolean {
  if (!repeatMatchesDate(item.repeat, date)) return false
  if (item.dayTypeIds.length === 0) return true
  return dayTypeId !== null && item.dayTypeIds.includes(dayTypeId)
}

export function occurrenceId(routineItemId: string, date: DateKey): string {
  return `${routineItemId}@${date}`
}

export function buildOccurrence(item: RoutineItem, date: DateKey): Occurrence {
  return {
    id: occurrenceId(item.id, date),
    date,
    routineItemId: item.id,
    title: item.title,
    startTime: item.startTime,
    endTime: item.endTime,
    categoryId: item.categoryId,
    priority: item.priority,
    goalId: item.goalId,
    reminderMinutes: item.reminderMinutes ?? null,
    notes: item.notes,
    status: 'planned',
  }
}

/** Copies the series fields onto an untouched occurrence. */
export function refreshFromItem(occurrence: Occurrence, item: RoutineItem): Occurrence {
  return {
    ...occurrence,
    title: item.title,
    startTime: item.startTime,
    endTime: item.endTime,
    categoryId: item.categoryId,
    priority: item.priority,
    goalId: item.goalId,
    reminderMinutes: item.reminderMinutes ?? null,
    notes: item.notes,
  }
}

function sameSeriesFields(occurrence: Occurrence, item: RoutineItem): boolean {
  return occurrence.title === item.title
    && occurrence.startTime === item.startTime
    && occurrence.endTime === item.endTime
    && occurrence.categoryId === item.categoryId
    && occurrence.priority === item.priority
    && occurrence.goalId === item.goalId
    && (occurrence.reminderMinutes ?? null) === (item.reminderMinutes ?? null)
    && occurrence.notes === item.notes
}

export interface SyncPlan {
  put: Occurrence[]
  remove: string[]
}

/**
 * Works out which occurrences to create, refresh or remove for a date.
 * Past dates are history: only missing records are added there, nothing is
 * changed. From today on, untouched planned records follow their series.
 */
export function planOccurrenceSync(params: {
  date: DateKey
  today: DateKey
  items: RoutineItem[]
  existing: Occurrence[]
  dayTypeId: string | null
}): SyncPlan {
  const { date, today, items, existing, dayTypeId } = params
  const isPast = date < today
  const byId = new Map(existing.map((occurrence) => [occurrence.id, occurrence]))
  const put: Occurrence[] = []
  const remove: string[] = []
  const applying = new Set<string>()

  for (const item of items) {
    if (!itemAppliesOn(item, date, dayTypeId)) continue
    const id = occurrenceId(item.id, date)
    applying.add(id)
    const current = byId.get(id)
    if (!current) {
      put.push(buildOccurrence(item, date))
    } else if (!isPast && current.status === 'planned' && !current.detached && !current.cancelled && !sameSeriesFields(current, item)) {
      put.push(refreshFromItem(current, item))
    }
  }

  if (!isPast) {
    for (const occurrence of existing) {
      if (!occurrence.routineItemId) continue
      if (applying.has(occurrence.id)) continue
      if (occurrence.status === 'planned' && !occurrence.detached && !occurrence.cancelled) remove.push(occurrence.id)
    }
  }
  return { put, remove }
}

export function sortByStart<T extends { startTime: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.startTime.localeCompare(b.startTime))
}

/** Pairs of overlapping items, compared on the same day. */
export function findOverlaps<T extends { id: string; startTime: string; endTime: string }>(items: T[]): Set<string> {
  const ids = new Set<string>()
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      if (timesOverlap(items[i].startTime, items[i].endTime, items[j].startTime, items[j].endTime)) {
        ids.add(items[i].id)
        ids.add(items[j].id)
      }
    }
  }
  return ids
}

export interface TimelineSegment<T> {
  item: T
  start: number
  end: number
  /** True for the early-morning part of a block that began the night before. */
  continued: boolean
  /** True when the block carries on past midnight. */
  continues: boolean
  lane: number
  lanes: number
}

/**
 * Lays out a day's blocks from 00:00 to 24:00, including the tail of blocks
 * that started the previous evening, with side-by-side lanes for overlaps.
 */
export function layoutDay<T extends { id: string; startTime: string; endTime: string }>(today: T[], previousDay: T[]): Array<TimelineSegment<T>> {
  const segments: Array<Omit<TimelineSegment<T>, 'lane' | 'lanes'>> = []
  for (const item of previousDay) {
    const parts = daySegments(item.startTime, item.endTime)
    const tail = parts.find((part) => part.nextDay)
    if (tail && tail.end > 0) segments.push({ item, start: tail.start, end: tail.end, continued: true, continues: false })
  }
  for (const item of today) {
    const parts = daySegments(item.startTime, item.endTime)
    const head = parts[0]
    segments.push({ item, start: head.start, end: head.end, continued: false, continues: parts.length > 1 })
  }
  segments.sort((a, b) => a.start - b.start || b.end - a.end)

  const result: Array<TimelineSegment<T>> = []
  let cluster: Array<TimelineSegment<T>> = []
  let clusterEnd = -1
  const flush = () => {
    const lanes = cluster.reduce((max, segment) => Math.max(max, segment.lane + 1), 1)
    for (const segment of cluster) segment.lanes = lanes
    result.push(...cluster)
    cluster = []
  }
  for (const segment of segments) {
    if (segment.start >= clusterEnd && cluster.length) flush()
    const used = new Set(cluster.filter((other) => other.end > segment.start).map((other) => other.lane))
    let lane = 0
    while (used.has(lane)) lane += 1
    cluster.push({ ...segment, lane, lanes: 1 })
    clusterEnd = Math.max(clusterEnd, segment.end)
  }
  if (cluster.length) flush()
  return result
}

/** Free gaps of at least `minMinutes` between wake and sleep. */
export function findFreeGaps(
  blocks: Array<{ start: number; end: number }>,
  wakeTime: string,
  sleepTime: string,
  minMinutes = 30,
): Array<{ start: number; end: number }> {
  const dayStart = timeToMinutes(wakeTime)
  let dayEnd = timeToMinutes(sleepTime)
  if (dayEnd <= dayStart) dayEnd = 1440
  const sorted = [...blocks].sort((a, b) => a.start - b.start)
  const gaps: Array<{ start: number; end: number }> = []
  let cursor = dayStart
  for (const block of sorted) {
    if (block.end <= cursor) continue
    if (block.start > cursor) gaps.push({ start: cursor, end: Math.min(block.start, dayEnd) })
    cursor = Math.max(cursor, block.end)
    if (cursor >= dayEnd) break
  }
  if (cursor < dayEnd) gaps.push({ start: cursor, end: dayEnd })
  return gaps.filter((gap) => gap.end - gap.start >= minMinutes)
}

export function plannedMinutes(occurrence: { startTime: string; endTime: string }): number {
  return durationMinutes(occurrence.startTime, occurrence.endTime)
}
