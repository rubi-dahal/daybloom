import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES, DEFAULT_DAY_TYPES, defaultSettings } from '../db/defaults'
import { TODAY, habit, item, logs, occurrence } from '../test/fixtures'
import { SCHEMA_VERSION } from '../types/models'
import { buildBackup, parseBackupText, toCsv, validateBackup, type BackupData } from './backup'
import { examPlan, goalHours } from './planning'

function sampleData(): BackupData {
  return {
    categories: DEFAULT_CATEGORIES,
    routineItems: [item()],
    dayTypes: DEFAULT_DAY_TYPES,
    dayAssignments: [{ date: TODAY, dayTypeId: 'day-exam' }],
    templates: [],
    occurrences: [occurrence({ status: 'done' })],
    habits: [habit()],
    habitLogs: logs('habit-1', [TODAY]),
    todos: [{ id: 't1', title: 'Buy milk', date: TODAY, priority: 'low', completed: false, subtasks: [], tags: [], createdAt: 0 }],
    goals: [],
    exams: [],
    focusSessions: [],
    checkIns: [],
    settings: [{ ...defaultSettings(), onboarded: true }],
  }
}

describe('backup validation', () => {
  it('accepts a backup it exported and counts the records', () => {
    const file = JSON.parse(JSON.stringify(buildBackup(sampleData())))
    const result = validateBackup(file)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.counts).toMatchObject({ routineItems: 1, occurrences: 1, settings: 1 })
  })

  it('rejects files that are not DayBloom backups', () => {
    expect(parseBackupText('not json')).toEqual({ ok: false, errors: ['The file is not valid JSON.'] })
    expect(validateBackup([])).toMatchObject({ ok: false })
    expect(validateBackup({ app: 'Other', schemaVersion: SCHEMA_VERSION, data: {} })).toMatchObject({ ok: false, errors: ['This file is not a DayBloom backup.'] })
  })

  it('rejects other schema versions with a clear message', () => {
    const newer = { ...buildBackup(sampleData()), schemaVersion: SCHEMA_VERSION + 1 }
    expect(validateBackup(newer)).toMatchObject({ ok: false, errors: [expect.stringContaining('newer DayBloom')] })
    const older = { ...buildBackup(sampleData()), schemaVersion: 1 }
    expect(validateBackup(older)).toMatchObject({ ok: false, errors: [expect.stringContaining('schema 1')] })
  })

  it('reports invalid records, duplicate ids and missing tables', () => {
    const data = sampleData()
    data.occurrences = [occurrence({ status: 'maybe' as never }), occurrence({ date: '2026-13-01' })]
    data.routineItems = [item(), item()]
    data.settings = []
    const broken = buildBackup(data) as unknown as { data: Record<string, unknown> }
    delete broken.data.goals
    const result = validateBackup(broken)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toEqual(expect.arrayContaining([
        'occurrences #1 has an invalid status.',
        'occurrences #2 needs id and a valid date.',
        'routineItems has a duplicate id “item-1”.',
        '“goals” is missing or not a list.',
        'The backup must contain exactly one settings record.',
      ]))
    }
  })
})

describe('CSV export', () => {
  it('quotes commas and quotes, and neutralises spreadsheet formulas', () => {
    const csv = toCsv([{ title: 'Read, then "write"', note: '=HYPERLINK("x")', tags: ['a', 'b'] }], [
      { key: 'title', label: 'Title' },
      { key: 'note', label: 'Note' },
      { key: 'tags', label: 'Tags' },
    ])
    expect(csv).toBe('Title,Note,Tags\r\n"Read, then ""write""","\'=HYPERLINK(""x"")",a; b')
  })
})

describe('planning', () => {
  it('spreads remaining exam chapters over the days left', () => {
    const exam = { id: 'e', title: 'Maths', date: '2026-12-11', chapters: [{ id: '1', title: 'A', done: true }, { id: '2', title: 'B', done: false }, { id: '3', title: 'C', done: false }], minutesPerChapter: 50, createdAt: 0 }
    expect(examPlan(exam, TODAY)).toEqual({ daysLeft: 4, remaining: 2, total: 3, dailyMinutes: 25, status: 'upcoming' })
    expect(examPlan(exam, '2026-12-11').status).toBe('today')
    expect(examPlan(exam, '2026-12-12').status).toBe('past')
  })

  it('counts goal hours from blocks and unlinked focus sessions without double counting', () => {
    const blocks = [
      occurrence({ goalId: 'g', status: 'done' }), // 60 min planned
      occurrence({ id: 'x', goalId: 'g', status: 'partly', actualMinutes: 45 }),
    ]
    const sessions = [
      { id: 's1', date: TODAY, startedAt: 0, endedAt: 0, seconds: 1800, mode: 'pomodoro' as const, title: 'Focus', goalId: 'g' },
      { id: 's2', date: TODAY, startedAt: 0, endedAt: 0, seconds: 2700, mode: 'pomodoro' as const, title: 'Focus', goalId: 'g', occurrenceId: 'x' },
    ]
    expect(goalHours('g', blocks, sessions, TODAY, TODAY)).toBeCloseTo((60 + 45 + 30) / 60)
  })
})
