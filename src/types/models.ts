/**
 * DayBloom application models.
 *
 * SCHEMA_VERSION matches the newest Dexie version in `src/db/database.ts`.
 * When a model changes shape, bump both and add a migration there.
 */
export const SCHEMA_VERSION = 3

/** Local calendar date, `yyyy-MM-dd`. Never derived from `toISOString()`. */
export type DateKey = string
/** Local wall-clock time, `HH:mm` (24 hour). */
export type TimeHM = string

export type Priority = 'high' | 'medium' | 'low'
export type OccurrenceStatus = 'planned' | 'done' | 'partly' | 'skipped'
export type AccentName = 'lavender' | 'mint' | 'peach' | 'sky' | 'pink' | 'stone'

export interface Category {
  id: string
  name: string
  color: AccentName
  order: number
}

export type RepeatKind = 'once' | 'daily' | 'weekdays' | 'interval'

export interface RepeatRule {
  kind: RepeatKind
  /** 0 = Sunday … 6 = Saturday. Used when kind is `weekdays`. */
  weekdays?: number[]
  /** Used when kind is `interval`: every N days counted from startDate. */
  intervalDays?: number
  startDate: DateKey
  endDate?: DateKey
}

/** The repeating plan. Editing it never rewrites past occurrences. */
export interface RoutineItem {
  id: string
  title: string
  categoryId: string
  startTime: TimeHM
  /** May be earlier than startTime: the block then crosses midnight. */
  endTime: TimeHM
  priority: Priority
  notes?: string
  goalId?: string
  /** Minutes before start to remind. `null`/undefined = no reminder. */
  reminderMinutes?: number | null
  repeat: RepeatRule
  /** Empty = shown on every day type. */
  dayTypeIds: string[]
  createdAt: number
  updatedAt: number
}

export interface DayType {
  id: string
  name: string
  color: AccentName
  /** Weekdays that use this day type unless a date is assigned otherwise. */
  defaultWeekdays: number[]
  order: number
}

/** Explicit day type for one date, overriding the weekday default. */
export interface DayAssignment {
  date: DateKey
  dayTypeId: string | null
}

export interface TemplateBlock {
  title: string
  categoryName: string
  startTime: TimeHM
  endTime: TimeHM
  priority: Priority
  notes?: string
}

export interface DayTemplate {
  id: string
  name: string
  blocks: TemplateBlock[]
  createdAt: number
}

/**
 * One date's record. Stores its own copy of title, times and category so
 * later edits to the RoutineItem never change history.
 */
export interface Occurrence {
  /** `${routineItemId}@${date}` for routine blocks, a UUID for one-off blocks. */
  id: string
  date: DateKey
  routineItemId?: string
  todoId?: string
  title: string
  startTime: TimeHM
  endTime: TimeHM
  categoryId: string
  priority: Priority
  goalId?: string
  reminderMinutes?: number | null
  notes?: string
  status: OccurrenceStatus
  /** Removed from this date only ("skip this day" in the builder). Not scored. */
  cancelled?: boolean
  /** Changed for this date only; series edits no longer overwrite it. */
  detached?: boolean
  actualMinutes?: number
  markedAt?: number
}

export type HabitKind = 'yes-no' | 'count' | 'duration'

export interface Habit {
  id: string
  title: string
  kind: HabitKind
  /** Amount needed on a day for it to count: 1 for yes/no, glasses, minutes… */
  target: number
  unit?: string
  frequency: 'daily' | 'weekly'
  /** Scheduled weekdays for daily habits. */
  weekdays: number[]
  /** Days needed per week for weekly habits. */
  timesPerWeek: number
  /** One missed scheduled day per week does not break the streak. */
  restDay: boolean
  color: AccentName
  reminderTime?: TimeHM
  /** First date the habit is tracked. */
  startDate: DateKey
  archived?: boolean
  order: number
}

export interface HabitLog {
  /** `${habitId}@${date}` */
  id: string
  habitId: string
  date: DateKey
  value: number
}

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Todo {
  id: string
  title: string
  date: DateKey
  time?: TimeHM
  priority: Priority
  completed: boolean
  completedAt?: number
  subtasks: Subtask[]
  tags: string[]
  notes?: string
  /** Set when the to-do has been placed on the timeline. */
  occurrenceId?: string
  createdAt: number
}

export interface Milestone {
  id: string
  title: string
  done: boolean
}

export interface Goal {
  id: string
  title: string
  deadline?: DateKey
  weeklyTargetHours: number
  milestones: Milestone[]
  color: AccentName
  createdAt: number
  archived?: boolean
}

export interface Chapter {
  id: string
  title: string
  done: boolean
}

export interface Exam {
  id: string
  title: string
  date: DateKey
  chapters: Chapter[]
  minutesPerChapter: number
  goalId?: string
  createdAt: number
}

export interface FocusSession {
  id: string
  date: DateKey
  startedAt: number
  endedAt: number
  seconds: number
  mode: 'pomodoro' | 'stopwatch'
  title: string
  occurrenceId?: string
  todoId?: string
  goalId?: string
}

export interface Priority3 {
  id: string
  text: string
  done: boolean
}

export interface CheckIn {
  /** Same as date: one check-in per day. */
  id: DateKey
  date: DateKey
  sleepTime?: TimeHM
  wakeTime?: TimeHM
  energy?: number
  priorities: Priority3[]
  mood?: number
  wentWell?: string
  changeTomorrow?: string
  morningAt?: number
  nightAt?: number
}

export interface ReminderSettings {
  enabled: boolean
  /** Used when a block asks for the default reminder. */
  defaultLeadMinutes: number
  nightCheckInTime: TimeHM
  quietStart: TimeHM
  quietEnd: TimeHM
  snoozeMinutes: number
}

export interface Settings {
  id: 'settings'
  name: string
  wakeTime: TimeHM
  sleepTime: TimeHM
  workStart?: TimeHM
  workEnd?: TimeHM
  theme: 'light' | 'dark' | 'system'
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6
  motivationEnabled: boolean
  nepaliDateEnabled: boolean
  reminders: ReminderSettings
  pomodoroFocusMinutes: number
  pomodoroBreakMinutes: number
  onboarded: boolean
  lastBackupAt?: number
  backupReminderSnoozedUntil?: number
  /** Suggestion id → date it was dismissed. */
  dismissedSuggestions: Record<string, DateKey>
}

export interface BackupFile {
  app: 'DayBloom'
  schemaVersion: number
  exportedAt: string
  data: {
    categories: Category[]
    routineItems: RoutineItem[]
    dayTypes: DayType[]
    dayAssignments: DayAssignment[]
    templates: DayTemplate[]
    occurrences: Occurrence[]
    habits: Habit[]
    habitLogs: HabitLog[]
    todos: Todo[]
    goals: Goal[]
    exams: Exam[]
    focusSessions: FocusSession[]
    checkIns: CheckIn[]
    settings: Settings[]
  }
}
