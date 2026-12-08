import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Clock3, Repeat, Timer } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { deleteOneOff, restoreOccurrenceThisDay, setOccurrenceStatus, skipOccurrenceThisDay, updateOccurrenceForDay } from '../../db/actions'
import { durationMinutes, formatDateShort, formatDuration, formatTime } from '../../lib/dates'
import type { Category, Occurrence, OccurrenceStatus } from '../../types/models'
import { useFocusStore } from '../../store/focusStore'
import { idleTimer, startTimer } from '../../lib/focusTimer'
import { confirmAction, useAppStore } from '../../store/appStore'

const STATUSES: Array<{ value: OccurrenceStatus; label: string }> = [
  { value: 'done', label: 'Done' },
  { value: 'partly', label: 'Partly' },
  { value: 'skipped', label: 'Skipped' },
]

export function startFocusOn(occurrence: Occurrence): void {
  const settings = useAppStore.getState().settings
  const { timer, setTimer } = useFocusStore.getState()
  const target = { title: occurrence.title, occurrenceId: occurrence.id, goalId: occurrence.goalId, todoId: occurrence.todoId }
  if (timer.running && timer.target?.occurrenceId === occurrence.id) return
  setTimer(startTimer({ ...idleTimer(timer.mode, settings.pomodoroFocusMinutes), target }))
}

export function BlockDialog({ occurrence, categories, onClose }: { occurrence: Occurrence; categories: Category[]; onClose: () => void }) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(occurrence.title)
  const [startTime, setStartTime] = useState(occurrence.startTime)
  const [endTime, setEndTime] = useState(occurrence.endTime)
  const [categoryId, setCategoryId] = useState(occurrence.categoryId)
  const [actual, setActual] = useState(occurrence.actualMinutes?.toString() ?? '')
  const [notes, setNotes] = useState(occurrence.notes ?? '')
  const isSeries = Boolean(occurrence.routineItemId)
  const timeError = startTime === endTime ? 'Start and end cannot be the same.' : ''

  const save = async () => {
    if (timeError || !title.trim()) return
    const patch: Partial<Occurrence> = {}
    if (title.trim() !== occurrence.title) patch.title = title.trim()
    if (startTime !== occurrence.startTime) patch.startTime = startTime
    if (endTime !== occurrence.endTime) patch.endTime = endTime
    if (categoryId !== occurrence.categoryId) patch.categoryId = categoryId
    if (notes !== (occurrence.notes ?? '')) patch.notes = notes || undefined
    const actualNumber = actual.trim() === '' ? undefined : Math.max(0, Math.round(Number(actual)))
    if (actualNumber !== occurrence.actualMinutes && !Number.isNaN(actualNumber)) patch.actualMinutes = actualNumber
    if (Object.keys(patch).length) await updateOccurrenceForDay(occurrence, patch, `${title.trim()} changed for ${formatDateShort(occurrence.date)}`)
    onClose()
  }

  const remove = async () => {
    if (isSeries) {
      await skipOccurrenceThisDay(occurrence)
    } else {
      const ok = await confirmAction({ title: 'Remove this block?', message: `“${occurrence.title}” will be removed from ${formatDateShort(occurrence.date)}. You can undo this.`, confirmLabel: 'Remove' })
      if (!ok) return
      await deleteOneOff(occurrence)
    }
    onClose()
  }

  return (
    <Modal
      title={occurrence.title}
      eyebrow={`${formatDateShort(occurrence.date)} · ${formatTime(occurrence.startTime)}–${formatTime(occurrence.endTime)} · ${formatDuration(durationMinutes(occurrence.startTime, occurrence.endTime))}`}
      onClose={onClose}
      footer={(
        <>
          {occurrence.cancelled ? (
            <button type="button" className="ghost-button mr-auto" onClick={() => { void restoreOccurrenceThisDay(occurrence); onClose() }}>
              Put back on this day
            </button>
          ) : (
            <button type="button" className="ghost-button danger-text mr-auto" onClick={() => void remove()}>
              {isSeries ? 'Skip this day only' : 'Remove block'}
            </button>
          )}
          <button type="button" className="primary-button" onClick={() => void save()} disabled={Boolean(timeError) || !title.trim()}>Save for this day</button>
        </>
      )}
    >
      <div className="status-picker" role="group" aria-label="Mark this block">
        {STATUSES.map((status) => (
          <button
            key={status.value}
            type="button"
            aria-pressed={occurrence.status === status.value}
            className={`status-chip status-${status.value} ${occurrence.status === status.value ? 'selected' : ''}`}
            onClick={() => { void setOccurrenceStatus(occurrence, status.value); onClose() }}
          >
            {status.value === 'done' && <Check size={15} />}
            {status.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <button type="button" className="soft-button" onClick={() => { startFocusOn(occurrence); onClose(); navigate('/focus') }}><Timer size={16} /> Start focus</button>
        {isSeries && (
          <button type="button" className="soft-button" onClick={() => { onClose(); navigate(`/routine?edit=${occurrence.routineItemId}`) }}><Repeat size={16} /> Edit whole series</button>
        )}
      </div>

      <label className="field">Title<input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <div className="form-grid">
        <label className="field">Start<input type="time" step={300} value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
        <label className="field">End<input type="time" step={300} value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label>
      </div>
      {timeError && <p className="field-error" role="alert">{timeError}</p>}
      <div className="form-grid">
        <label className="field">Category
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="field">Actual minutes
          <input type="number" min={0} inputMode="numeric" value={actual} placeholder={String(durationMinutes(startTime, endTime))} onChange={(event) => setActual(event.target.value)} />
        </label>
      </div>
      <label className="field">Notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} /></label>
      {isSeries && <p className="hint"><Clock3 size={14} /> Changes here apply to {formatDateShort(occurrence.date)} only. The repeating plan stays the same.</p>}
    </Modal>
  )
}
