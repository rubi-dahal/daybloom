import { subDays } from 'date-fns'
import type { Habit, HabitLog } from '../types/models'

export function isHabitComplete(habit: Habit, value: number): boolean {
  return value >= habit.target
}

export function calculateStreak(habit: Habit, logs: HabitLog[], today = new Date()): { current: number; best: number } {
  const relevant = logs
    .filter((log) => log.habitId === habit.id)
    .sort((a, b) => b.date.localeCompare(a.date))

  const values = new Map(relevant.map((log) => [log.date, log]))
  const localKey = (date: Date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  let cursor = today
  const todayKey = localKey(cursor)
  const todayLog = values.get(todayKey)
  if (!todayLog?.completed && habit.restDayEnabled && today.getDay() === habit.restWeekday) cursor = subDays(cursor, 1)
  else if (!todayLog?.completed) cursor = subDays(cursor, 1)

  let current = 0
  for (let i = 0; i < 3660; i += 1) {
    const key = localKey(cursor)
    const log = values.get(key)
    if (log?.completed) current += 1
    else if (habit.restDayEnabled && cursor.getDay() === habit.restWeekday) {
      // Rest day preserves the streak.
    } else break
    cursor = subDays(cursor, 1)
  }

  const uniqueDates = [...new Set(relevant.map((log) => log.date))].sort()
  let best = 0
  let run = 0
  for (const date of uniqueDates) {
    const log = values.get(date)
    if (log?.completed) {
      run += 1
      best = Math.max(best, run)
    } else run = 0
  }
  return { current, best }
}
