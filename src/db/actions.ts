import type { Table } from 'dexie'
import { db, type TableName } from './database'
import { normalizeSettings } from './defaults'
import { useAppStore, withUndo } from '../store/appStore'
import type { DateKey, Occurrence, OccurrenceStatus, RoutineItem, Settings, Todo } from '../types/models'
import { addDaysKey, minutesToTime, toDateKey } from '../lib/dates'
import { planOccurrenceSync, resolveDayTypeId } from '../lib/routine'

type Snapshot = Array<{ table: TableName; key: string; value: unknown }>

function tableOf(name: TableName): Table<unknown, string> {
  return db.table(name) as Table<unknown, string>
}

async function capture(scope: Partial<Record<TableName, string[]>>): Promise<Snapshot> {
  const snapshot: Snapshot = []
  for (const [name, keys] of Object.entries(scope) as Array<[TableName, string[]]>) {
    const rows = await tableOf(name).bulkGet(keys)
    keys.forEach((key, index) => snapshot.push({ table: name, key, value: rows[index] }))
  }
  return snapshot
}

async function restore(snapshot: Snapshot): Promise<void> {
  const names = [...new Set(snapshot.map((entry) => entry.table))]
  await db.transaction('rw', names.map((name) => tableOf(name)), async () => {
    for (const entry of snapshot) {
      if (entry.value === undefined) await tableOf(entry.table).delete(entry.key)
      else await tableOf(entry.table).put(entry.value)
    }
  })
}

/**
 * Runs a change and records an undo step restoring every row named in
 * `scope` (rows that did not exist are deleted again on undo).
 */
export async function mutate(
  label: string,
  scope: Partial<Record<TableName, string[]>>,
  change: () => Promise<void>,
  options: { toast?: boolean } = {},
): Promise<void> {
  const snapshot = await capture(scope)
  await change()
  if (options.toast === false) useAppStore.getState().pushUndo(label, () => restore(snapshot))
  else withUndo(label, () => restore(snapshot))
}

export async function loadSettings(): Promise<Settings> {
  const saved = await db.settings.get('settings')
  return normalizeSettings(saved)
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const next = normalizeSettings({ ...useAppStore.getState().settings, ...patch })
  useAppStore.getState().setSettingsLocal(next)
  await db.settings.put(next)
}

/** Creates, refreshes or removes the occurrences for one date. */
export async function syncDate(date: DateKey, today: DateKey = toDateKey()): Promise<void> {
  await db.transaction('rw', [db.routineItems, db.occurrences, db.dayTypes, db.dayAssignments], async () => {
    const [items, existing, dayTypes, assignments] = await Promise.all([
      db.routineItems.toArray(),
      db.occurrences.where('date').equals(date).toArray(),
      db.dayTypes.toArray(),
      db.dayAssignments.where('date').equals(date).toArray(),
    ])
    const plan = planOccurrenceSync({ date, today, items, existing, dayTypeId: resolveDayTypeId(date, dayTypes, assignments) })
    if (plan.put.length) await db.occurrences.bulkPut(plan.put)
    if (plan.remove.length) await db.occurrences.bulkDelete(plan.remove)
  })
}

const STATUS_LABEL: Record<OccurrenceStatus, string> = { done: 'done', partly: 'partly done', skipped: 'skipped', planned: 'not marked' }

export async function setOccurrenceStatus(occurrence: Occurrence, status: OccurrenceStatus): Promise<void> {
  const next = occurrence.status === status ? 'planned' : status
  const scope: Partial<Record<TableName, string[]>> = { occurrences: [occurrence.id] }
  if (occurrence.todoId) scope.todos = [occurrence.todoId]
  await mutate(`${occurrence.title} marked ${STATUS_LABEL[next]}`, scope, async () => {
    await db.occurrences.update(occurrence.id, { status: next, markedAt: next === 'planned' ? undefined : Date.now() })
    if (occurrence.todoId) {
      const done = next === 'done'
      await db.todos.update(occurrence.todoId, { completed: done, completedAt: done ? Date.now() : undefined })
    }
  })
}

/** Changes one date's occurrence only. Series edits no longer overwrite it. */
export async function updateOccurrenceForDay(occurrence: Occurrence, patch: Partial<Occurrence>, label: string): Promise<void> {
  const scope: Partial<Record<TableName, string[]>> = { occurrences: [occurrence.id] }
  const todoTimeChanged = occurrence.todoId && patch.startTime && patch.startTime !== occurrence.startTime
  if (todoTimeChanged) scope.todos = [occurrence.todoId!]
  await mutate(label, scope, async () => {
    await db.occurrences.update(occurrence.id, { ...patch, detached: occurrence.routineItemId ? true : occurrence.detached })
    if (todoTimeChanged) await db.todos.update(occurrence.todoId!, { time: patch.startTime })
  })
}

