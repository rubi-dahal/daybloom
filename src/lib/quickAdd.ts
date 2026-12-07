import { addDays, format } from 'date-fns'
import type { Priority } from '../types/models'

export interface ParsedTodo {
  title: string
  date: string
  time?: string
  priority: Priority
  tags: string[]
}

function localKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function parseQuickTodo(text: string, today = new Date(), defaultDate = localKey(today)): ParsedTodo {
  let remaining = text.trim()
  let date = defaultDate
  let time: string | undefined
  let priority: Priority = 'medium'

  if (/\btomorrow\b/i.test(remaining)) {
    date = localKey(addDays(today, 1))
    remaining = remaining.replace(/\btomorrow\b/i, '')
  }
  if (/\btoday\b/i.test(remaining)) {
    date = localKey(today)
    remaining = remaining.replace(/\btoday\b/i, '')
  }

  const timeMatch = remaining.match(/\b(?:at\s*)?([01]?\d|2[0-3]):([0-5]\d)\s*(am|pm)?\b/i)
    ?? remaining.match(/\b(?:at\s*)?([1-9]|1[0-2])\s*(am|pm)\b/i)
  if (timeMatch) {
    let hours: number
    let minutes = 0
    if (timeMatch[2] && /^([0-5]\d)$/.test(timeMatch[2])) {
      hours = Number(timeMatch[1])
      minutes = Number(timeMatch[2])
      if (timeMatch[3]?.toLowerCase() === 'pm' && hours < 12) hours += 12
      if (timeMatch[3]?.toLowerCase() === 'am' && hours === 12) hours = 0
    } else {
      hours = Number(timeMatch[1])
      if (timeMatch[2]?.toLowerCase() === 'pm' && hours < 12) hours += 12
      if (timeMatch[2]?.toLowerCase() === 'am' && hours === 12) hours = 0
    }
    time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    remaining = remaining.replace(timeMatch[0], '')
  }

  if (/!high/i.test(remaining)) priority = 'high'
  if (/!low/i.test(remaining)) priority = 'low'
  remaining = remaining.replace(/!(?:high|medium|low)/i, '')

  const tags = Array.from(remaining.matchAll(/#([\w-]+)/g), (match) => match[1])
  remaining = remaining.replace(/#[\w-]+/g, '')
  remaining = remaining.replace(/\s+/g, ' ').trim()

  return { title: remaining || 'Untitled task', date, time, priority, tags }
}
