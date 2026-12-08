import { db, type TableName } from './database'
import { mutate, updateSettings } from './actions'
import type { Suggestion } from '../lib/suggestions'
import type { Occurrence, RoutineItem } from '../types/models'
import { useAppStore } from '../store/appStore'

/** Applies a suggestion as one undoable change. */
export async function applySuggestion(suggestion: Suggestion): Promise<void> {
  const action = suggestion.action
  const now = Date.now()
  switch (action.type) {
    case 'moveItem':
      await mutate(`Moved: ${suggestion.title}`, { routineItems: [action.itemId] }, async () => {
        await db.routineItems.update(action.itemId, { startTime: action.startTime, endTime: action.endTime, updatedAt: now })
      })
      return
    case 'resizeItem':
      await mutate(`Changed: ${suggestion.title}`, { routineItems: [action.itemId] }, async () => {
        await db.routineItems.update(action.itemId, { endTime: action.endTime, updatedAt: now })
      })
      return
    case 'moveOccurrences': {
      const originals = (await db.occurrences.bulkGet(action.occurrenceIds)).filter((o): o is Occurrence => Boolean(o))
      const copies: Occurrence[] = originals.map((o) => ({ ...o, id: crypto.randomUUID(), date: action.toDate, routineItemId: undefined, detached: undefined, cancelled: undefined, status: 'planned' }))
      const todoIds = originals.map((o) => o.todoId).filter((id): id is string => Boolean(id))
      const scope: Partial<Record<TableName, string[]>> = { occurrences: [...action.occurrenceIds, ...copies.map((c) => c.id)], todos: todoIds }
      await mutate(`Moved ${copies.length} to tomorrow`, scope, async () => {
        for (const original of originals) {
          if (original.routineItemId) await db.occurrences.update(original.id, { cancelled: true, detached: true })
          else await db.occurrences.delete(original.id)
        }
        await db.occurrences.bulkPut(copies)
        for (const copy of copies) if (copy.todoId) await db.todos.update(copy.todoId, { date: action.toDate, occurrenceId: copy.id })
      })
      return
    }
    case 'setSleep': {
      const previous = useAppStore.getState().settings.sleepTime
      await mutate(`Sleep set to ${action.sleepTime}`, action.itemId ? { routineItems: [action.itemId] } : {}, async () => {
        if (action.itemId) await db.routineItems.update(action.itemId, { startTime: action.sleepTime, updatedAt: now })
        await updateSettings({ sleepTime: action.sleepTime })
      }, { toast: false })
      // Settings live outside the snapshot; restore them alongside the item.
      const entry = useAppStore.getState().popUndo()
      if (entry) {
        useAppStore.getState().pushUndo(entry.label, async () => {
          await entry.run()
          await updateSettings({ sleepTime: previous })
        })
        useAppStore.getState().toast({ message: entry.label, undoable: true })
      }
      return
    }
    case 'splitItem': {
      const item = await db.routineItems.get(action.itemId)
      if (!item) return
      const second: RoutineItem = { ...item, id: crypto.randomUUID(), title: `${item.title} (part 2)`, startTime: action.breakEnd, createdAt: now, updatedAt: now }
      const rest: RoutineItem = {
        ...item, id: crypto.randomUUID(), title: 'Break', categoryId: action.categoryId, priority: 'low', goalId: undefined, reminderMinutes: null, notes: undefined,
        startTime: action.firstEnd, endTime: action.breakEnd, createdAt: now, updatedAt: now,
      }
      await mutate(`Break added to ${item.title}`, { routineItems: [item.id, second.id, rest.id] }, async () => {
        await db.routineItems.update(item.id, { endTime: action.firstEnd, updatedAt: now })
        await db.routineItems.bulkPut([rest, second])
      })
      return
    }
    case 'addGoalBlock': {
      const occurrence: Occurrence = {
        id: crypto.randomUUID(), date: action.date, title: action.title, startTime: action.startTime, endTime: action.endTime,
        categoryId: action.categoryId, priority: 'medium', goalId: action.goalId, status: 'planned',
      }
      await mutate(`Added time for ${action.title}`, { occurrences: [occurrence.id] }, async () => { await db.occurrences.put(occurrence) })
      return
    }
  }
}

export async function dismissSuggestion(suggestion: Suggestion, today: string): Promise<void> {
  const settings = useAppStore.getState().settings
  const before = { ...settings.dismissedSuggestions }
  await updateSettings({ dismissedSuggestions: { ...before, [suggestion.id]: today } })
  useAppStore.getState().pushUndo('Suggestion dismissed', () => updateSettings({ dismissedSuggestions: before }))
  useAppStore.getState().toast({ message: 'Suggestion dismissed', undoable: true })
}
