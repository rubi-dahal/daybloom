import type { CheckIn, DateKey, Habit, HabitLog, Occurrence, ReminderSettings } from '../types/models'
import { formatTime, inWindow, timeToMinutes } from './dates'
import { isHabitComplete, isScheduledDay } from './habits'

export interface DueReminder {
  key: string
  title: string
  body: string
  href: string
}

export function isQuietTime(nowMinutes: number, settings: Pick<ReminderSettings, 'quietStart' | 'quietEnd'>): boolean {
  return inWindow(nowMinutes, settings.quietStart, settings.quietEnd)
}

/**
 * Reminders that should show now. A key fires once per day; a snoozed key
 * comes back when its snooze ends. Nothing is due during quiet hours.
 */
export function computeDueReminders(params: {
  now: Date
  today: DateKey
  settings: ReminderSettings
  occurrences: Occurrence[]
  habits: Habit[]
  habitLogs: HabitLog[]
  checkIn?: CheckIn
  fired: Set<string>
  snoozedUntil: Record<string, number>
}): DueReminder[] {
  const { now, today, settings, occurrences, habits, habitLogs, checkIn, fired, snoozedUntil } = params
  if (!settings.enabled) return []
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (isQuietTime(minutes, settings)) return []

  const due: DueReminder[] = []
  const allowed = (key: string) => {
    const snooze = snoozedUntil[key]
    if (snooze !== undefined) return snooze <= now.getTime()
    return !fired.has(key)
  }

  for (const occurrence of occurrences) {
    if (occurrence.date !== today || occurrence.cancelled || occurrence.status !== 'planned') continue
    if (occurrence.reminderMinutes === null || occurrence.reminderMinutes === undefined) continue
    const start = timeToMinutes(occurrence.startTime)
    const lead = Math.max(0, occurrence.reminderMinutes)
    if (minutes < start - lead || minutes > start + 10) continue
    const key = `task:${occurrence.id}`
    if (!allowed(key)) continue
    const left = start - minutes
    due.push({
      key,
      title: occurrence.title,
      body: left > 0 ? `Starts in ${left} min, at ${formatTime(occurrence.startTime)}.` : `Starting now (${formatTime(occurrence.startTime)}).`,
      href: '/',
    })
  }

  for (const habit of habits) {
    if (habit.archived || !habit.reminderTime || !isScheduledDay(habit, today)) continue
    if (minutes < timeToMinutes(habit.reminderTime)) continue
    const value = habitLogs.find((log) => log.habitId === habit.id && log.date === today)?.value ?? 0
    if (isHabitComplete(habit, value)) continue
    const key = `habit:${habit.id}:${today}`
    if (!allowed(key)) continue
    due.push({ key, title: habit.title, body: 'A gentle nudge for today’s habit.', href: '/habits' })
  }

  if (minutes >= timeToMinutes(settings.nightCheckInTime) && !checkIn?.nightAt) {
    const key = `checkin:${today}`
    if (allowed(key)) due.push({ key, title: 'Night check-in', body: 'Take a minute to note how today went.', href: '/journal' })
  }
  return due
}
