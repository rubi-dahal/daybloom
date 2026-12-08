import { describe, expect, it } from 'vitest'
import { parseQuickTodo } from './quickAdd'

// Monday 7 December 2026, 10:00 local time.
const NOW = new Date(2026, 11, 7, 10, 0)

describe('quick-add parsing', () => {
  it('reads date, time, tag and priority from one line', () => {
    expect(parseQuickTodo('Revise algorithms tomorrow 7pm #study !high', NOW)).toEqual({
      title: 'Revise algorithms',
      date: '2026-12-08',
      time: '19:00',
      priority: 'high',
      tags: ['study'],
    })
  })

  it('defaults to today, medium priority and no time', () => {
    expect(parseQuickTodo('Buy milk', NOW)).toEqual({ title: 'Buy milk', date: '2026-12-07', time: undefined, priority: 'medium', tags: [] })
  })

  it('understands weekday names, next week and in N days', () => {
    expect(parseQuickTodo('Call mom friday', NOW).date).toBe('2026-12-11')
    expect(parseQuickTodo('Call mom on mon', NOW).date).toBe('2026-12-07')
    expect(parseQuickTodo('Plan trip next week', NOW).date).toBe('2026-12-14')
    expect(parseQuickTodo('Return book in 3 days', NOW).date).toBe('2026-12-10')
    expect(parseQuickTodo('Submit form 2026-12-24', NOW).date).toBe('2026-12-24')
  })

  it('understands several time formats', () => {
    expect(parseQuickTodo('Gym 7:30am', NOW).time).toBe('07:30')
    expect(parseQuickTodo('Gym 18:45', NOW).time).toBe('18:45')
    expect(parseQuickTodo('Gym at 7', NOW).time).toBe('07:00')
    expect(parseQuickTodo('Meeting at 3', NOW).time).toBe('15:00')
    expect(parseQuickTodo('Lunch 12pm', NOW).time).toBe('12:00')
    expect(parseQuickTodo('Read tonight', NOW)).toMatchObject({ date: '2026-12-07', time: '20:00', title: 'Read' })
  })

  it('reads priorities and several tags', () => {
    expect(parseQuickTodo('Pay rent !! #home #Bills', NOW)).toMatchObject({ title: 'Pay rent', priority: 'high', tags: ['home', 'bills'] })
    expect(parseQuickTodo('Clean desk !low', NOW).priority).toBe('low')
  })

  it('keeps words that only look like keywords inside the title', () => {
    expect(parseQuickTodo('Read Monday Morning Notes', NOW).title).toBe('Read Morning Notes')
    expect(parseQuickTodo('Email todayshow team', NOW).title).toBe('Email todayshow team')
  })

  it('gives empty input a placeholder title', () => {
    expect(parseQuickTodo('#study', NOW).title).toBe('Untitled to-do')
  })
})
