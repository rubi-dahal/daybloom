import Dexie, { type EntityTable, type Transaction } from 'dexie'
import type {
  Category, CheckIn, DayAssignment, DayTemplate, DayType, Exam, FocusSession, Goal, Habit, HabitLog,
  Occurrence, RoutineItem, Settings, Todo,
} from '../types/models'
import { toDateKey } from '../lib/dates'
import { DEFAULT_CATEGORIES, DEFAULT_DAY_TYPES, defaultSettings } from './defaults'

export class DayBloomDatabase extends Dexie {
  categories!: EntityTable<Category, 'id'>
  routineItems!: EntityTable<RoutineItem, 'id'>
  dayTypes!: EntityTable<DayType, 'id'>
  dayAssignments!: EntityTable<DayAssignment, 'date'>
  templates!: EntityTable<DayTemplate, 'id'>
  occurrences!: EntityTable<Occurrence, 'id'>
  habits!: EntityTable<Habit, 'id'>
  habitLogs!: EntityTable<HabitLog, 'id'>
  todos!: EntityTable<Todo, 'id'>
  goals!: EntityTable<Goal, 'id'>
  exams!: EntityTable<Exam, 'id'>
  focusSessions!: EntityTable<FocusSession, 'id'>
  checkIns!: EntityTable<CheckIn, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor(name = 'DayBloom') {
    super(name)

    // Version 1 and 2: the original scaffold schema. Kept so old browsers upgrade.
    this.version(1).stores({
      routineItems: 'id, startDate, category',
      dayTypes: 'id, name',
      occurrences: 'id, routineItemId, date, status',
      habits: 'id',
      habitLogs: 'id, habitId, date',
      todos: 'id, date, completed',
      goals: 'id, deadline',
      exams: 'id, date',
      focusSessions: 'id, occurrenceId, startedAt',
      checkIns: 'id, date',
      settings: 'id',
    })
    this.version(2).stores({ dayTypes: 'id, name' })

    // Version 3: categories as records, day types assignable to dates,
    // templates, deterministic occurrence and habit log ids.
    this.version(3).stores({
      categories: 'id, order',
      routineItems: 'id, categoryId, goalId',
      dayTypes: 'id, order',
      dayAssignments: 'date',
      templates: 'id',
      occurrences: 'id, date, routineItemId, todoId, goalId, status',
      habits: 'id, order',
      habitLogs: 'id, habitId, date, [habitId+date]',
      todos: 'id, date, completed',
      goals: 'id',
      exams: 'id, date',
      focusSessions: 'id, date, occurrenceId, goalId, startedAt',
      checkIns: 'id, date',
      settings: 'id',
    }).upgrade((tx) => migrateToV3(tx))

    this.on('populate', (tx) => {
      void tx.table('categories').bulkAdd(DEFAULT_CATEGORIES)
      void tx.table('dayTypes').bulkAdd(DEFAULT_DAY_TYPES)
      void tx.table('settings').add(defaultSettings())
    })
  }
}

type Legacy = Record<string, unknown>

const LEGACY_CATEGORY_IDS: Record<string, string> = {
  Study: 'cat-study',
  College: 'cat-college',
  Work: 'cat-work',
  Health: 'cat-health',
  Personal: 'cat-personal',
  Rest: 'cat-rest',
}

function legacyCategoryId(value: unknown): string {
  return LEGACY_CATEGORY_IDS[String(value)] ?? 'cat-personal'
}

