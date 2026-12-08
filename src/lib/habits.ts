import type { DateKey, Habit, HabitLog } from '../types/models'
import { addDaysKey, dateRange, weekdayOf, weekStartKey } from './dates'

export function habitLogId(habitId: string, date: DateKey): string {
  return `${habitId}@${date}`
}

export function isHabitComplete(habit: Pick<Habit, 'target'>, value: number): boolean {
  return value >= Math.max(1, habit.target)
}

/** Daily habits are scheduled on their weekdays; weekly habits on any day. */
export function isScheduledDay(habit: Habit, date: DateKey): boolean {
  if (date < habit.startDate) return false
  if (habit.frequency === 'weekly') return true
  return habit.weekdays.includes(weekdayOf(date))
}

export function logValueMap(habit: Habit, logs: HabitLog[]): Map<DateKey, number> {
  const map = new Map<DateKey, number>()
  for (const log of logs) if (log.habitId === habit.id) map.set(log.date, log.value)
  return map
}

export interface StreakResult {
  current: number
  best: number
  unit: 'days' | 'weeks'
  /** Dates forgiven as rest days. */
  restDays: DateKey[]
}

/**
 * Streaks count only scheduled days. Today never breaks a streak: it joins
 * the streak once complete and is ignored until it ends. With `restDay` on,
 * the first missed scheduled day of each week is forgiven.
 */
export function calculateStreak(habit: Habit, logs: HabitLog[], today: DateKey, weekStartsOn = 0): StreakResult {
  const values = logValueMap(habit, logs)
  if (habit.frequency === 'weekly') return weeklyStreak(habit, values, today, weekStartsOn)

  let run = 0
  let best = 0
  const restUsed = new Set<DateKey>()
  const restDays: DateKey[] = []
  if (habit.startDate > today) return { current: 0, best: 0, unit: 'days', restDays }

  for (const date of dateRange(habit.startDate, today)) {
    if (!isScheduledDay(habit, date)) continue
    const complete = isHabitComplete(habit, values.get(date) ?? 0)
    if (complete) {
      run += 1
      best = Math.max(best, run)
      continue
    }
    if (date === today) continue
    const week = weekStartKey(date, weekStartsOn)
    if (habit.restDay && !restUsed.has(week)) {
      restUsed.add(week)
      restDays.push(date)
      continue
    }
    run = 0
  }
  return { current: run, best, unit: 'days', restDays }
}

function weeklyStreak(habit: Habit, values: Map<DateKey, number>, today: DateKey, weekStartsOn: number): StreakResult {
  const firstWeek = weekStartKey(habit.startDate, weekStartsOn)
  const thisWeek = weekStartKey(today, weekStartsOn)
  let run = 0
  let best = 0
  let week = firstWeek
  let guard = 0
  while (week <= thisWeek && guard < 600) {
    const days = dateRange(week, addDaysKey(week, 6)).filter((date) => date <= today)
    const count = days.filter((date) => isHabitComplete(habit, values.get(date) ?? 0)).length
    const met = count >= Math.max(1, habit.timesPerWeek)
    if (met) {
      run += 1
      best = Math.max(best, run)
    } else if (week !== thisWeek) {
      run = 0
    }
    week = addDaysKey(week, 7)
    guard += 1
  }
  return { current: run, best, unit: 'weeks', restDays: [] }
}

/** Completed days so far in the week containing `date`. */
export function weekProgress(habit: Habit, logs: HabitLog[], date: DateKey, weekStartsOn = 0): { done: number; target: number } {
  const values = logValueMap(habit, logs)
  const start = weekStartKey(date, weekStartsOn)
  const done = dateRange(start, addDaysKey(start, 6)).filter((day) => isHabitComplete(habit, values.get(day) ?? 0)).length
  return { done, target: habit.frequency === 'weekly' ? habit.timesPerWeek : habit.weekdays.length }
}

/**
 * Share of scheduled habits completed per day, 0–1, or null when nothing was
 * scheduled that day. Used by the yearly heatmap.
 */
export function dailyCompletion(habits: Habit[], logs: HabitLog[], dates: DateKey[]): Map<DateKey, number | null> {
  const maps = habits.map((habit) => ({ habit, values: logValueMap(habit, logs) }))
  const result = new Map<DateKey, number | null>()
  for (const date of dates) {
    const scheduled = maps.filter(({ habit }) => (habit.frequency === 'weekly' ? date >= habit.startDate : isScheduledDay(habit, date)))
    if (scheduled.length === 0) {
      result.set(date, null)
      continue
    }
    const done = scheduled.filter(({ habit, values }) => isHabitComplete(habit, values.get(date) ?? 0)).length
    result.set(date, done / scheduled.length)
  }
  return result
}

export function habitTargetLabel(habit: Habit): string {
  const amount = habit.kind === 'yes-no'
    ? ''
    : habit.kind === 'duration'
      ? `${habit.target} min`
      : `${habit.target}${habit.unit ? ` ${habit.unit}` : ''}`
  const cadence = habit.frequency === 'weekly'
    ? `${habit.timesPerWeek}× a week`
    : habit.weekdays.length === 7 ? 'every day' : `${habit.weekdays.length} days a week`
  return amount ? `${amount}, ${cadence}` : cadence
}
