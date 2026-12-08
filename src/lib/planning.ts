import type { CheckIn, DateKey, Exam, FocusSession, Goal, Occurrence } from '../types/models'
import { addDaysKey, daysBetween, durationMinutes, weekStartKey } from './dates'
import { STATUS_VALUE } from './dayScore'

/**
 * Minutes a block contributes to its goal: tracked focus time when there is
 * some, otherwise its planned length weighted by status (done 1, partly 0.5).
 */
export function occurrenceMinutesTowardGoal(occurrence: Occurrence): number {
  if (occurrence.cancelled) return 0
  if (occurrence.actualMinutes && occurrence.actualMinutes > 0) return occurrence.actualMinutes
  return durationMinutes(occurrence.startTime, occurrence.endTime) * STATUS_VALUE[occurrence.status]
}

/** Hours logged toward a goal between two dates (inclusive). */
export function goalHours(goalId: string, occurrences: Occurrence[], sessions: FocusSession[], from: DateKey, to: DateKey): number {
  const fromBlocks = occurrences
    .filter((occurrence) => occurrence.goalId === goalId && occurrence.date >= from && occurrence.date <= to)
    .reduce((sum, occurrence) => sum + occurrenceMinutesTowardGoal(occurrence), 0)
  // Focus on a linked block is already in its actual minutes; count the rest.
  const fromFocus = sessions
    .filter((session) => session.goalId === goalId && !session.occurrenceId && session.date >= from && session.date <= to)
    .reduce((sum, session) => sum + session.seconds / 60, 0)
  return (fromBlocks + fromFocus) / 60
}

export interface GoalWeek {
  done: number
  target: number
  /** Where you would be if the target were spread evenly over the week. */
  expectedByNow: number
  behind: boolean
  weekStart: DateKey
}

export function goalWeekProgress(goal: Goal, occurrences: Occurrence[], sessions: FocusSession[], today: DateKey, weekStartsOn: number): GoalWeek {
  const weekStart = weekStartKey(today, weekStartsOn)
  const done = goalHours(goal.id, occurrences, sessions, weekStart, addDaysKey(weekStart, 6))
  const daysElapsed = daysBetween(weekStart, today) + 1
  const expectedByNow = (goal.weeklyTargetHours * daysElapsed) / 7
  // Only call it behind from the third day, and by at least half an hour.
  const behind = goal.weeklyTargetHours > 0 && daysElapsed >= 3 && expectedByNow - done >= 0.5
  return { done, target: goal.weeklyTargetHours, expectedByNow, behind, weekStart }
}

export function daysUntil(dateKey: DateKey, today: DateKey): number {
  return daysBetween(today, dateKey)
}

export interface ExamPlan {
  daysLeft: number
  remaining: number
  total: number
  /** Suggested study minutes per day, counting today, until the day before the exam. */
  dailyMinutes: number
  status: 'upcoming' | 'today' | 'past' | 'ready'
}

export function examPlan(exam: Exam, today: DateKey): ExamPlan {
  const daysLeft = daysUntil(exam.date, today)
  const remaining = exam.chapters.filter((chapter) => !chapter.done).length
  const total = exam.chapters.length
  if (daysLeft < 0) return { daysLeft, remaining, total, dailyMinutes: 0, status: 'past' }
  if (daysLeft === 0) return { daysLeft, remaining, total, dailyMinutes: 0, status: 'today' }
  if (remaining === 0) return { daysLeft, remaining, total, dailyMinutes: 0, status: total ? 'ready' : 'upcoming' }
  const dailyMinutes = Math.ceil((remaining * exam.minutesPerChapter) / daysLeft / 5) * 5
  return { daysLeft, remaining, total, dailyMinutes, status: 'upcoming' }
}

export function filterCheckIns(items: CheckIn[], query: string): CheckIn[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return items
  return items.filter((item) => [
    item.date,
    ...item.priorities.map((priority) => priority.text),
    item.wentWell ?? '',
    item.changeTomorrow ?? '',
  ].join(' ').toLowerCase().includes(needle))
}

/** Hours slept between a bedtime and a wake time (crossing midnight). */
export function sleepHours(sleepTime: string | undefined, wakeTime: string | undefined): number | null {
  if (!sleepTime || !wakeTime || sleepTime === wakeTime) return null
  return durationMinutes(sleepTime, wakeTime) / 60
}
