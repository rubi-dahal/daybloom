import { describe, expect, it } from 'vitest'
import {
  addDaysKey, crossesMidnight, dateRange, daySegments, daysBetween, durationMinutes, inWindow,
  isDateKey, minutesToTime, snapTo, timesOverlap, toDateKey, weekStartKey,
} from './dates'

describe('local date keys', () => {
  it('uses the local calendar date, not UTC', () => {
    // 00:30 on 8 Dec in Kathmandu is still 7 Dec in UTC; the key must say the 8th.
    expect(toDateKey(new Date(2026, 11, 8, 0, 30))).toBe('2026-12-08')
    expect(toDateKey(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07')
  })

  it('adds days across month and year ends', () => {
    expect(addDaysKey('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysKey('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-12-01', '2026-12-07')).toBe(6)
    expect(dateRange('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })

  it('validates date keys strictly', () => {
    expect(isDateKey('2026-12-07')).toBe(true)
    expect(isDateKey('2026-02-30')).toBe(false)
    expect(isDateKey('2026-12-7')).toBe(false)
  })

  it('finds the week start for a chosen first weekday', () => {
    expect(weekStartKey('2026-12-07', 0)).toBe('2026-12-06') // Sunday start
    expect(weekStartKey('2026-12-07', 1)).toBe('2026-12-07') // Monday start
    expect(weekStartKey('2026-12-05', 1)).toBe('2026-11-30')
  })
})

describe('midnight crossing', () => {
  it('measures blocks that end after midnight', () => {
    expect(durationMinutes('23:00', '01:00')).toBe(120)
    expect(durationMinutes('22:30', '06:30')).toBe(480)
    expect(durationMinutes('09:00', '10:15')).toBe(75)
    expect(crossesMidnight('23:00', '01:00')).toBe(true)
    expect(crossesMidnight('23:00', '00:00')).toBe(false)
    expect(crossesMidnight('09:00', '10:00')).toBe(false)
  })

  it('splits a block into today and next-day segments', () => {
    expect(daySegments('23:00', '01:30')).toEqual([
      { start: 1380, end: 1440, nextDay: false },
      { start: 0, end: 90, nextDay: true },
    ])
    expect(daySegments('23:00', '00:00')).toEqual([{ start: 1380, end: 1440, nextDay: false }])
  })

  it('detects overlaps around midnight', () => {
    expect(timesOverlap('23:00', '01:00', '00:30', '02:00')).toBe(true)
    expect(timesOverlap('23:00', '01:00', '01:00', '02:00')).toBe(false)
    expect(timesOverlap('09:00', '10:00', '10:00', '11:00')).toBe(false)
  })

  it('knows when now falls inside a midnight-crossing block', () => {
    expect(inWindow(30, '23:00', '01:00')).toBe(true)
    expect(inWindow(1400, '23:00', '01:00')).toBe(true)
    expect(inWindow(120, '23:00', '01:00')).toBe(false)
  })

  it('wraps and snaps minutes', () => {
    expect(minutesToTime(1500)).toBe('01:00')
    expect(minutesToTime(-30)).toBe('23:30')
    expect(snapTo(62)).toBe(60)
    expect(snapTo(63)).toBe(65)
  })
})
