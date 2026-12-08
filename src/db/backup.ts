import { db } from './database'
import { DEFAULT_CATEGORIES, DEFAULT_DAY_TYPES, defaultSettings, normalizeSettings } from './defaults'
import { BACKUP_TABLES, buildBackup, type BackupData } from '../lib/backup'
import type { BackupFile } from '../types/models'
import { useAppStore } from '../store/appStore'

const tables = () => BACKUP_TABLES.map((name) => db.table(name))

export async function readAllData(): Promise<BackupData> {
  const entries = await Promise.all(BACKUP_TABLES.map(async (name) => [name, await db.table(name).toArray()] as const))
  return Object.fromEntries(entries) as unknown as BackupData
}

export async function exportBackup(): Promise<BackupFile> {
  return buildBackup(await readAllData())
}

/** Replaces every table with the backup's contents in one transaction. */
export async function replaceAllData(file: BackupFile): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    for (const name of BACKUP_TABLES) {
      await db.table(name).clear()
      await db.table(name).bulkPut(file.data[name] as unknown[])
    }
  })
  const settings = normalizeSettings(file.data.settings[0])
  useAppStore.getState().setSettingsLocal(settings)
  useAppStore.setState({ undoStack: [] })
}

/** Deletes everything and starts fresh with the default labels. */
export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    for (const name of BACKUP_TABLES) await db.table(name).clear()
    await db.categories.bulkPut(DEFAULT_CATEGORIES)
    await db.dayTypes.bulkPut(DEFAULT_DAY_TYPES)
    await db.settings.put(defaultSettings())
  })
  localStorage.removeItem('daybloom-focus-timer')
  useAppStore.getState().setSettingsLocal(defaultSettings())
  useAppStore.setState({ undoStack: [] })
}
