import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { Download, FileJson, FileSpreadsheet, Trash2, Upload } from 'lucide-react'
import { db } from '../../db/database'
import { updateSettings } from '../../db/actions'
import { deleteAllData, exportBackup, replaceAllData } from '../../db/backup'
import { downloadFile, parseBackupText, toCsv, type ValidationResult } from '../../lib/backup'
import { durationMinutes, toDateKey } from '../../lib/dates'
import { confirmAction, useAppStore } from '../../store/appStore'
import { Modal } from '../../components/Modal'

type CsvKind = 'schedule' | 'todos' | 'habits' | 'journal' | 'focus'

export async function exportJson(): Promise<void> {
  const file = await exportBackup()
  downloadFile(`daybloom-backup-${toDateKey()}.json`, JSON.stringify(file, null, 2), 'application/json')
  await updateSettings({ lastBackupAt: Date.now() })
  useAppStore.getState().toast({ message: 'Backup downloaded. Keep it somewhere safe.', tone: 'success' })
}

async function exportCsv(kind: CsvKind): Promise<void> {
  const categories = new Map((await db.categories.toArray()).map((category) => [category.id, category.name]))
  let csv = ''
  if (kind === 'schedule') {
    const rows = (await db.occurrences.orderBy('date').toArray()).filter((row) => !row.cancelled)
    csv = toCsv(rows, [
      { key: 'date', label: 'Date' }, { key: 'startTime', label: 'Start' }, { key: 'endTime', label: 'End' },
      { key: 'title', label: 'Title' }, { key: 'category', label: 'Category', get: (row) => categories.get(row.categoryId) ?? '' },
      { key: 'priority', label: 'Priority' }, { key: 'status', label: 'Status' },
      { key: 'planned', label: 'Planned minutes', get: (row) => durationMinutes(row.startTime, row.endTime) },
      { key: 'actualMinutes', label: 'Actual minutes' }, { key: 'notes', label: 'Notes' },
    ])
  } else if (kind === 'todos') {
    csv = toCsv(await db.todos.orderBy('date').toArray(), [
      { key: 'date', label: 'Date' }, { key: 'time', label: 'Time' }, { key: 'title', label: 'Title' }, { key: 'priority', label: 'Priority' },
      { key: 'completed', label: 'Completed' }, { key: 'tags', label: 'Tags' }, { key: 'subtasks', label: 'Steps', get: (row) => row.subtasks.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`) }, { key: 'notes', label: 'Notes' },
    ])
  } else if (kind === 'habits') {
    const habits = new Map((await db.habits.toArray()).map((habit) => [habit.id, habit]))
    csv = toCsv(await db.habitLogs.orderBy('date').toArray(), [
      { key: 'date', label: 'Date' }, { key: 'habit', label: 'Habit', get: (row) => habits.get(row.habitId)?.title ?? 'Deleted habit' },
      { key: 'value', label: 'Value' }, { key: 'target', label: 'Target', get: (row) => habits.get(row.habitId)?.target ?? '' },
    ])
  } else if (kind === 'journal') {
    csv = toCsv(await db.checkIns.orderBy('date').toArray(), [
      { key: 'date', label: 'Date' }, { key: 'sleepTime', label: 'Slept at' }, { key: 'wakeTime', label: 'Woke at' }, { key: 'energy', label: 'Energy (1-5)' },
      { key: 'priorities', label: 'Priorities', get: (row) => row.priorities.map((p) => p.text) }, { key: 'mood', label: 'Mood (1-5)' },
      { key: 'wentWell', label: 'Went well' }, { key: 'changeTomorrow', label: 'Change tomorrow' },
    ])
  } else {
    csv = toCsv(await db.focusSessions.orderBy('startedAt').toArray(), [
      { key: 'date', label: 'Date' }, { key: 'start', label: 'Started', get: (row) => format(row.startedAt, 'HH:mm') },
      { key: 'minutes', label: 'Minutes', get: (row) => Math.round(row.seconds / 60) }, { key: 'title', label: 'Task' }, { key: 'mode', label: 'Mode' },
    ])
  }
  downloadFile(`daybloom-${kind}-${toDateKey()}.csv`, `﻿${csv}`, 'text/csv;charset=utf-8')
}

export function DataSection() {
  const lastBackupAt = useAppStore((state) => state.settings.lastBackupAt)
  const fileRef = useRef<HTMLInputElement>(null)
  const [csvKind, setCsvKind] = useState<CsvKind>('schedule')
  const [pending, setPending] = useState<{ name: string; result: ValidationResult } | null>(null)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    const text = await file.text()
    setPending({ name: file.name, result: parseBackupText(text) })
    if (fileRef.current) fileRef.current.value = ''
  }

  const confirmImport = async () => {
    if (!pending?.result.ok) return
    const ok = await confirmAction({ title: 'Replace all data?', message: 'Everything currently in DayBloom on this device will be replaced by the backup. Export a backup first if you might need it.', confirmLabel: 'Replace my data' })
    if (!ok) return
    await replaceAllData(pending.result.file)
    setPending(null)
    useAppStore.getState().toast({ message: 'Backup imported.', tone: 'success' })
  }

  const wipe = async () => {
    const ok = await confirmAction({ title: 'Delete all data?', message: 'Every block, habit, to-do, goal, journal entry and setting on this device will be removed. This cannot be undone.', confirmLabel: 'Delete everything' })
    if (!ok) return
    await deleteAllData()
    useAppStore.getState().toast({ message: 'All data deleted. Starting fresh.' })
  }

  return (
    <section className="card settings-card" aria-labelledby="data-title">
      <h2 id="data-title">Your data</h2>
      <p className="muted small">Everything stays in this browser. No account, no server. Back up now and then, especially before clearing browser data.</p>
      <p className="small"><strong>Last backup:</strong> {lastBackupAt ? format(lastBackupAt, 'MMM d, yyyy, h:mm a') : 'never'}</p>
      <div className="button-stack">
        <button type="button" className="primary-button" onClick={() => void exportJson()}><FileJson size={16} /> Export backup (JSON)</button>
        <button type="button" className="soft-button" onClick={() => fileRef.current?.click()}><Upload size={16} /> Import backup</button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => void onFile(event.target.files?.[0])} />
      </div>
      <div className="inline-field-row">
        <label className="field grow">Export as CSV
          <select value={csvKind} onChange={(event) => setCsvKind(event.target.value as CsvKind)}>
            <option value="schedule">Schedule history</option>
            <option value="todos">To-dos</option>
            <option value="habits">Habit logs</option>
            <option value="journal">Check-ins and journal</option>
            <option value="focus">Focus sessions</option>
          </select>
        </label>
        <button type="button" className="soft-button" onClick={() => void exportCsv(csvKind)}><FileSpreadsheet size={16} /> Download CSV</button>
      </div>
      <button type="button" className="ghost-button danger-text" onClick={() => void wipe()}><Trash2 size={16} /> Delete all data</button>

      {pending && (
        <Modal title="Import backup" eyebrow={pending.name} onClose={() => setPending(null)} footer={pending.result.ok ? (
          <>
            <button type="button" className="ghost-button" onClick={() => setPending(null)}>Cancel</button>
            <button type="button" className="danger-button" onClick={() => void confirmImport()}><Download size={16} /> Replace with this backup</button>
          </>
        ) : <button type="button" className="primary-button" onClick={() => setPending(null)}>Close</button>}>
          {pending.result.ok ? (
            <>
              <p className="muted">This backup was made on {format(new Date(pending.result.file.exportedAt), 'MMM d, yyyy, h:mm a')} and contains:</p>
              <ul className="count-list">
                {Object.entries(pending.result.counts).filter(([, count]) => count > 0).map(([table, count]) => <li key={table}><span>{table.replace(/([A-Z])/g, ' $1').toLowerCase()}</span><strong>{count}</strong></li>)}
              </ul>
              <p className="notice notice-warning">Importing replaces all current data on this device.</p>
            </>
          ) : (
            <>
              <p>This file can’t be imported:</p>
              <ul className="field-error" role="alert">{pending.result.errors.map((error) => <li key={error}>{error}</li>)}</ul>
              <p className="muted small">Nothing was changed.</p>
            </>
          )}
        </Modal>
      )}
    </section>
  )
}
