import type { Category, DateKey, FocusSession, Goal, Occurrence, RoutineItem } from '../types/models'
import { addDaysKey, daySegments, durationMinutes, formatDuration, formatTime, minutesToTime, snapTo, timeToMinutes, timesOverlap } from './dates'
import { STATUS_VALUE, completedWeight, isTracked, scheduledWeight } from './dayScore'
import { findFreeGaps } from './routine'
import { goalWeekProgress } from './planning'

export type SuggestionAction =
  | { type: 'moveItem'; itemId: string; startTime: string; endTime: string }
  | { type: 'resizeItem'; itemId: string; endTime: string }
  | { type: 'moveOccurrences'; occurrenceIds: string[]; toDate: DateKey }
  | { type: 'setSleep'; sleepTime: string; itemId?: string }
  | { type: 'splitItem'; itemId: string; firstEnd: string; breakEnd: string; categoryId: string }
  | { type: 'addGoalBlock'; goalId: string; title: string; date: DateKey; startTime: string; endTime: string; categoryId: string }

export interface Suggestion {
  id: string
  rule: RuleId
  title: string
  /** Why this is suggested, in plain words, with the numbers behind it. */
  why: string
  applyLabel: string
  action: SuggestionAction
}

export interface Learning {
  rule: RuleId
  message: string
}

export type RuleId = 'skipped' | 'duration' | 'overplanned' | 'sleep' | 'break' | 'goal'

export interface SuggestionInput {
  today: DateKey
  nowMinutes: number
  items: RoutineItem[]
  /** Past occurrences (a few weeks) plus today and tomorrow. */
  occurrences: Occurrence[]
  goals: Goal[]
  sessions: FocusSession[]
  categories: Category[]
  wakeTime: string
  sleepTime: string
  weekStartsOn: number
}

export const MIN_TRACKED_DAYS_FOR_TIMES = 14
export const MIN_TRACKED_DAYS_FOR_LOAD = 7
export const MIN_DURATION_ENTRIES = 5
export const MIN_HOUR_SAMPLES = 5
export const LONG_STUDY_MINUTES = 90

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function trackedDates(occurrences: Occurrence[], today: DateKey): Set<DateKey> {
  const byDate = new Map<DateKey, Occurrence[]>()
  for (const occurrence of occurrences) {
    if (occurrence.date >= today || occurrence.cancelled) continue
    byDate.set(occurrence.date, [...(byDate.get(occurrence.date) ?? []), occurrence])
  }
  return new Set([...byDate.entries()].filter(([, list]) => isTracked(list)).map(([date]) => date))
}

function sharesDays(a: RoutineItem, b: RoutineItem): boolean {
  if (a.dayTypeIds.length && b.dayTypeIds.length && !a.dayTypeIds.some((id) => b.dayTypeIds.includes(id))) return false
  if (a.repeat.kind === 'weekdays' && b.repeat.kind === 'weekdays') {
    return (a.repeat.weekdays ?? []).some((day) => (b.repeat.weekdays ?? []).includes(day))
  }
  return true
}

