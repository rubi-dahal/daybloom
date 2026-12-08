import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { db } from '../../db/database'
import { deleteRoutineItem, saveRoutineItem } from '../../db/actions'
import { crossesMidnight, durationMinutes, formatDuration, formatTime, orderedWeekdays, toDateKey, WEEKDAY_SHORT } from '../../lib/dates'
import { describeRepeat } from '../../lib/routine'
import type { Category, DayType, Priority, RepeatKind, RoutineItem } from '../../types/models'
import { confirmAction, useAppStore } from '../../store/appStore'
import { overlapsFor } from './overlaps'

export function newRoutineItem(params: { categoryId: string; dayTypeId?: string | null; startTime?: string; endTime?: string }): RoutineItem {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    title: '',
    categoryId: params.categoryId,
    startTime: params.startTime ?? '09:00',
    endTime: params.endTime ?? '10:00',
    priority: 'medium',
    reminderMinutes: null,
    repeat: { kind: 'daily', weekdays: [1, 2, 3, 4, 5], intervalDays: 2, startDate: toDateKey() },
    dayTypeIds: params.dayTypeId ? [params.dayTypeId] : [],
    createdAt: now,
    updatedAt: now,
  }
}

const REMINDER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'none', label: 'No reminder' },
  { value: '0', label: 'At start' },
  { value: '5', label: '5 min before' },
  { value: '10', label: '10 min before' },
  { value: '15', label: '15 min before' },
  { value: '30', label: '30 min before' },
  { value: '60', label: '1 hour before' },
]

