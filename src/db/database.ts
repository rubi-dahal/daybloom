import Dexie, { type EntityTable } from 'dexie'
import type { CheckIn, DayType, Habit, HabitLog, Goal, Exam, FocusSession, Occurrence, RoutineItem, Settings, Todo } from '../types/models'

export class DayBloomDatabase extends Dexie {
  routineItems!: EntityTable<RoutineItem, 'id'>
  dayTypes!: EntityTable<DayType, 'id'>
  occurrences!: EntityTable<Occurrence, 'id'>
  habits!: EntityTable<Habit, 'id'>
  habitLogs!: EntityTable<HabitLog, 'id'>
  todos!: EntityTable<Todo, 'id'>
  goals!: EntityTable<Goal, 'id'>
  exams!: EntityTable<Exam, 'id'>
  focusSessions!: EntityTable<FocusSession, 'id'>
  checkIns!: EntityTable<CheckIn, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor() {
    super('DayBloom')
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
    this.version(2).stores({
      dayTypes: 'id, name',
    })
  }
}

export const db = new DayBloomDatabase()
