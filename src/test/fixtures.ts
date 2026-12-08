import type { Category, Goal, Habit, HabitLog, Occurrence, RoutineItem } from '../types/models'
import { DEFAULT_CATEGORIES } from '../db/defaults'

/** Monday 7 December 2026, used as "today" across tests. */
export const TODAY = '2026-12-07'

export const categories: Category[] = DEFAULT_CATEGORIES

export function item(overrides: Partial<RoutineItem> = {}): RoutineItem {
  return {
    id: 'item-1',
    title: 'Study',
    categoryId: 'cat-study',
    startTime: '09:00',
    endTime: '10:00',
    priority: 'medium',
    repeat: { kind: 'daily', startDate: '2026-01-01' },
    dayTypeIds: [],
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  }
}

export function occurrence(overrides: Partial<Occurrence> = {}): Occurrence {
  const date = overrides.date ?? TODAY
  const routineItemId = 'routineItemId' in overrides ? overrides.routineItemId : 'item-1'
  return {
    id: routineItemId ? `${routineItemId}@${date}` : `one-${date}-${Math.random()}`,
    date,
    routineItemId,
    title: 'Study',
    startTime: '09:00',
    endTime: '10:00',
    categoryId: 'cat-study',
    priority: 'medium',
    status: 'planned',
    ...overrides,
  }
}

export function habit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'habit-1',
    title: 'Drink water',
    kind: 'yes-no',
    target: 1,
    frequency: 'daily',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    timesPerWeek: 7,
    restDay: false,
    color: 'mint',
    startDate: '2026-11-01',
    order: 0,
    ...overrides,
  }
}

export function logs(habitId: string, dates: string[], value = 1): HabitLog[] {
  return dates.map((date) => ({ id: `${habitId}@${date}`, habitId, date, value }))
}

export function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal-1',
    title: 'Learn React',
    weeklyTargetHours: 5,
    milestones: [],
    color: 'lavender',
    createdAt: 0,
    ...overrides,
  }
}
