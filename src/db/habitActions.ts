import { db } from './database'
import { mutate } from './actions'
import { habitLogId, isHabitComplete } from '../lib/habits'
import type { CheckIn, DateKey, Habit, Priority3 } from '../types/models'

export async function setHabitValue(habit: Habit, date: DateKey, value: number): Promise<void> {
  const id = habitLogId(habit.id, date)
  const safe = Math.max(0, Math.round(value))
  const complete = isHabitComplete(habit, safe)
  await mutate(complete ? `${habit.title} complete` : `${habit.title} updated`, { habitLogs: [id] }, async () => {
    if (safe === 0) await db.habitLogs.delete(id)
    else await db.habitLogs.put({ id, habitId: habit.id, date, value: safe })
  }, { toast: complete })
}

export function emptyCheckIn(date: DateKey): CheckIn {
  return { id: date, date, priorities: [] }
}

export async function updateCheckIn(date: DateKey, patch: Partial<CheckIn>, label = 'Check-in saved', toast = true): Promise<void> {
  await mutate(label, { checkIns: [date] }, async () => {
    const current = (await db.checkIns.get(date)) ?? emptyCheckIn(date)
    await db.checkIns.put({ ...current, ...patch, id: date, date })
  }, { toast })
}

export async function savePriorities(date: DateKey, priorities: Priority3[], label: string): Promise<void> {
  await updateCheckIn(date, { priorities: priorities.slice(0, 3) }, label, false)
}
