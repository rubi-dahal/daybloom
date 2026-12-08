import { describe, expect, it } from 'vitest'
import { calculateDayScore, completedWeight, isTracked, scheduledWeight } from './dayScore'

const block = (priority: 'high' | 'medium' | 'low', status: 'planned' | 'done' | 'partly' | 'skipped', cancelled = false) => ({ priority, status, cancelled })

describe('day score', () => {
  it('has no score when nothing is scheduled', () => {
    expect(calculateDayScore([])).toBeNull()
    expect(calculateDayScore([block('high', 'planned', true)])).toBeNull()
  })

  it('weights priorities high 3, medium 2, low 1', () => {
    const day = [block('high', 'done'), block('medium', 'skipped'), block('low', 'done')]
    expect(scheduledWeight(day)).toBe(6)
    expect(completedWeight(day)).toBe(4)
    expect(calculateDayScore(day)).toBe(67)
  })

  it('counts partly as half and planned or skipped as zero', () => {
    expect(calculateDayScore([block('high', 'partly'), block('high', 'planned')])).toBe(25)
    expect(calculateDayScore([block('medium', 'done'), block('medium', 'done')])).toBe(100)
    expect(calculateDayScore([block('low', 'skipped')])).toBe(0)
  })

  it('ignores blocks skipped for this day only', () => {
    expect(calculateDayScore([block('high', 'done'), block('high', 'planned', true)])).toBe(100)
  })

  it('treats a day as tracked once something is marked', () => {
    expect(isTracked([block('high', 'planned')])).toBe(false)
    expect(isTracked([block('high', 'skipped')])).toBe(true)
  })
})
