import { SCHEMA_VERSION, type BackupFile } from '../types/models'
import { isDateKey, isTime } from './dates'

export type BackupData = BackupFile['data']

export const BACKUP_TABLES: Array<keyof BackupData> = [
  'categories', 'routineItems', 'dayTypes', 'dayAssignments', 'templates', 'occurrences', 'habits',
  'habitLogs', 'todos', 'goals', 'exams', 'focusSessions', 'checkIns', 'settings',
]

export function buildBackup(data: BackupData, now = new Date()): BackupFile {
  return { app: 'DayBloom', schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data }
}

export type ValidationResult = { ok: true; file: BackupFile; counts: Record<string, number> } | { ok: false; errors: string[] }

type Rec = Record<string, unknown>
const isObj = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value)
const isStr = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const isNum = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const optional = (value: unknown, check: (v: unknown) => boolean) => value === undefined || value === null || check(value)
const PRIORITIES = ['high', 'medium', 'low']
const STATUSES = ['planned', 'done', 'partly', 'skipped']

/** Checks one record; returns a problem description or null. */
const RULES: Record<keyof BackupData, (row: Rec) => string | null> = {
  categories: (r) => (isStr(r.id) && isStr(r.name) && isStr(r.color) ? null : 'needs id, name and color'),
  routineItems: (r) => {
    if (!isStr(r.id) || typeof r.title !== 'string') return 'needs id and title'
    if (!isTime(r.startTime) || !isTime(r.endTime)) return 'has an invalid time'
    if (!PRIORITIES.includes(String(r.priority))) return 'has an invalid priority'
    if (!isObj(r.repeat) || !isDateKey(r.repeat.startDate)) return 'has an invalid repeat rule'
    if (!['once', 'daily', 'weekdays', 'interval'].includes(String(r.repeat.kind))) return 'has an unknown repeat kind'
    if (!Array.isArray(r.dayTypeIds)) return 'needs dayTypeIds'
    return null
  },
  dayTypes: (r) => (isStr(r.id) && isStr(r.name) && Array.isArray(r.defaultWeekdays) ? null : 'needs id, name and defaultWeekdays'),
  dayAssignments: (r) => (isDateKey(r.date) && (r.dayTypeId === null || isStr(r.dayTypeId)) ? null : 'needs a valid date'),
  templates: (r) => (isStr(r.id) && isStr(r.name) && Array.isArray(r.blocks) ? null : 'needs id, name and blocks'),
  occurrences: (r) => {
    if (!isStr(r.id) || !isDateKey(r.date)) return 'needs id and a valid date'
    if (!isTime(r.startTime) || !isTime(r.endTime)) return 'has an invalid time'
    if (!STATUSES.includes(String(r.status))) return 'has an invalid status'
    if (!PRIORITIES.includes(String(r.priority))) return 'has an invalid priority'
    return null
  },
  habits: (r) => {
    if (!isStr(r.id) || typeof r.title !== 'string') return 'needs id and title'
    if (!['yes-no', 'count', 'duration'].includes(String(r.kind))) return 'has an unknown kind'
    if (!isNum(r.target) || !Array.isArray(r.weekdays) || !isDateKey(r.startDate)) return 'has an invalid target or schedule'
    return null
  },
  habitLogs: (r) => (isStr(r.id) && isStr(r.habitId) && isDateKey(r.date) && isNum(r.value) ? null : 'needs habitId, a valid date and a number value'),
  todos: (r) => {
    if (!isStr(r.id) || typeof r.title !== 'string' || !isDateKey(r.date)) return 'needs id, title and a valid date'
    if (!optional(r.time, isTime)) return 'has an invalid time'
    if (typeof r.completed !== 'boolean' || !Array.isArray(r.subtasks)) return 'needs completed and subtasks'
    return null
  },
  goals: (r) => (isStr(r.id) && typeof r.title === 'string' && isNum(r.weeklyTargetHours) && Array.isArray(r.milestones) && optional(r.deadline, isDateKey) ? null : 'needs id, title, weekly target and milestones'),
  exams: (r) => (isStr(r.id) && typeof r.title === 'string' && isDateKey(r.date) && Array.isArray(r.chapters) ? null : 'needs id, title, a valid date and chapters'),
  focusSessions: (r) => (isStr(r.id) && isDateKey(r.date) && isNum(r.seconds) && isNum(r.startedAt) ? null : 'needs id, date, seconds and startedAt'),
  checkIns: (r) => (isStr(r.id) && isDateKey(r.date) && Array.isArray(r.priorities) && optional(r.mood, isNum) && optional(r.energy, isNum) ? null : 'needs a valid date and priorities'),
  settings: (r) => (r.id === 'settings' && isTime(r.wakeTime) && isTime(r.sleepTime) ? null : 'must be the settings record with wake and sleep times'),
}

/**
 * Validates an imported backup before anything is replaced. Older schema
 * versions are rejected with a clear message rather than guessed at.
 */
export function validateBackup(input: unknown): ValidationResult {
  const errors: string[] = []
  if (!isObj(input)) return { ok: false, errors: ['This file is not a DayBloom backup (expected a JSON object).'] }
  if (input.app !== 'DayBloom') return { ok: false, errors: ['This file is not a DayBloom backup.'] }
  if (!isNum(input.schemaVersion)) return { ok: false, errors: ['The backup has no schema version.'] }
  if (input.schemaVersion > SCHEMA_VERSION) return { ok: false, errors: [`The backup comes from a newer DayBloom (schema ${input.schemaVersion}). Update the app first.`] }
  if (input.schemaVersion < SCHEMA_VERSION) return { ok: false, errors: [`The backup uses schema ${input.schemaVersion}, which this version cannot import. Export again from an updated DayBloom.`] }
  if (!isObj(input.data)) return { ok: false, errors: ['The backup has no data section.'] }

  const counts: Record<string, number> = {}
  for (const table of BACKUP_TABLES) {
    const rows = input.data[table]
    if (!Array.isArray(rows)) {
      errors.push(`“${table}” is missing or not a list.`)
      continue
    }
    counts[table] = rows.length
    const ids = new Set<string>()
    rows.forEach((row, index) => {
      if (errors.length >= 12) return
      if (!isObj(row)) {
        errors.push(`${table} #${index + 1} is not a record.`)
        return
      }
      const problem = RULES[table](row)
      if (problem) errors.push(`${table} #${index + 1} ${problem}.`)
      const key = String(table === 'dayAssignments' ? row.date : row.id)
      if (ids.has(key)) errors.push(`${table} has a duplicate id “${key}”.`)
      ids.add(key)
    })
  }
  if (Array.isArray(input.data.settings) && input.data.settings.length !== 1) errors.push('The backup must contain exactly one settings record.')
  if (errors.length) return { ok: false, errors: errors.slice(0, 12) }
  return { ok: true, file: input as unknown as BackupFile, counts }
}

export function parseBackupText(text: string): ValidationResult {
  try {
    return validateBackup(JSON.parse(text))
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'] }
  }
}

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return ''
  const text = Array.isArray(value) ? value.join('; ') : String(value)
  // Guard against spreadsheet formula injection, then quote when needed.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function toCsv<T extends object>(rows: T[], columns: Array<{ key: string; label: string; get?: (row: T) => unknown }>): string {
  const header = columns.map((column) => csvCell(column.label)).join(',')
  const lines = rows.map((row) => columns.map((column) => csvCell(column.get ? column.get(row) : (row as Record<string, unknown>)[column.key])).join(','))
  return [header, ...lines].join('\r\n')
}

export function downloadFile(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