function median(values: number[]): number {
  const sorted = [...values].sort((x, y) => x - y)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Rule-based suggestions, calculated on the device. Each rule needs a
 * minimum amount of data; below it, the rule reports how much more it needs
 * instead of guessing.
 */
export function computeSuggestions(input: SuggestionInput): { suggestions: Suggestion[]; learning: Learning[] } {
  const suggestions: Suggestion[] = []
  const learning: Learning[] = []
  const { today, items, occurrences } = input
  const tracked = trackedDates(occurrences, today)
  const past = occurrences.filter((occurrence) => tracked.has(occurrence.date) && !occurrence.cancelled)
  const studyIds = new Set(input.categories.filter((category) => /study/i.test(category.name)).map((category) => category.id))

  // 1. Skipped 3+ times in its last 7 scheduled days: move to a better hour.
  const hourStats = new Map<number, { value: number; count: number }>()
  for (const occurrence of past) {
    const hour = Math.floor(timeToMinutes(occurrence.startTime) / 60)
    const stat = hourStats.get(hour) ?? { value: 0, count: 0 }
    stat.value += STATUS_VALUE[occurrence.status]
    stat.count += 1
    hourStats.set(hour, stat)
  }
  const rate = (hour: number) => {
    const stat = hourStats.get(hour)
    return stat && stat.count >= MIN_HOUR_SAMPLES ? stat.value / stat.count : null
  }
  for (const item of items) {
    if (item.repeat.kind === 'once') continue
    const history = occurrences
      .filter((occurrence) => occurrence.routineItemId === item.id && occurrence.date < today && !occurrence.cancelled)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 7)
    const skipped = history.filter((occurrence) => occurrence.status === 'skipped').length
    if (skipped < 3) continue
    if (tracked.size < MIN_TRACKED_DAYS_FOR_TIMES) {
      learning.push({ rule: 'skipped', message: `“${item.title}” was skipped ${skipped} of its last ${history.length} days. Finding a better time needs ${plural(MIN_TRACKED_DAYS_FOR_TIMES - tracked.size, 'more tracked day')}.` })
      continue
    }
    const length = durationMinutes(item.startTime, item.endTime)
    const currentHour = Math.floor(timeToMinutes(item.startTime) / 60)
    const currentRate = rate(currentHour) ?? 0
    const wake = timeToMinutes(input.wakeTime)
    const candidates = [...hourStats.keys()]
      .filter((hour) => hour !== currentHour && (rate(hour) ?? -1) >= currentRate + 0.15)
      .filter((hour) => hour * 60 >= wake && hour * 60 + length <= 1440)
      .filter((hour) => {
        const start = minutesToTime(hour * 60)
        const end = minutesToTime(hour * 60 + length)
        return !items.some((other) => other.id !== item.id && sharesDays(item, other) && timesOverlap(start, end, other.startTime, other.endTime))
      })
      .sort((a, b) => (rate(b) ?? 0) - (rate(a) ?? 0))
    if (candidates.length === 0) {
      if ([...hourStats.values()].filter((stat) => stat.count >= MIN_HOUR_SAMPLES).length < 2) {
        learning.push({ rule: 'skipped', message: `“${item.title}” is often skipped. Comparing times of day needs at least ${MIN_HOUR_SAMPLES} tracked blocks in more than one hour.` })
      }
      continue
    }
    const hour = candidates[0]
    const startTime = minutesToTime(hour * 60)
    suggestions.push({
      id: `skipped:${item.id}:${startTime}`,
      rule: 'skipped',
      title: `Move “${item.title}” to ${formatTime(startTime)}`,
      why: `Skipped ${skipped} of its last ${history.length} scheduled days. You finish ${Math.round((rate(hour) ?? 0) * 100)}% of blocks that start around ${formatTime(startTime)}, compared with ${Math.round(currentRate * 100)}% around ${formatTime(item.startTime)}, and that time is free.`,
      applyLabel: 'Move it',
      action: { type: 'moveItem', itemId: item.id, startTime, endTime: minutesToTime(hour * 60 + length) },
    })
  }

  // 2. Actual differs from planned by more than 25% across 5+ entries: change the length.
  for (const item of items) {
    const entries = occurrences.filter((occurrence) => occurrence.routineItemId === item.id && occurrence.date <= today && (occurrence.actualMinutes ?? 0) > 0).slice(-20)
    if (entries.length === 0) continue
    if (entries.length < MIN_DURATION_ENTRIES) {
      learning.push({ rule: 'duration', message: `“${item.title}”: ${plural(MIN_DURATION_ENTRIES - entries.length, 'more timed session')} needed to compare planned and actual time.` })
      continue
    }
    const planned = durationMinutes(item.startTime, item.endTime)
    const average = entries.reduce((sum, occurrence) => sum + (occurrence.actualMinutes ?? 0), 0) / entries.length
    const difference = (average - planned) / planned
    if (Math.abs(difference) <= 0.25) continue
    const newLength = Math.max(10, snapTo(average, 5))
    const endTime = minutesToTime(timeToMinutes(item.startTime) + newLength)
    suggestions.push({
      id: `duration:${item.id}:${newLength}`,
      rule: 'duration',
      title: `${newLength > planned ? 'Lengthen' : 'Shorten'} “${item.title}” to ${formatDuration(newLength)}`,
      why: `Across ${entries.length} timed sessions it took ${formatDuration(average)} on average, ${Math.round(Math.abs(difference) * 100)}% ${difference > 0 ? 'more' : 'less'} than the ${formatDuration(planned)} planned.`,
      applyLabel: 'Change length',
      action: { type: 'resizeItem', itemId: item.id, endTime },
    })
  }

  // 3. A day planned beyond your usual completion: move low-priority items.
  const trackedStats = [...tracked].map((date) => {
    const list = past.filter((occurrence) => occurrence.date === date)
    return { scheduled: scheduledWeight(list), completed: completedWeight(list) }
  })
  if (tracked.size < MIN_TRACKED_DAYS_FOR_LOAD) {
    learning.push({ rule: 'overplanned', message: `Spotting overfull days needs ${plural(MIN_TRACKED_DAYS_FOR_LOAD - tracked.size, 'more tracked day')} to learn your usual load.` })
  } else {
    const usual = median(trackedStats.map((stat) => stat.completed))
    const todays = occurrences.filter((occurrence) => occurrence.date === today && !occurrence.cancelled)
    const planned = scheduledWeight(todays)
    const movable = todays.filter((occurrence) => occurrence.priority === 'low' && occurrence.status === 'planned' && timeToMinutes(occurrence.startTime) > input.nowMinutes)
    if (usual > 0 && planned > usual * 1.2 && movable.length) {
      suggestions.push({
        id: `overplanned:${today}:${movable.map((occurrence) => occurrence.id).sort().join(',')}`,
        rule: 'overplanned',
        title: `Move ${plural(movable.length, 'low-priority block')} to tomorrow`,
        why: `Today holds ${planned} points of planned work. On a typical tracked day you complete about ${Math.round(usual)}. Moving ${movable.map((occurrence) => `“${occurrence.title}”`).join(', ')} keeps today realistic.`,
        applyLabel: 'Move to tomorrow',
        action: { type: 'moveOccurrences', occurrenceIds: movable.map((occurrence) => occurrence.id), toDate: addDaysKey(today, 1) },
      })
    }
  }

  // 4. Less than 7 hours planned for sleep.
  const sleepItem = items.find((item) => /sleep|bed/i.test(item.title) && durationMinutes(item.startTime, item.endTime) >= 180)
  const sleepStart = sleepItem?.startTime ?? input.sleepTime
  const sleepEnd = sleepItem?.endTime ?? input.wakeTime
  const sleepMinutes = durationMinutes(sleepStart, sleepEnd)
  if (sleepMinutes < 420) {
    const newStart = minutesToTime(snapTo(timeToMinutes(sleepEnd) - 420, 15))
    suggestions.push({
      id: `sleep:${sleepStart}-${sleepEnd}`,
      rule: 'sleep',
      title: `Plan 7 hours of sleep: lights out at ${formatTime(newStart)}`,
      why: `${sleepItem ? `“${sleepItem.title}”` : 'Your sleep and wake times'} give ${formatDuration(sleepMinutes)} of sleep (${formatTime(sleepStart)} to ${formatTime(sleepEnd)}), under 7 hours.`,
      applyLabel: 'Adjust sleep time',
      action: { type: 'setSleep', sleepTime: newStart, itemId: sleepItem?.id },
    })
  }

  // 5. Long study blocks without a break: add one.
  for (const item of items) {
    if (!studyIds.has(item.categoryId)) continue
    const length = durationMinutes(item.startTime, item.endTime)
    if (length <= LONG_STUDY_MINUTES) continue
    const start = timeToMinutes(item.startTime)
    const half = snapTo((length - 10) / 2, 5)
    const restCategory = input.categories.find((category) => /rest|break/i.test(category.name))?.id ?? item.categoryId
    suggestions.push({
      id: `break:${item.id}:${item.startTime}-${item.endTime}`,
      rule: 'break',
      title: `Add a 10-minute break to “${item.title}”`,
      why: `It runs ${formatDuration(length)} without a pause. A short break around ${formatTime(minutesToTime(start + half))} splits it into two focused halves.`,
      applyLabel: 'Add break',
      action: { type: 'splitItem', itemId: item.id, firstEnd: minutesToTime(start + half), breakEnd: minutesToTime(start + half + 10), categoryId: restCategory },
    })
  }

  // 6. Goal behind its weekly target: offer a free slot.
  for (const goal of input.goals) {
    if (goal.archived || goal.weeklyTargetHours <= 0) continue
    const week = goalWeekProgress(goal, occurrences, input.sessions, today, input.weekStartsOn)
    if (!week.behind) continue
    const slot = firstFreeSlot(input)
    if (!slot) continue
    const shortBy = Math.max(0, week.target - week.done)
    const minutes = Math.min(60, slot.end - slot.start, Math.max(30, snapTo(shortBy * 60, 15)))
    const startTime = minutesToTime(slot.start)
    suggestions.push({
      id: `goal:${goal.id}:${slot.date}:${startTime}`,
      rule: 'goal',
      title: `Give “${goal.title}” ${formatDuration(minutes)} ${slot.date === today ? 'today' : 'tomorrow'} at ${formatTime(startTime)}`,
      why: `${week.done.toFixed(1)} of ${week.target} weekly hours so far; an even pace would be ${week.expectedByNow.toFixed(1)} by now. ${formatTime(startTime)} is free.`,
      applyLabel: 'Add block',
      action: { type: 'addGoalBlock', goalId: goal.id, title: goal.title, date: slot.date, startTime, endTime: minutesToTime(slot.start + minutes), categoryId: input.categories.find((c) => /study/i.test(c.name))?.id ?? input.categories[0]?.id ?? '' },
    })
  }

  return { suggestions, learning }
}

function firstFreeSlot(input: SuggestionInput): { date: DateKey; start: number; end: number } | null {
  for (const offset of [0, 1]) {
    const date = addDaysKey(input.today, offset)
    const previous = addDaysKey(date, -1)
    const blocks = [
      ...input.occurrences.filter((o) => o.date === date && !o.cancelled).map((o) => daySegments(o.startTime, o.endTime)[0]),
      ...input.occurrences.filter((o) => o.date === previous && !o.cancelled).flatMap((o) => daySegments(o.startTime, o.endTime).filter((s) => s.nextDay)),
    ]
    const floor = offset === 0 ? snapTo(input.nowMinutes + 15, 15) : 0
    for (const gap of findFreeGaps(blocks, input.wakeTime, input.sleepTime, 45)) {
      const start = Math.max(gap.start, floor)
      if (gap.end - start >= 45) return { date, start, end: gap.end }
    }
  }
  return null
}

/** Hides suggestions dismissed in the last 14 days. */
export function visibleSuggestions(suggestions: Suggestion[], dismissed: Record<string, DateKey>, today: DateKey): Suggestion[] {
  return suggestions.filter((suggestion) => {
    const when = dismissed[suggestion.id]
    return !when || when < addDaysKey(today, -14)
  })
}