export function RoutineItemDialog({ item, isNew, categories, dayTypes, allItems, onClose }: {
  item: RoutineItem
  isNew: boolean
  categories: Category[]
  dayTypes: DayType[]
  allItems: RoutineItem[]
  onClose: () => void
}) {
  const [draft, setDraft] = useState<RoutineItem>(item)
  const [touched, setTouched] = useState(false)
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  const remindersOn = useAppStore((state) => state.settings.reminders.enabled)
  const goals = useLiveQuery(() => db.goals.filter((goal) => !goal.archived).toArray(), []) ?? []
  const assignments = useLiveQuery(() => db.dayAssignments.toArray(), []) ?? []

  const set = <K extends keyof RoutineItem>(key: K, value: RoutineItem[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const setRepeat = (patch: Partial<RoutineItem['repeat']>) => setDraft((current) => ({ ...current, repeat: { ...current.repeat, ...patch } }))

  const errors: string[] = []
  if (!draft.title.trim()) errors.push('Give the block a title.')
  if (draft.startTime === draft.endTime) errors.push('Start and end cannot be the same.')
  if (draft.repeat.kind === 'weekdays' && !(draft.repeat.weekdays ?? []).length) errors.push('Choose at least one weekday.')
  if (draft.repeat.endDate && draft.repeat.endDate < draft.repeat.startDate) errors.push('The end date is before the start date.')

  const overlaps = overlapsFor(draft, allItems.filter((other) => other.id !== draft.id), dayTypes, assignments)

  const save = async () => {
    setTouched(true)
    if (errors.length) return
    await saveRoutineItem(draft, isNew)
    onClose()
  }

  const remove = async () => {
    const ok = await confirmAction({ title: 'Delete this block?', message: `“${item.title}” will stop repeating. Past days keep their records. You can undo this.` })
    if (!ok) return
    await deleteRoutineItem(item)
    onClose()
  }

  const toggleDayType = (id: string) => {
    const current = draft.dayTypeIds
    set('dayTypeIds', current.includes(id) ? current.filter((value) => value !== id) : [...current, id])
  }

  const toggleWeekday = (day: number) => {
    const current = draft.repeat.weekdays ?? []
    setRepeat({ weekdays: current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort() })
  }

  return (
    <Modal
      title={isNew ? 'New block' : 'Edit block'}
      eyebrow="Routine"
      size="lg"
      onClose={onClose}
      footer={(
        <>
          {!isNew && <button type="button" className="ghost-button danger-text mr-auto" onClick={() => void remove()}>Delete</button>}
          <button type="button" className="ghost-button" onClick={onClose}>Cancel</button>
          <button type="button" className="primary-button" onClick={() => void save()}>{isNew ? 'Add block' : 'Save changes'}</button>
        </>
      )}
    >
      <form onSubmit={(event) => { event.preventDefault(); void save() }}>
        <label className="field">Title
          <input data-autofocus value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="Study algorithms" maxLength={80} />
        </label>
        <div className="form-grid">
          <label className="field">Start<input type="time" step={300} value={draft.startTime} onChange={(event) => set('startTime', event.target.value)} /></label>
          <label className="field">End<input type="time" step={300} value={draft.endTime} onChange={(event) => set('endTime', event.target.value)} /></label>
        </div>
        {draft.startTime !== draft.endTime && (
          <p className="hint small">
            {formatDuration(durationMinutes(draft.startTime, draft.endTime))}
            {crossesMidnight(draft.startTime, draft.endTime) && ` · crosses midnight, ends ${formatTime(draft.endTime)} the next day`}
          </p>
        )}
        <div className="form-grid">
          <label className="field">Category
            <select value={draft.categoryId} onChange={(event) => set('categoryId', event.target.value)}>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="field">Priority
            <select value={draft.priority} onChange={(event) => set('priority', event.target.value as Priority)}>
              <option value="high">High (counts 3×)</option>
              <option value="medium">Medium (counts 2×)</option>
              <option value="low">Low (counts 1×)</option>
            </select>
          </label>
          <label className="field">Linked goal
            <select value={draft.goalId ?? ''} onChange={(event) => set('goalId', event.target.value || undefined)}>
              <option value="">None</option>
              {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
            </select>
          </label>
          <label className="field">Reminder
            <select value={draft.reminderMinutes === null || draft.reminderMinutes === undefined ? 'none' : String(draft.reminderMinutes)} onChange={(event) => set('reminderMinutes', event.target.value === 'none' ? null : Number(event.target.value))}>
              {REMINDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>
        {draft.reminderMinutes !== null && draft.reminderMinutes !== undefined && !remindersOn && (
          <p className="hint small">Reminders are off. Turn them on in Settings to get this one.</p>
        )}

        <fieldset className="fieldset">
          <legend>Repeat</legend>
          <div className="chip-row" role="radiogroup" aria-label="Repeat">
            {(['daily', 'weekdays', 'interval', 'once'] as RepeatKind[]).map((kind) => (
              <button key={kind} type="button" role="radio" aria-checked={draft.repeat.kind === kind} className={`chip ${draft.repeat.kind === kind ? 'selected' : ''}`} onClick={() => setRepeat({ kind })}>
                {kind === 'daily' ? 'Daily' : kind === 'weekdays' ? 'Selected weekdays' : kind === 'interval' ? 'Every N days' : 'One time'}
              </button>
            ))}
          </div>
          {draft.repeat.kind === 'weekdays' && (
            <div className="chip-row mt-3" role="group" aria-label="Weekdays">
              {orderedWeekdays(weekStartsOn).map((day) => (
                <button key={day} type="button" aria-pressed={(draft.repeat.weekdays ?? []).includes(day)} className={`chip day-chip ${(draft.repeat.weekdays ?? []).includes(day) ? 'selected' : ''}`} onClick={() => toggleWeekday(day)}>
                  {WEEKDAY_SHORT[day]}
                </button>
              ))}
            </div>
          )}
          {draft.repeat.kind === 'interval' && (
            <label className="field inline mt-3">Every
              <input type="number" min={2} max={60} value={draft.repeat.intervalDays ?? 2} onChange={(event) => setRepeat({ intervalDays: Math.max(1, Math.min(60, Number(event.target.value) || 1)) })} />
              days
            </label>
          )}
          <div className="form-grid mt-3">
            <label className="field">{draft.repeat.kind === 'once' ? 'Date' : 'Starts'}<input type="date" value={draft.repeat.startDate} onChange={(event) => event.target.value && setRepeat({ startDate: event.target.value })} /></label>
            {draft.repeat.kind !== 'once' && (
              <label className="field">Ends (optional)<input type="date" value={draft.repeat.endDate ?? ''} min={draft.repeat.startDate} onChange={(event) => setRepeat({ endDate: event.target.value || undefined })} /></label>
            )}
          </div>
          <p className="hint small">{describeRepeat(draft.repeat)}</p>
        </fieldset>

        <fieldset className="fieldset">
          <legend>Day types</legend>
          <div className="chip-row" role="group" aria-label="Day types">
            <button type="button" aria-pressed={draft.dayTypeIds.length === 0} className={`chip ${draft.dayTypeIds.length === 0 ? 'selected' : ''}`} onClick={() => set('dayTypeIds', [])}>Any day</button>
            {dayTypes.map((type) => (
              <button key={type.id} type="button" aria-pressed={draft.dayTypeIds.includes(type.id)} className={`chip ${draft.dayTypeIds.includes(type.id) ? 'selected' : ''}`} onClick={() => toggleDayType(type.id)}>
                {type.name}
              </button>
            ))}
          </div>
          <p className="hint small">{draft.dayTypeIds.length === 0 ? 'Shows on every day that matches the repeat.' : 'Shows only on days of the chosen types.'}</p>
        </fieldset>

        <label className="field">Notes<textarea rows={2} value={draft.notes ?? ''} onChange={(event) => set('notes', event.target.value || undefined)} placeholder="Optional details" /></label>

        {overlaps.length > 0 && (
          <div className="notice notice-warning" role="status">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>Overlaps with {overlaps.map((other) => `${other.title} (${formatTime(other.startTime)}–${formatTime(other.endTime)})`).join(', ')} on some days.</span>
          </div>
        )}
        {touched && errors.length > 0 && (
          <ul className="field-error" role="alert">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        )}
        <button type="submit" hidden>Save</button>
      </form>
    </Modal>
  )
}
