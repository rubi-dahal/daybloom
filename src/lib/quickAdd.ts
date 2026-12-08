import { addDays } from 'date-fns'
import type { DateKey, Priority, TimeHM } from '../types/models'
import { isDateKey, toDateKey } from './dates'

export interface ParsedTodo {
  title: string
  date: DateKey
  time?: TimeHM
  priority: Priority
  tags: string[]
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const WEEKDAY_SHORT = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function toTime(hours: number, minutes: number, meridiem?: string): TimeHM | undefined {
  let h = hours
  const suffix = meridiem?.toLowerCase()
  if (suffix) {
    if (h < 1 || h > 12) return undefined
    if (suffix === 'pm' && h < 12) h += 12
    if (suffix === 'am' && h === 12) h = 0
  }
  if (h > 23 || minutes > 59) return undefined
  return `${pad(h)}:${pad(minutes)}`
}

/**
 * Understands text such as `revise algorithms tomorrow 7pm #study !high`.
 * Dates: today, tomorrow, tonight, weekday names (next one, today counts),
 * "next week", "in 3 days", yyyy-mm-dd. Times: 7pm, 7:30pm, 19:00, "at 7".
 * Priority: !high / !medium / !low or !! (high). Tags: #word.
 */
export function parseQuickTodo(text: string, now = new Date()): ParsedTodo {
  let remaining = ` ${text.trim()} `
  let date = toDateKey(now)
  let time: TimeHM | undefined
  let priority: Priority = 'medium'

  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const match = remaining.match(pattern)
    if (match) remaining = remaining.replace(match[0], ' ')
    return match
  }

  const tags = Array.from(remaining.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu), (match) => match[1].toLowerCase())
  remaining = remaining.replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu, ' ')

  const priorityMatch = take(/\s!(high|medium|med|low|!)(?=\s)/i)
  if (priorityMatch) {
    const value = priorityMatch[1].toLowerCase()
    priority = value === 'low' ? 'low' : value === 'medium' || value === 'med' ? 'medium' : 'high'
  }

  const isoMatch = take(/\s(?:on\s+)?(\d{4}-\d{2}-\d{2})(?=\s)/i)
  if (isoMatch && isDateKey(isoMatch[1])) date = isoMatch[1]
  else if (take(/\s(?:by\s+|on\s+)?tomorrow(?=\s)/i)) date = toDateKey(addDays(now, 1))
  else if (take(/\s(?:by\s+|on\s+)?today(?=\s)/i)) date = toDateKey(now)
  else if (take(/\stonight(?=\s)/i)) {
    date = toDateKey(now)
    time = time ?? '20:00'
  } else if (take(/\snext\s+week(?=\s)/i)) date = toDateKey(addDays(now, 7))
  else {
    const inDays = take(/\sin\s+(\d{1,3})\s+days?(?=\s)/i)
    if (inDays) date = toDateKey(addDays(now, Number(inDays[1])))
    else {
      const weekdayMatch = take(new RegExp(`\\s(?:on\\s+|next\\s+)?(${WEEKDAYS.join('|')}|${WEEKDAY_SHORT.join('|')})(?=\\s)`, 'i'))
      if (weekdayMatch) {
        const word = weekdayMatch[1].toLowerCase()
        const target = WEEKDAYS.includes(word) ? WEEKDAYS.indexOf(word) : WEEKDAY_SHORT.indexOf(word)
        const offset = (target - now.getDay() + 7) % 7
        date = toDateKey(addDays(now, offset))
      }
    }
  }

  const clock = take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\s?(am|pm)?(?=\s)/i)
  if (clock) time = toTime(Number(clock[1]), Number(clock[2]), clock[3]) ?? time
  else {
    const short = take(/\s(?:at\s+)?(1[0-2]|0?[1-9])\s?(am|pm)(?=\s)/i)
    if (short) time = toTime(Number(short[1]), 0, short[2]) ?? time
    else {
      const bare = take(/\sat\s+(1[0-9]|2[0-3]|0?[0-9])(?=\s)/i)
      if (bare) {
        const hours = Number(bare[1])
        // "at 7" means the next sensible hour: afternoon for 1–6.
        time = toTime(hours >= 1 && hours <= 6 ? hours + 12 : hours, 0)
      }
    }
  }

  const title = remaining.replace(/\s+/g, ' ').trim()
  return { title: title || 'Untitled to-do', date, time, priority, tags }
}
