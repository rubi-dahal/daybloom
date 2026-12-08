import { describe, expect, it } from 'vitest'
import { TODAY, habit, logs } from '../test/fixtures'
import { calculateStreak, isHabitComplete, weekProgress } from './habits'
import { dateRange } from './dates'

describe('habit streaks', () => {
  it('counts consecutive completed days up to yesterday', () => {
    const h = habit({ startDate: '2026-12-01' })
    const result = calculateStreak(h, logs(h.id, dateRange('2026-12-01', '2026-12-06')), TODAY)
    expect(result.current).toBe(6)
    expect(result.best).toBe(6)
  })

  it('does not break the streak because today is not done yet', () => {
    const h = habit({ startDate: '2026-12-04' })
    expect(calculateStreak(h, logs(h.id, ['2026-12-04', '2026-12-05', '2026-12-06']), TODAY).current).toBe(3)
    expect(calculateStreak(h, logs(h.id, ['2026-12-04', '2026-12-05', '2026-12-06', TODAY]), TODAY).current).toBe(4)
  })

  it('resets after a missed scheduled day and remembers the best run', () => {
    const h = habit({ startDate: '2026-12-01' })
    const result = calculateStreak(h, logs(h.id, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06']), TODAY)
    expect(result.current).toBe(2)
    expect(result.best).toBe(3)
  })

  it('counts scheduled days only', () => {
    // Mon/Wed/Fri habit: the unscheduled days in between do not break it.
    const h = habit({ weekdays: [1, 3, 5], startDate: '2026-11-30' })
    const result = calculateStreak(h, logs(h.id, ['2026-11-30', '2026-12-02', '2026-12-04']), TODAY)
    expect(result.current).toBe(3)
  })

  it('forgives one missed day per week when rest day is on', () => {
    const base = { startDate: '2026-12-01' }
    const done = logs('habit-1', ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(calculateStreak(habit(base), done, TODAY).current).toBe(3)
    const rested = calculateStreak(habit({ ...base, restDay: true }), done, TODAY)
    expect(rested.current).toBe(5)
    expect(rested.restDays).toEqual(['2026-12-03'])
  })

  it('only forgives the first miss of the week', () => {
    const h = habit({ startDate: '2026-12-01', restDay: true })
    const result = calculateStreak(h, logs(h.id, ['2026-12-01', '2026-12-04', '2026-12-05', '2026-12-06']), TODAY)
    expect(result.current).toBe(3)
  })

  it('needs the target for count habits', () => {
    expect(isHabitComplete({ target: 8 }, 7)).toBe(false)
    expect(isHabitComplete({ target: 8 }, 8)).toBe(true)
    const h = habit({ kind: 'count', target: 8, startDate: '2026-12-05' })
    expect(calculateStreak(h, [...logs(h.id, ['2026-12-05'], 8), ...logs(h.id, ['2026-12-06'], 3)], TODAY).current).toBe(0)
  })

  it('counts weekly habits in weeks, keeping the current week open', () => {
    const h = habit({ frequency: 'weekly', timesPerWeek: 2, startDate: '2026-11-22' })
    const done = logs(h.id, ['2026-11-23', '2026-11-25', '2026-12-01', '2026-12-03'])
    const result = calculateStreak(h, done, TODAY, 0)
    expect(result).toMatchObject({ current: 2, best: 2, unit: 'weeks' })
    expect(weekProgress(h, done, TODAY, 0)).toEqual({ done: 0, target: 2 })
  })
})
