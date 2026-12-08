import type { Occurrence, OccurrenceStatus, Priority } from '../types/models'

export const PRIORITY_WEIGHT: Record<Priority, number> = { high: 3, medium: 2, low: 1 }
export const STATUS_VALUE: Record<OccurrenceStatus, number> = { done: 1, partly: 0.5, skipped: 0, planned: 0 }

type Scorable = Pick<Occurrence, 'priority' | 'status' | 'cancelled'>

export function scheduledWeight(occurrences: Scorable[]): number {
  return occurrences.filter((item) => !item.cancelled).reduce((total, item) => total + PRIORITY_WEIGHT[item.priority], 0)
}

export function completedWeight(occurrences: Scorable[]): number {
  return occurrences
    .filter((item) => !item.cancelled)
    .reduce((total, item) => total + PRIORITY_WEIGHT[item.priority] * STATUS_VALUE[item.status], 0)
}

/**
 * Day score = completed weight / scheduled weight, as a whole percentage.
 * Returns null when nothing is scheduled: no score is shown then.
 */
export function calculateDayScore(occurrences: Scorable[]): number | null {
  const scheduled = scheduledWeight(occurrences)
  if (scheduled === 0) return null
  return Math.round((completedWeight(occurrences) / scheduled) * 100)
}

/** A day counts as tracked once anything on it has been marked. */
export function isTracked(occurrences: Scorable[]): boolean {
  return occurrences.some((item) => !item.cancelled && item.status !== 'planned')
}
