export type Category = 'Study' | 'College' | 'Work' | 'Health' | 'Personal' | 'Rest'
export type Priority = 'high' | 'medium' | 'low'
export type OccurrenceStatus = 'done' | 'partly' | 'skipped' | 'planned'

export interface RoutineItem {
  id: string
  title: string
  category: Category
  startTime: string
  endTime: string
  priority: Priority
  notes?: string
  linkedGoalId?: string
  reminderMinutes?: number
  repeatRule: 'daily' | 'weekdays' | 'interval'
  weekdays?: number[]
  intervalDays?: number
  startDate: string
  endDate?: string
}

export interface DayType {
  id: string
  name: 'College' | 'Holiday' | 'Exam' | 'Custom'
  color: string
  title?: string
  routineItemIds?: string[]
}

export interface Occurrence {
  id: string
  routineItemId: string
  date: string
  title: string
  startTime: string
  endTime: string
  category: Category
  priority: Priority
  status: OccurrenceStatus
  actualMinutes?: number
  notes?: string
}

export interface Habit {
  id: string
  title: string
  kind: 'yes-no' | 'count' | 'duration'
  target: number
  frequency: 'day' | 'week'
  restDayEnabled: boolean
  restWeekday?: number
}

export interface HabitLog {
  id: string
  habitId: string
  date: string
  value: number
  completed: boolean
}

export interface Todo {
  id: string
  title: string
  date: string
  time?: string
  priority: Priority
  completed: boolean
  subtasks: Array<{ id: string; title: string; completed: boolean }>
}

export interface Goal {
  id: string
  title: string
  deadline: string
  weeklyTargetHours: number
  milestones: Array<{ id: string; title: string; done: boolean }>
}

export interface Exam {
  id: string
  title: string
  date: string
  chapters: Array<{ id: string; title: string; done: boolean }>
}

export interface FocusSession {
  id: string
  occurrenceId?: string
  startedAt: number
  elapsedSeconds: number
  completed: boolean
}

export interface CheckIn {
  id: string
  date: string
  sleepTime?: string
  wakeTime?: string
  energy?: number
  mood?: number
  priorities: string[]
  wentWell?: string
  changeTomorrow?: string
}

export interface Settings {
  id: 'settings'
  name: string
  wakeTime: string
  sleepTime: string
  theme: 'light' | 'dark' | 'system'
  weekStartsOn: 0 | 1
  motivationEnabled: boolean
  nepaliDateEnabled: boolean
  remindersEnabled?: boolean
  quietHoursStart?: string
  quietHoursEnd?: string
}
