import type { CheckIn, DateKey, FocusSession, Habit, HabitLog, Occurrence, RoutineItem, Todo } from '../types/models'
import { addDaysKey } from './dates'
import { calculateDayScore, isTracked } from './dayScore'
import { calculateStreak, isHabitComplete, isScheduledDay } from './habits'

export const POINTS = { done: 10, partly: 5, habit: 5, todo: 3, focus25: 5, checkIn: 2 }
export const POINTS_PER_LEVEL = 250
export const DAYS_PER_FLOWER = 5

export interface Badge {
  id: string
  name: string
  description: string
  earned: boolean
}

export interface MotivationState {
  points: number
  level: number
  levelProgress: number
  badges: Badge[]
  bloomDays: number
  flowers: number
  /** 0–4 growth of the plant in progress. */
  growing: number
  resting: boolean
  lastBloom: DateKey | null
}

export interface MotivationInput {
  today: DateKey
  occurrences: Occurrence[]
  habits: Habit[]
  habitLogs: HabitLog[]
  todos: Todo[]
  sessions: FocusSession[]
  checkIns: CheckIn[]
  items: RoutineItem[]
  weekStartsOn: number
}

/**
 * Points, levels, badges and the garden are all derived from what you've
 * recorded, so they can't drift. The garden only grows: a day without
 * progress pauses it, it never loses flowers.
 */
export function computeMotivation(input: MotivationInput): MotivationState {
  const live = input.occurrences.filter((occurrence) => !occurrence.cancelled)
  const habitById = new Map(input.habits.map((habit) => [habit.id, habit]))
  const completedHabitLogs = input.habitLogs.filter((log) => {
    const habit = habitById.get(log.habitId)
    return habit && isHabitComplete(habit, log.value)
  })

  const focusRounds = input.sessions.reduce((sum, session) => sum + Math.floor(session.seconds / 1500), 0)
  const checkInParts = input.checkIns.reduce((sum, entry) => sum + (entry.morningAt ? 1 : 0) + (entry.nightAt ? 1 : 0), 0)
  const points = live.filter((o) => o.status === 'done').length * POINTS.done
    + live.filter((o) => o.status === 'partly').length * POINTS.partly
    + completedHabitLogs.length * POINTS.habit
    + input.todos.filter((todo) => todo.completed).length * POINTS.todo
    + focusRounds * POINTS.focus25
    + checkInParts * POINTS.checkIn

  // A bloom day: half or more of the day's plan done, or every scheduled habit done.
  const byDate = new Map<DateKey, Occurrence[]>()
  for (const occurrence of live) byDate.set(occurrence.date, [...(byDate.get(occurrence.date) ?? []), occurrence])
  const dates = new Set<DateKey>([...byDate.keys(), ...completedHabitLogs.map((log) => log.date)])
  const bloomDates: DateKey[] = []
  let perfectDay = false
  for (const date of dates) {
    if (date > input.today) continue
    const list = byDate.get(date) ?? []
    const score = isTracked(list) ? calculateDayScore(list) : null
    if (score === 100) perfectDay = true
    const scheduledHabits = input.habits.filter((habit) => habit.frequency === 'daily' && isScheduledDay(habit, date))
    const allHabits = scheduledHabits.length > 0 && scheduledHabits.every((habit) => completedHabitLogs.some((log) => log.habitId === habit.id && log.date === date))
    if ((score !== null && score >= 50) || allHabits) bloomDates.push(date)
  }
  bloomDates.sort()
  const lastBloom = bloomDates.at(-1) ?? null
  const resting = bloomDates.length > 0 && lastBloom !== input.today && lastBloom !== addDaysKey(input.today, -1)

  const focusHours = input.sessions.reduce((sum, session) => sum + session.seconds, 0) / 3600
  const bestStreak = input.habits.reduce((max, habit) => Math.max(max, calculateStreak(habit, input.habitLogs, input.today, input.weekStartsOn).best), 0)
  const nights = input.checkIns.filter((entry) => entry.nightAt).length

  const badges: Badge[] = [
    { id: 'first-step', name: 'First step', description: 'Mark your first block done.', earned: live.some((o) => o.status === 'done') },
    { id: 'planner', name: 'Planner', description: 'Build a routine with 5 blocks.', earned: input.items.length >= 5 },
    { id: 'perfect-day', name: 'Full bloom', description: 'Finish every block of a day.', earned: perfectDay },
    { id: 'streak-7', name: 'Steady week', description: 'Reach a 7-day habit streak.', earned: bestStreak >= 7 },
    { id: 'streak-30', name: 'Deep roots', description: 'Reach a 30-day habit streak.', earned: bestStreak >= 30 },
    { id: 'focus-5', name: 'In the zone', description: 'Focus for 5 hours in total.', earned: focusHours >= 5 },
    { id: 'focus-25', name: 'Flow keeper', description: 'Focus for 25 hours in total.', earned: focusHours >= 25 },
    { id: 'journal-7', name: 'Reflective', description: 'Write 7 night check-ins.', earned: nights >= 7 },
    { id: 'garden-14', name: 'Gardener', description: 'Have 14 bloom days.', earned: bloomDates.length >= 14 },
  ]

  return {
    points,
    level: Math.floor(points / POINTS_PER_LEVEL) + 1,
    levelProgress: (points % POINTS_PER_LEVEL) / POINTS_PER_LEVEL,
    badges,
    bloomDays: bloomDates.length,
    flowers: Math.floor(bloomDates.length / DAYS_PER_FLOWER),
    growing: bloomDates.length % DAYS_PER_FLOWER,
    resting,
    lastBloom,
  }
}
