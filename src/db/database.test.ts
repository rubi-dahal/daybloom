import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { DayBloomDatabase, db } from './database'
import { exportBackup, replaceAllData } from './backup'
import { validateBackup } from '../lib/backup'
import { item, occurrence } from '../test/fixtures'

const LEGACY_STORES = {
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
}

describe('schema migration v2 → v3', () => {
  const name = 'DayBloom-migration-test'
  afterEach(async () => { await Dexie.delete(name) })

  it('converts the old scaffold data to the current models', async () => {
    const legacy = new Dexie(name)
    legacy.version(1).stores(LEGACY_STORES)
    legacy.version(2).stores({ dayTypes: 'id, name' })
    await legacy.open()
    await legacy.table('routineItems').add({ id: 'r1', title: 'Lecture', category: 'College', startTime: '10:00', endTime: '12:00', priority: 'high', repeatRule: 'weekdays', weekdays: [1, 3], startDate: '2026-11-01' })
    await legacy.table('dayTypes').add({ id: 'old-type', title: 'College day', routineItemIds: ['r1'] })
    await legacy.table('occurrences').add({ id: 'o1', routineItemId: 'r1', date: '2026-11-02', title: 'Lecture', startTime: '10:00', endTime: '12:00', category: 'Unknown', priority: 'high', status: 'done' })
    await legacy.table('habits').add({ id: 'h1', title: 'Water', kind: 'count', target: 8, frequency: 'day', restDayEnabled: true })
    await legacy.table('habitLogs').bulkAdd([
      { id: 'random-1', habitId: 'h1', date: '2026-11-05', value: 8 },
      { id: 'random-2', habitId: 'h1', date: '2026-11-05', value: 6 },
    ])
    await legacy.table('checkIns').add({ id: 'c1', date: '2026-11-05', priorities: ['Read', 'Run'], mood: 4 })
    await legacy.table('settings').add({ id: 'settings', name: 'Alex', wakeTime: '06:30', sleepTime: '23:30', theme: 'dark' })
    legacy.close()

    const upgraded = new DayBloomDatabase(name)
    await upgraded.open()
    expect(upgraded.verno).toBe(3)

    const routine = await upgraded.routineItems.get('r1')
    expect(routine).toMatchObject({ categoryId: 'cat-college', dayTypeIds: [], repeat: { kind: 'weekdays', weekdays: [1, 3], startDate: '2026-11-01' } })
    expect(routine).not.toHaveProperty('repeatRule')

    expect(await upgraded.templates.get('old-type')).toMatchObject({ name: 'College day', blocks: [{ title: 'Lecture', categoryName: 'College' }] })
    expect((await upgraded.dayTypes.toArray()).map((t) => t.id).sort()).toEqual(['day-college', 'day-exam', 'day-holiday'])
    expect(await upgraded.categories.count()).toBe(6)
    expect((await upgraded.occurrences.get('o1'))?.categoryId).toBe('cat-personal')

    expect(await upgraded.habits.get('h1')).toMatchObject({ frequency: 'daily', target: 8, restDay: true, startDate: '2026-11-05' })
    expect(await upgraded.habitLogs.toArray()).toEqual([{ id: 'h1@2026-11-05', habitId: 'h1', date: '2026-11-05', value: 6 }])

    expect(await upgraded.checkIns.get('2026-11-05')).toMatchObject({ priorities: [{ text: 'Read', done: false }, { text: 'Run', done: false }], mood: 4 })

    // The scaffold's placeholder name is not kept; real settings are.
    expect(await upgraded.settings.get('settings')).toMatchObject({ name: '', wakeTime: '06:30', sleepTime: '23:30', theme: 'dark', onboarded: true })
    upgraded.close()
  })

  it('seeds default categories, day types and settings on a fresh install', async () => {
    const fresh = new DayBloomDatabase(name)
    await fresh.open()
    expect(await fresh.categories.count()).toBe(6)
    expect(await fresh.dayTypes.count()).toBe(3)
    expect(await fresh.settings.get('settings')).toMatchObject({ name: '', onboarded: false, weekStartsOn: 0 })
    expect(await fresh.routineItems.count()).toBe(0)
    fresh.close()
  })
})

describe('import and export', () => {
  it('round-trips every table through a JSON backup', async () => {
    await db.open()
    await db.routineItems.put(item())
    await db.occurrences.put(occurrence({ status: 'partly' }))
    const exported = await exportBackup()
    const text = JSON.stringify(exported)

    // Change things after the export, then restore it.
    await db.routineItems.put(item({ id: 'item-2', title: 'Extra' }))
    await db.occurrences.clear()

    const parsed = validateBackup(JSON.parse(text))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    await replaceAllData(parsed.file)

    expect((await db.routineItems.toArray()).map((r) => r.id)).toEqual(['item-1'])
    expect((await db.occurrences.toArray())[0]).toMatchObject({ id: 'item-1@2026-12-07', status: 'partly' })
    expect(JSON.stringify(await exportBackup().then((file) => file.data))).toBe(JSON.stringify(exported.data))
  })
})
