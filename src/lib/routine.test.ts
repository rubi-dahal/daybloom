import { describe, expect, it } from 'vitest'
import { DEFAULT_DAY_TYPES } from '../db/defaults'
import { TODAY, item, occurrence } from '../test/fixtures'
import { findFreeGaps, findOverlaps, itemAppliesOn, layoutDay, planOccurrenceSync, repeatMatchesDate, resolveDayTypeId } from './routine'

describe('repeat rules', () => {
  it('matches daily rules from the start date until the end date', () => {
    const rule = { kind: 'daily' as const, startDate: '2026-12-01', endDate: '2026-12-10' }
    expect(repeatMatchesDate(rule, '2026-11-30')).toBe(false)
    expect(repeatMatchesDate(rule, '2026-12-01')).toBe(true)
    expect(repeatMatchesDate(rule, '2026-12-10')).toBe(true)
    expect(repeatMatchesDate(rule, '2026-12-11')).toBe(false)
  })

  it('matches chosen weekdays only', () => {
    const rule = { kind: 'weekdays' as const, weekdays: [1, 3, 5], startDate: '2026-01-01' }
    expect(repeatMatchesDate(rule, '2026-12-07')).toBe(true) // Monday
    expect(repeatMatchesDate(rule, '2026-12-08')).toBe(false) // Tuesday
    expect(repeatMatchesDate(rule, '2026-12-11')).toBe(true) // Friday
  })

  it('matches every N days counted from the start date', () => {
    const rule = { kind: 'interval' as const, intervalDays: 3, startDate: '2026-12-01' }
    expect(repeatMatchesDate(rule, '2026-12-01')).toBe(true)
    expect(repeatMatchesDate(rule, '2026-12-02')).toBe(false)
    expect(repeatMatchesDate(rule, '2026-12-04')).toBe(true)
    expect(repeatMatchesDate(rule, '2026-12-31')).toBe(true)
  })

  it('matches a one-time rule on its date only', () => {
    const rule = { kind: 'once' as const, startDate: '2026-12-07' }
    expect(repeatMatchesDate(rule, '2026-12-07')).toBe(true)
    expect(repeatMatchesDate(rule, '2026-12-08')).toBe(false)
  })
})

describe('day types', () => {
  it('uses weekday defaults unless the date has its own assignment', () => {
    expect(resolveDayTypeId('2026-12-07', DEFAULT_DAY_TYPES, [])).toBe('day-college')
    expect(resolveDayTypeId('2026-12-12', DEFAULT_DAY_TYPES, [])).toBe('day-holiday')
    expect(resolveDayTypeId('2026-12-07', DEFAULT_DAY_TYPES, [{ date: '2026-12-07', dayTypeId: 'day-exam' }])).toBe('day-exam')
    expect(resolveDayTypeId('2026-12-07', DEFAULT_DAY_TYPES, [{ date: '2026-12-07', dayTypeId: null }])).toBeNull()
  })

  it('applies items limited to day types only on those days', () => {
    const lecture = item({ dayTypeIds: ['day-college'] })
    expect(itemAppliesOn(lecture, TODAY, 'day-college')).toBe(true)
    expect(itemAppliesOn(lecture, TODAY, 'day-exam')).toBe(false)
    expect(itemAppliesOn(lecture, TODAY, null)).toBe(false)
    expect(itemAppliesOn(item(), TODAY, null)).toBe(true)
  })
})

describe('occurrence sync', () => {
  it('creates missing occurrences with deterministic ids', () => {
    const plan = planOccurrenceSync({ date: TODAY, today: TODAY, items: [item()], existing: [], dayTypeId: null })
    expect(plan.put.map((o) => o.id)).toEqual(['item-1@2026-12-07'])
    expect(plan.remove).toEqual([])
  })

  it('updates untouched future occurrences when the series changes', () => {
    const existing = [occurrence({ startTime: '08:00', endTime: '09:00' })]
    const plan = planOccurrenceSync({ date: TODAY, today: TODAY, items: [item()], existing, dayTypeId: null })
    expect(plan.put[0].startTime).toBe('09:00')
  })

  it('keeps marked, detached and skipped-for-the-day occurrences as they are', () => {
    for (const changed of [{ status: 'done' as const }, { detached: true }, { cancelled: true }]) {
      const existing = [occurrence({ startTime: '08:00', endTime: '09:00', ...changed })]
      const plan = planOccurrenceSync({ date: TODAY, today: TODAY, items: [item()], existing, dayTypeId: null })
      expect(plan.put).toEqual([])
    }
  })

  it('never rewrites history on past dates', () => {
    const existing = [occurrence({ date: '2026-12-01', startTime: '08:00', endTime: '09:00' }), occurrence({ id: 'gone@2026-12-01', routineItemId: 'gone', date: '2026-12-01' })]
    const plan = planOccurrenceSync({ date: '2026-12-01', today: TODAY, items: [item()], existing, dayTypeId: null })
    expect(plan.put).toEqual([])
    expect(plan.remove).toEqual([])
  })

  it('removes untouched occurrences whose item no longer applies', () => {
    const existing = [occurrence({ id: 'gone@2026-12-07', routineItemId: 'gone' }), occurrence({ id: 'kept@2026-12-07', routineItemId: 'kept', status: 'done' })]
    const plan = planOccurrenceSync({ date: TODAY, today: TODAY, items: [], existing, dayTypeId: null })
    expect(plan.remove).toEqual(['gone@2026-12-07'])
  })
})

describe('timeline layout', () => {
  it('shows the tail of last night’s block at the top of today', () => {
    const lastNight = [occurrence({ id: 'sleep', startTime: '23:00', endTime: '06:30' })]
    const today = [occurrence({ id: 'late', startTime: '22:00', endTime: '01:00' })]
    const segments = layoutDay(today, lastNight)
    expect(segments[0]).toMatchObject({ start: 0, end: 390, continued: true, continues: false })
    expect(segments[1]).toMatchObject({ start: 1320, end: 1440, continued: false, continues: true })
  })

  it('puts overlapping blocks in side-by-side lanes', () => {
    const blocks = [occurrence({ id: 'a', startTime: '09:00', endTime: '11:00' }), occurrence({ id: 'b', startTime: '10:00', endTime: '12:00' }), occurrence({ id: 'c', startTime: '13:00', endTime: '14:00' })]
    const segments = layoutDay(blocks, [])
    const byId = Object.fromEntries(segments.map((s) => [s.item.id, s]))
    expect(byId.a).toMatchObject({ lane: 0, lanes: 2 })
    expect(byId.b).toMatchObject({ lane: 1, lanes: 2 })
    expect(byId.c).toMatchObject({ lane: 0, lanes: 1 })
  })

  it('finds overlaps and free gaps', () => {
    expect(findOverlaps([item({ id: 'x', startTime: '23:00', endTime: '01:00' }), item({ id: 'y', startTime: '00:30', endTime: '02:00' }), item({ id: 'z', startTime: '09:00', endTime: '10:00' })])).toEqual(new Set(['x', 'y']))
    expect(findFreeGaps([{ start: 540, end: 600 }, { start: 660, end: 700 }], '08:00', '12:00', 30)).toEqual([
      { start: 480, end: 540 },
      { start: 600, end: 660 },
    ])
  })
})
