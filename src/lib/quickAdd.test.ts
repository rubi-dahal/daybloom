import { describe, expect, it } from 'vitest'
import { parseQuickTodo } from './quickAdd'

describe('quick todo parsing', () => {
  it('parses title, tomorrow, time, priority and tag', () => {
    const parsed = parseQuickTodo('revise algorithms tomorrow 7pm #study !high', new Date(2026, 11, 7, 12))
    expect(parsed).toEqual({
      title: 'revise algorithms',
      date: '2026-12-08',
      time: '19:00',
      priority: 'high',
      tags: ['study'],
    })
  })

  it('defaults to today and medium priority', () => {
    const parsed = parseQuickTodo('buy groceries', new Date(2026, 11, 7, 12))
    expect(parsed.date).toBe('2026-12-07')
    expect(parsed.priority).toBe('medium')
  })
})