export async function skipOccurrenceThisDay(occurrence: Occurrence): Promise<void> {
  await mutate(`${occurrence.title} removed from this day`, { occurrences: [occurrence.id] }, async () => {
    await db.occurrences.update(occurrence.id, { cancelled: true, detached: true })
  })
}

export async function restoreOccurrenceThisDay(occurrence: Occurrence): Promise<void> {
  await mutate(`${occurrence.title} back on this day`, { occurrences: [occurrence.id] }, async () => {
    await db.occurrences.update(occurrence.id, { cancelled: false })
  })
}

export async function deleteOneOff(occurrence: Occurrence): Promise<void> {
  const scope: Partial<Record<TableName, string[]>> = { occurrences: [occurrence.id] }
  if (occurrence.todoId) scope.todos = [occurrence.todoId]
  await mutate(`${occurrence.title} removed`, scope, async () => {
    await db.occurrences.delete(occurrence.id)
    if (occurrence.todoId) await db.todos.update(occurrence.todoId, { occurrenceId: undefined, time: undefined })
  })
}

export function newOneOff(params: { date: DateKey; title: string; startMinutes: number; minutes: number; categoryId: string; priority?: Occurrence['priority']; goalId?: string; todoId?: string }): Occurrence {
  return {
    id: crypto.randomUUID(),
    date: params.date,
    title: params.title,
    startTime: minutesToTime(params.startMinutes),
    endTime: minutesToTime(params.startMinutes + params.minutes),
    categoryId: params.categoryId,
    priority: params.priority ?? 'medium',
    goalId: params.goalId,
    todoId: params.todoId,
    status: 'planned',
  }
}

export async function addOneOff(occurrence: Occurrence, label = `${occurrence.title} added`): Promise<void> {
  await mutate(label, { occurrences: [occurrence.id] }, async () => {
    await db.occurrences.put(occurrence)
  })
}

/** Places a to-do on the timeline as a block for its date. */
export async function scheduleTodo(todo: Todo, date: DateKey, startMinutes: number, categoryId: string, minutes = 30): Promise<void> {
  const existing = todo.occurrenceId ? await db.occurrences.get(todo.occurrenceId) : undefined
  const occurrence: Occurrence = existing
    ? { ...existing, date, startTime: minutesToTime(startMinutes), endTime: minutesToTime(startMinutes + minutes) }
    : newOneOff({ date, title: todo.title, startMinutes, minutes, categoryId, priority: todo.priority, todoId: todo.id })
  await mutate(`${todo.title} placed at ${occurrence.startTime}`, { occurrences: [occurrence.id], todos: [todo.id] }, async () => {
    await db.occurrences.put(occurrence)
    await db.todos.update(todo.id, { date, time: occurrence.startTime, occurrenceId: occurrence.id })
  })
}

export async function saveRoutineItem(item: RoutineItem, isNew: boolean): Promise<void> {
  const next = { ...item, title: item.title.trim(), updatedAt: Date.now() }
  await mutate(isNew ? `${next.title} added` : `${next.title} saved`, { routineItems: [item.id] }, async () => {
    await db.routineItems.put(next)
  })
}

export async function deleteRoutineItem(item: RoutineItem): Promise<void> {
  await mutate(`${item.title} deleted`, { routineItems: [item.id] }, async () => {
    await db.routineItems.delete(item.id)
  })
}

export async function setTodoCompleted(todo: Todo, completed: boolean): Promise<void> {
  const scope: Partial<Record<TableName, string[]>> = { todos: [todo.id] }
  if (todo.occurrenceId) scope.occurrences = [todo.occurrenceId]
  await mutate(completed ? `${todo.title} done` : `${todo.title} reopened`, scope, async () => {
    await db.todos.update(todo.id, { completed, completedAt: completed ? Date.now() : undefined })
    if (todo.occurrenceId) {
      await db.occurrences.update(todo.occurrenceId, { status: completed ? 'done' : 'planned', markedAt: completed ? Date.now() : undefined })
    }
  })
}

export async function rescheduleTodo(todo: Todo, date: DateKey): Promise<void> {
  const scope: Partial<Record<TableName, string[]>> = { todos: [todo.id] }
  if (todo.occurrenceId) scope.occurrences = [todo.occurrenceId]
  await mutate(`${todo.title} moved`, scope, async () => {
    await db.todos.update(todo.id, { date })
    if (todo.occurrenceId) await db.occurrences.update(todo.occurrenceId, { date })
  })
}

export function tomorrowKey(): DateKey {
  return addDaysKey(toDateKey(), 1)
}
