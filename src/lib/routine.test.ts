import { describe, expect, it } from 'vitest'
import { midnightSegments, repeatMatchesDate, timesOverlap, toLocalDateKey } from './routine'

describe('routine rules', () => {
  it('uses local date keys', () => {
    expect(toLocalDateKey(new Date(2026, 10, 7, 23, 30))).toBe('2026-11-07')
  })

  it('matches weekdays and interval repeats', () => {
    expect(repeatMatchesDate({
      repeatRule: 'weekdays',
      weekdays: [1, 3, 5],
      startDate: '2026-11-01',
    }, '2026-11-04')).toBe(true)

    expect(repeatMatchesDate({
      repeatRule: 'interval',
      intervalDays: 3,
      startDate: '2026-11-01',
    }, '2026-11-07')).toBe(true)
  })

  it('detects midnight-crossing overlap', () => {
    expect(midnightSegments('23:30', '01:00')).toHaveLength(2)
    expect(timesOverlap('23:30', '01:00', '00:30', '02:00')).toBe(true)
  })
})
