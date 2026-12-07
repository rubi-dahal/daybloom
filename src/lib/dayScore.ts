import type { Occurrence, Priority } from '../types/models'

const weights: Record<Priority, number> = { high: 3, medium: 2, low: 1 }

export function calculateDayScore(occurrences: Occurrence[]): number | null {
  if (occurrences.length === 0) return null
  const scheduled = occurrences.reduce((total, item) => total + weights[item.priority], 0)
  const completed = occurrences.reduce((total, item) => {
    if (item.status === 'done') return total + weights[item.priority]
    if (item.status === 'partly') return total + weights[item.priority] * 0.5
    return total
  }, 0)
  return Math.round((completed / scheduled) * 100)
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function minutesToTime(minutes: number): string {
  const normalized = ((minutes % 1440) + 1440) % 1440
  const hours = Math.floor(normalized / 60)
  const mins = normalized % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}
