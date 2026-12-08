import type { Category, CheckIn, DateKey, Occurrence } from '../types/models'
import { dateRange, durationMinutes, timeToMinutes, weekdayOf, WEEKDAY_LONG } from './dates'
import { PRIORITY_WEIGHT, STATUS_VALUE, calculateDayScore, completedWeight, isTracked, scheduledWeight } from './dayScore'
import { sleepHours } from './planning'

export interface DayStat {
  date: DateKey
  tracked: boolean
  score: number | null
  scheduled: number
  completed: number
}

/** One row per date. Days where nothing was marked are "untracked" and left out of averages. */
export function dayStats(occurrences: Occurrence[], from: DateKey, to: DateKey): DayStat[] {
  const byDate = new Map<DateKey, Occurrence[]>()
  for (const occurrence of occurrences) {
    if (occurrence.date < from || occurrence.date > to || occurrence.cancelled) continue
    const list = byDate.get(occurrence.date) ?? []
    list.push(occurrence)
    byDate.set(occurrence.date, list)
  }
  return dateRange(from, to).map((date) => {
    const list = byDate.get(date) ?? []
    const tracked = isTracked(list)
    return { date, tracked, score: tracked ? calculateDayScore(list) : null, scheduled: scheduledWeight(list), completed: completedWeight(list) }
  })
}

export function trackedOccurrences(occurrences: Occurrence[], from: DateKey, to: DateKey): Occurrence[] {
  const tracked = new Set(dayStats(occurrences, from, to).filter((day) => day.tracked).map((day) => day.date))
  return occurrences.filter((occurrence) => tracked.has(occurrence.date) && !occurrence.cancelled)
}

/** Minutes actually spent: tracked focus time, else planned length × status. */
export function spentMinutes(occurrence: Occurrence): number {
  if (occurrence.actualMinutes && occurrence.actualMinutes > 0) return occurrence.actualMinutes
  return durationMinutes(occurrence.startTime, occurrence.endTime) * STATUS_VALUE[occurrence.status]
}

export interface CategoryTime {
  categoryId: string
  name: string
  planned: number
  actual: number
}

export function timeByCategory(occurrences: Occurrence[], categories: Category[]): CategoryTime[] {
  const names = new Map(categories.map((category) => [category.id, category.name]))
  const rows = new Map<string, CategoryTime>()
  for (const occurrence of occurrences) {
    const row = rows.get(occurrence.categoryId) ?? { categoryId: occurrence.categoryId, name: names.get(occurrence.categoryId) ?? 'Removed category', planned: 0, actual: 0 }
    row.planned += durationMinutes(occurrence.startTime, occurrence.endTime)
    row.actual += spentMinutes(occurrence)
    rows.set(occurrence.categoryId, row)
  }
  return [...rows.values()].map((row) => ({ ...row, planned: Math.round(row.planned), actual: Math.round(row.actual) })).sort((a, b) => b.actual - a.actual)
}

export interface RateBucket {
  key: number
  label: string
  rate: number
  samples: number
}

/** Completion rate (weighted by priority) per weekday, over tracked days. */
export function weekdayRates(occurrences: Occurrence[]): RateBucket[] {
  const buckets = Array.from({ length: 7 }, (_, day) => ({ key: day, label: WEEKDAY_LONG[day], done: 0, total: 0, days: new Set<string>() }))
  for (const occurrence of occurrences) {
    const bucket = buckets[weekdayOf(occurrence.date)]
    bucket.total += PRIORITY_WEIGHT[occurrence.priority]
    bucket.done += PRIORITY_WEIGHT[occurrence.priority] * STATUS_VALUE[occurrence.status]
    bucket.days.add(occurrence.date)
  }
  return buckets.map((bucket) => ({ key: bucket.key, label: bucket.label, rate: bucket.total ? bucket.done / bucket.total : 0, samples: bucket.days.size }))
}

/** Completion rate per start hour, over tracked days. */
export function hourRates(occurrences: Occurrence[]): RateBucket[] {
  const buckets = new Map<number, { done: number; total: number; samples: number }>()
  for (const occurrence of occurrences) {
    const hour = Math.floor(timeToMinutes(occurrence.startTime) / 60)
    const bucket = buckets.get(hour) ?? { done: 0, total: 0, samples: 0 }
    bucket.total += 1
    bucket.done += STATUS_VALUE[occurrence.status]
    bucket.samples += 1
    buckets.set(hour, bucket)
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([hour, bucket]) => ({ key: hour, label: hourLabel(hour), rate: bucket.done / bucket.total, samples: bucket.samples }))
}

