import { db } from './database'
import { toDateKey } from '../lib/dates'
import type { FocusTarget } from '../lib/focusTimer'
import type { FocusSession } from '../types/models'

/**
 * Saves a focus session and adds its minutes to the linked task, so time is
 * recorded without any extra step. Sessions under a minute are not saved.
 */
export async function recordFocusSession(params: {
  target: FocusTarget | null
  mode: FocusSession['mode']
  startedAt: number
  endedAt: number
  seconds: number
}): Promise<FocusSession | null> {
  if (params.seconds < 60) return null
  const session: FocusSession = {
    id: crypto.randomUUID(),
    date: toDateKey(new Date(params.startedAt)),
    startedAt: params.startedAt,
    endedAt: params.endedAt,
    seconds: Math.round(params.seconds),
    mode: params.mode,
    title: params.target?.title ?? 'Free focus',
    occurrenceId: params.target?.occurrenceId,
    todoId: params.target?.todoId,
    goalId: params.target?.goalId,
  }
  await db.transaction('rw', [db.focusSessions, db.occurrences], async () => {
    await db.focusSessions.put(session)
    if (session.occurrenceId) {
      const occurrence = await db.occurrences.get(session.occurrenceId)
      if (occurrence) {
        await db.occurrences.update(occurrence.id, {
          actualMinutes: (occurrence.actualMinutes ?? 0) + Math.round(session.seconds / 60),
        })
      }
    }
  })
  return session
}
