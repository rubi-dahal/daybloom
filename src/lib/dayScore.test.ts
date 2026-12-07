import { describe, expect, it } from 'vitest'
import { calculateDayScore, minutesToTime } from './dayScore'
import type { Occurrence } from '../types/models'

describe('day score', () => {
  it('returns no score for an empty schedule', () => {
    expect(calculateDayScore([])).toBeNull()
  })

  it('weights done and partly items by priority', () => {
    const occurrences: Occurrence[] = [
      { id: '1', routineItemId: 'a', date: '2026-12-07', title: 'Study', startTime: '09:00', endTime: '10:00', category: 'Study', priority: 'high', status: 'done' },
      { id: '2', routineItemId: 'b', date: '2026-12-07', title: 'Walk', startTime: '10:00', endTime: '10:30', category: 'Health', priority: 'low', status: 'partly' },
    ]
    expect(calculateDayScore(occurrences)).toBe(88)
  })

  it('formats snapped minutes', () => {
    expect(minutesToTime(615)).toBe('10:15')
  })
})