/** v1/v2 → v3. Exported for tests. */
export async function migrateToV3(tx: Transaction): Promise<void> {
  const now = Date.now()
  await tx.table('categories').bulkPut(DEFAULT_CATEGORIES)

  await tx.table('routineItems').toCollection().modify((item: Legacy) => {
    const rule = String(item.repeatRule ?? 'daily')
    item.categoryId = legacyCategoryId(item.category)
    item.repeat = {
      kind: rule === 'weekdays' ? 'weekdays' : rule === 'interval' ? 'interval' : 'daily',
      weekdays: item.weekdays ?? [1, 2, 3, 4, 5],
      intervalDays: item.intervalDays ?? 1,
      startDate: item.startDate ?? toDateKey(),
      endDate: item.endDate,
    }
    item.goalId = item.linkedGoalId
    item.dayTypeIds = []
    item.createdAt = now
    item.updatedAt = now
    delete item.category
    delete item.repeatRule
    delete item.weekdays
    delete item.intervalDays
    delete item.startDate
    delete item.endDate
    delete item.linkedGoalId
  })

  // The scaffold stored "saved templates" in dayTypes. Move them to templates.
  const oldTypes = (await tx.table('dayTypes').toArray()) as Legacy[]
  const items = (await tx.table('routineItems').toArray()) as RoutineItem[]
  const categoryName = (id: string) => DEFAULT_CATEGORIES.find((category) => category.id === id)?.name ?? 'Personal'
  const templates: DayTemplate[] = oldTypes
    .filter((type) => Array.isArray(type.routineItemIds))
    .map((type) => ({
      id: String(type.id),
      name: String(type.title ?? type.name ?? 'Saved day'),
      createdAt: now,
      blocks: items
        .filter((item) => (type.routineItemIds as string[]).includes(item.id))
        .map((item) => ({
          title: item.title,
          categoryName: categoryName(item.categoryId),
          startTime: item.startTime,
          endTime: item.endTime,
          priority: item.priority,
          notes: item.notes,
        })),
    }))
  await tx.table('templates').bulkPut(templates)
  await tx.table('dayTypes').clear()
  await tx.table('dayTypes').bulkPut(DEFAULT_DAY_TYPES)

  await tx.table('occurrences').toCollection().modify((occurrence: Legacy) => {
    occurrence.categoryId = legacyCategoryId(occurrence.category)
    delete occurrence.category
  })

  await tx.table('habits').toCollection().modify((habit: Legacy, ref) => {
    const weekly = habit.frequency === 'week'
    const target = Number(habit.target ?? 1)
    const value: Habit = {
      id: String(habit.id),
      title: String(habit.title ?? 'Habit'),
      kind: (habit.kind as Habit['kind']) ?? 'yes-no',
      target: weekly ? 1 : Math.max(1, target),
      frequency: weekly ? 'weekly' : 'daily',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      timesPerWeek: weekly ? Math.max(1, target) : 7,
      restDay: Boolean(habit.restDayEnabled),
      color: 'mint',
      startDate: toDateKey(),
      order: 0,
    }
    ref.value = value
  })

  const logs = (await tx.table('habitLogs').toArray()) as Legacy[]
  await tx.table('habitLogs').clear()
  const rekeyed = new Map<string, HabitLog>()
  for (const log of logs) {
    const habitId = String(log.habitId)
    const date = String(log.date)
    rekeyed.set(`${habitId}@${date}`, { id: `${habitId}@${date}`, habitId, date, value: Number(log.value ?? 0) })
  }
  await tx.table('habitLogs').bulkPut([...rekeyed.values()])
  // Habits start tracking from their earliest log.
  for (const log of rekeyed.values()) {
    await tx.table('habits').where('id').equals(log.habitId).modify((habit: Habit) => {
      if (log.date < habit.startDate) habit.startDate = log.date
    })
  }

  await tx.table('todos').toCollection().modify((todo: Legacy) => {
    todo.tags = todo.tags ?? []
    todo.subtasks = (todo.subtasks as Legacy[] | undefined)?.map((subtask) => ({ id: subtask.id, title: subtask.title, done: Boolean(subtask.completed ?? subtask.done) })) ?? []
    todo.createdAt = now
  })

  await tx.table('goals').toCollection().modify((goal: Legacy) => {
    goal.color = 'lavender'
    goal.createdAt = now
    goal.milestones = goal.milestones ?? []
  })

  await tx.table('exams').toCollection().modify((exam: Legacy) => {
    exam.minutesPerChapter = 45
    exam.chapters = exam.chapters ?? []
    exam.createdAt = now
  })

  await tx.table('focusSessions').toCollection().modify((session: Legacy) => {
    const startedAt = Number(session.startedAt ?? now)
    const seconds = Number(session.elapsedSeconds ?? 0)
    session.date = toDateKey(new Date(startedAt))
    session.seconds = seconds
    session.endedAt = startedAt + seconds * 1000
    session.mode = 'pomodoro'
    session.title = 'Focus session'
    delete session.elapsedSeconds
    delete session.completed
  })

  const checkIns = (await tx.table('checkIns').toArray()) as Legacy[]
  await tx.table('checkIns').clear()
  await tx.table('checkIns').bulkPut(checkIns.map((checkIn) => ({
    ...checkIn,
    id: String(checkIn.date),
    priorities: ((checkIn.priorities as unknown[]) ?? []).map((text, index) => (
      typeof text === 'string' ? { id: `p${index}`, text, done: false } : text
    )),
  })))

  const saved = (await tx.table('settings').get('settings')) as Legacy | undefined
  const defaults = defaultSettings()
  await tx.table('settings').put({
    ...defaults,
    name: typeof saved?.name === 'string' && saved.name !== 'Alex' ? saved.name : '',
    wakeTime: (saved?.wakeTime as string) ?? defaults.wakeTime,
    sleepTime: (saved?.sleepTime as string) ?? defaults.sleepTime,
    theme: (saved?.theme as Settings['theme']) ?? defaults.theme,
    weekStartsOn: (saved?.weekStartsOn as Settings['weekStartsOn']) ?? defaults.weekStartsOn,
    motivationEnabled: (saved?.motivationEnabled as boolean) ?? true,
    nepaliDateEnabled: (saved?.nepaliDateEnabled as boolean) ?? false,
    onboarded: items.length > 0,
    reminders: {
      ...defaults.reminders,
      enabled: Boolean(saved?.remindersEnabled),
      quietStart: (saved?.quietHoursStart as string) ?? defaults.reminders.quietStart,
      quietEnd: (saved?.quietHoursEnd as string) ?? defaults.reminders.quietEnd,
    },
  } satisfies Settings)
}

export const db = new DayBloomDatabase()

export const ALL_TABLES = [
  'categories', 'routineItems', 'dayTypes', 'dayAssignments', 'templates', 'occurrences', 'habits',
  'habitLogs', 'todos', 'goals', 'exams', 'focusSessions', 'checkIns', 'settings',
] as const

export type TableName = typeof ALL_TABLES[number]