export function hourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'pm' : 'am'
  return `${hour % 12 === 0 ? 12 : hour % 12}${suffix}`
}

export const MIN_DAY_SAMPLES = 2
export const MIN_HOUR_SAMPLES = 5

/** Best and worst bucket among those with enough samples, or null with how much more is needed. */
export function bestAndWorst(buckets: RateBucket[], minSamples: number): { best: RateBucket; worst: RateBucket } | { needed: number } {
  const usable = buckets.filter((bucket) => bucket.samples >= minSamples)
  if (usable.length < 2) {
    const closest = [...buckets].sort((a, b) => b.samples - a.samples)
    const needed = closest.length >= 2 ? Math.max(1, minSamples - closest[1].samples) : minSamples
    return { needed }
  }
  const sorted = [...usable].sort((a, b) => b.rate - a.rate)
  return { best: sorted[0], worst: sorted[sorted.length - 1] }
}

export interface SleepRow {
  date: DateKey
  hours: number
  /** Bedtime as minutes after 18:00, so times after midnight stay in order. */
  bedtime: number | null
}

export function sleepRows(checkIns: CheckIn[], from: DateKey, to: DateKey): SleepRow[] {
  return checkIns
    .filter((entry) => entry.date >= from && entry.date <= to)
    .map((entry) => {
      const hours = sleepHours(entry.sleepTime, entry.wakeTime)
      if (hours === null) return null
      const bed = entry.sleepTime ? (timeToMinutes(entry.sleepTime) - 18 * 60 + 1440) % 1440 : null
      return { date: entry.date, hours: Math.round(hours * 10) / 10, bedtime: bed }
    })
    .filter((row): row is SleepRow => row !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1))
}

export interface Pattern {
  id: string
  text: string
  /** Sample sizes behind the comparison. */
  detail: string
}

export const MIN_PATTERN_GROUP = 3

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/**
 * Mood and energy compared with sleep and completion. Worded as patterns,
 * never causes, and only when each side has enough days.
 */
export function moodPatterns(checkIns: CheckIn[], stats: DayStat[]): { patterns: Pattern[]; needed: number } {
  const scoreByDate = new Map(stats.filter((day) => day.tracked && day.score !== null).map((day) => [day.date, day.score!]))
  const patterns: Pattern[] = []
  let needed = 0

  const compare = (id: string, metric: 'mood' | 'energy', label: string, split: (entry: CheckIn) => boolean | null, highText: string, lowText: string) => {
    const rows = checkIns.filter((entry) => entry[metric] !== undefined && split(entry) !== null)
    const high = rows.filter((entry) => split(entry)).map((entry) => entry[metric]!)
    const low = rows.filter((entry) => split(entry) === false).map((entry) => entry[metric]!)
    if (high.length < MIN_PATTERN_GROUP || low.length < MIN_PATTERN_GROUP) {
      needed = Math.max(needed, MIN_PATTERN_GROUP - Math.min(high.length, low.length))
      return
    }
    const a = average(high)
    const b = average(low)
    if (Math.abs(a - b) < 0.3) {
      patterns.push({ id, text: `Your ${label} looks about the same ${highText} and ${lowText} (${a.toFixed(1)} vs ${b.toFixed(1)}).`, detail: `${high.length} and ${low.length} days` })
      return
    }
    patterns.push({
      id,
      text: `${highText[0].toUpperCase()}${highText.slice(1)}, your ${label} has tended to be ${a > b ? 'higher' : 'lower'}: ${a.toFixed(1)} on average, compared with ${b.toFixed(1)} ${lowText}.`,
      detail: `${high.length} and ${low.length} days · a pattern, not a cause`,
    })
  }

  const slept7 = (entry: CheckIn) => {
    const hours = sleepHours(entry.sleepTime, entry.wakeTime)
    return hours === null ? null : hours >= 7
  }
  const goodDay = (entry: CheckIn) => {
    const score = scoreByDate.get(entry.date)
    return score === undefined ? null : score >= 70
  }
  compare('mood-sleep', 'mood', 'mood', slept7, 'after 7+ hours of sleep', 'after shorter nights')
  compare('energy-sleep', 'energy', 'energy', slept7, 'after 7+ hours of sleep', 'after shorter nights')
  compare('mood-completion', 'mood', 'evening mood', goodDay, 'on days you finished 70% or more', 'on lighter days')
  compare('energy-completion', 'energy', 'morning energy', goodDay, 'on days you went on to finish 70% or more', 'on days you finished less')
  return { patterns, needed }
}
