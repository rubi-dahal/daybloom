import { describe, expect, it } from 'vitest'
import { TODAY, categories, goal, item, occurrence } from '../test/fixtures'
import type { Occurrence } from '../types/models'
import { addDaysKey, dateRange } from './dates'
import { computeSuggestions, visibleSuggestions, type SuggestionInput } from './suggestions'

function input(overrides: Partial<SuggestionInput> = {}): SuggestionInput {
  return {
    today: TODAY,
    nowMinutes: 600,
    items: [],
    occurrences: [],
    goals: [],
    sessions: [],
    categories,
    wakeTime: '07:00',
    sleepTime: '23:00',
    weekStartsOn: 0,
    ...overrides,
  }
}

const rules = (result: ReturnType<typeof computeSuggestions>) => result.suggestions.map((s) => s.rule)
const pastDays = (count: number) => dateRange(addDaysKey(TODAY, -count), addDaysKey(TODAY, -1))

describe('smart suggestions', () => {
  it('suggests nothing for a balanced empty week and explains what it still needs', () => {
    const result = computeSuggestions(input())
    expect(result.suggestions).toEqual([])
    expect(result.learning).toEqual([expect.objectContaining({ rule: 'overplanned', message: expect.stringContaining('7 more tracked days') })])
  })

  it('suggests 7 hours of sleep when less is planned', () => {
    const result = computeSuggestions(input({ sleepTime: '01:00' }))
    const sleep = result.suggestions.find((s) => s.rule === 'sleep')
    expect(sleep?.action).toEqual({ type: 'setSleep', sleepTime: '00:00', itemId: undefined })
    expect(sleep?.why).toContain('6 h of sleep')
  })

  it('suggests a break inside study blocks longer than 90 minutes', () => {
    const result = computeSuggestions(input({ items: [item({ startTime: '09:00', endTime: '11:00' })] }))
    const brk = result.suggestions.find((s) => s.rule === 'break')
    expect(brk?.action).toEqual({ type: 'splitItem', itemId: 'item-1', firstEnd: '09:55', breakEnd: '10:05', categoryId: 'cat-rest' })
    expect(computeSuggestions(input({ items: [item({ startTime: '09:00', endTime: '10:30' })] })).suggestions).toEqual([])
  })

  it('suggests a new length after 5 timed sessions that differ by more than 25%', () => {
    const timed = pastDays(5).map((date) => occurrence({ date, status: 'done', actualMinutes: 90 }))
    const result = computeSuggestions(input({ items: [item()], occurrences: timed }))
    expect(result.suggestions.find((s) => s.rule === 'duration')?.action).toEqual({ type: 'resizeItem', itemId: 'item-1', endTime: '10:30' })

    const close = pastDays(5).map((date) => occurrence({ date, status: 'done', actualMinutes: 70 }))
    expect(rules(computeSuggestions(input({ items: [item()], occurrences: close })))).not.toContain('duration')

    const few = computeSuggestions(input({ items: [item()], occurrences: timed.slice(0, 3) }))
    expect(rules(few)).not.toContain('duration')
    expect(few.learning).toContainEqual({ rule: 'duration', message: expect.stringContaining('2 more timed sessions') })
  })

  it('moves low-priority blocks to tomorrow when today is overfull', () => {
    const history = pastDays(7).map((date) => occurrence({ date, status: 'done' })) // usual load: 2 points
    const today: Occurrence[] = [
      occurrence({ id: 'a', routineItemId: undefined, priority: 'high', startTime: '11:00', endTime: '12:00' }),
      occurrence({ id: 'b', routineItemId: undefined, priority: 'high', startTime: '13:00', endTime: '14:00' }),
      occurrence({ id: 'c', routineItemId: undefined, priority: 'low', startTime: '15:00', endTime: '16:00' }),
      occurrence({ id: 'early', routineItemId: undefined, priority: 'low', startTime: '08:00', endTime: '08:30' }),
    ]
    const result = computeSuggestions(input({ occurrences: [...history, ...today] }))
    const move = result.suggestions.find((s) => s.rule === 'overplanned')
    // The block already in the past (08:00) stays where it is.
    expect(move?.action).toEqual({ type: 'moveOccurrences', occurrenceIds: ['c'], toDate: '2026-12-08' })

    const light = computeSuggestions(input({ occurrences: [...history, today[2]] }))
    expect(rules(light)).not.toContain('overplanned')
  })

  it('waits for 14 tracked days before moving an often-skipped block', () => {
    const history = pastDays(7).map((date, index) => occurrence({ date, status: index >= 3 ? 'skipped' : 'done' }))
    const result = computeSuggestions(input({ items: [item()], occurrences: history }))
    expect(rules(result)).not.toContain('skipped')
    expect(result.learning).toContainEqual({ rule: 'skipped', message: expect.stringContaining('7 more tracked days') })
  })

  it('moves an often-skipped block to a free hour you usually complete', () => {
    const days = pastDays(14)
    const history = [
      ...days.map((date, index) => occurrence({ date, status: index >= 7 ? 'skipped' : 'done' })),
      ...days.map((date) => occurrence({ id: `evening-${date}`, routineItemId: undefined, date, status: 'done', startTime: '18:00', endTime: '19:00' })),
    ]
    const result = computeSuggestions(input({ items: [item()], occurrences: history }))
    const move = result.suggestions.find((s) => s.rule === 'skipped')
    expect(move?.action).toEqual({ type: 'moveItem', itemId: 'item-1', startTime: '18:00', endTime: '19:00' })
    expect(move?.why).toMatch(/Skipped 7 of its last 7/)
  })

  it('offers a free slot when a goal falls behind its weekly pace', () => {
    const wednesday = '2026-12-09'
    const result = computeSuggestions(input({ today: wednesday, goals: [goal()] }))
    expect(result.suggestions.find((s) => s.rule === 'goal')?.action).toEqual({
      type: 'addGoalBlock', goalId: 'goal-1', title: 'Learn React', date: wednesday, startTime: '10:15', endTime: '11:15', categoryId: 'cat-study',
    })
    // On the second day of the week it is too early to call it behind.
    expect(rules(computeSuggestions(input({ goals: [goal()] })))).not.toContain('goal')
  })

  it('hides suggestions dismissed in the last 14 days', () => {
    const { suggestions } = computeSuggestions(input({ sleepTime: '01:00' }))
    const id = suggestions[0].id
    expect(visibleSuggestions(suggestions, { [id]: addDaysKey(TODAY, -3) }, TODAY)).toEqual([])
    expect(visibleSuggestions(suggestions, { [id]: addDaysKey(TODAY, -20) }, TODAY)).toHaveLength(1)
  })
})
