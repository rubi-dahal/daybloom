import { describe, expect, it } from 'vitest'
import { calculateStreak, isHabitComplete } from './habits'
import type { Habit, HabitLog } from '../types/models'

describe('habit streaks', () => {
  const habit: Habit = {
    id: 'habit-1',
    title: 'Walk',
    kind: 'yes-no',
    target: 1,
    frequency: 'day',
    restDayEnabled: true,
    restWeekday: 0,
  }

  it('counts completed habits and a configured rest day', () => {
    const logs: HabitLog[] = [
      { id: '1', habitId: 'habit-1', date: '2026-12-05', value: 1, completed: true },
      { id: '2', habitId: 'habit-1', date: '2026-12-04', value: 1, completed: true },
    ]
    const streak = calculateStreak(habit, logs, new Date(2026, 11, 7))
    expect(streak.current).toBe(2)
  })

  it('does not break an incomplete streak on today until today ends', () => {
    const streak = calculateStreak(habit, [], new Date(2026, 11, 7))
    expect(streak.current).toBe(0)
  })

  it('checks count targets', () => {
    expect(isHabitComplete(habit, 1)).toBe(true)
    expect(isHabitComplete(habit, 0)).toBe(false)
  })
})
