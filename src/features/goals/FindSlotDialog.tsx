import { useEffect, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { db } from '../../db/database'
import { addOneOff, newOneOff, syncDate } from '../../db/actions'
import { addDaysKey, daySegments, formatDuration, formatTime, minutesToTime, nowMinutes, snapTo, toDateKey } from '../../lib/dates'
import { findFreeGaps } from '../../lib/routine'
import { useAppStore } from '../../store/appStore'
import type { DateKey, Goal } from '../../types/models'

export interface Slot {
  date: DateKey
  start: number
  end: number
}

/** Free gaps of 30+ minutes today (after now) and tomorrow. */
export async function findSlots(wakeTime: string, sleepTime: string, days = 2): Promise<Slot[]> {
  const today = toDateKey()
  const slots: Slot[] = []
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDaysKey(today, offset)
    await syncDate(addDaysKey(date, -1))
    await syncDate(date)
    const [current, previous] = await Promise.all([
      db.occurrences.where('date').equals(date).filter((o) => !o.cancelled).toArray(),
      db.occurrences.where('date').equals(addDaysKey(date, -1)).filter((o) => !o.cancelled).toArray(),
    ])
    const blocks = [
      ...current.map((o) => daySegments(o.startTime, o.endTime)[0]),
      ...previous.flatMap((o) => daySegments(o.startTime, o.endTime).filter((s) => s.nextDay)),
    ]
    const floor = offset === 0 ? snapTo(nowMinutes() + 10, 15) : 0
    for (const gap of findFreeGaps(blocks, wakeTime, sleepTime, 30)) {
      const start = Math.max(gap.start, floor)
      if (gap.end - start >= 30) slots.push({ date, start, end: gap.end })
    }
  }
  return slots
}

export function FindSlotDialog({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const settings = useAppStore((state) => state.settings)
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [minutes, setMinutes] = useState(60)
  const categoryId = 'cat-study'

  useEffect(() => {
    void findSlots(settings.wakeTime, settings.sleepTime).then(setSlots)
  }, [settings.wakeTime, settings.sleepTime])

  const book = async (slot: Slot) => {
    const length = Math.min(minutes, slot.end - slot.start)
    const category = (await db.categories.get(categoryId)) ?? (await db.categories.orderBy('order').first())
    await addOneOff(newOneOff({ date: slot.date, title: goal.title, startMinutes: slot.start, minutes: length, categoryId: category?.id ?? categoryId, priority: 'medium', goalId: goal.id }), `${goal.title} added at ${formatTime(minutesToTime(slot.start))}`)
    onClose()
  }

  const today = toDateKey()
  return (
    <Modal title="Find time for this goal" eyebrow={goal.title} onClose={onClose}>
      <label className="field">Block length (min)
        <input type="number" min={15} max={240} step={15} value={minutes} onChange={(event) => setMinutes(Math.max(15, Number(event.target.value) || 60))} />
      </label>
      {slots === null ? <p className="muted">Looking for free time…</p> : slots.length === 0 ? (
        <p className="muted">No free gaps of 30 minutes or more today or tomorrow, between your wake and sleep times.</p>
      ) : (
        <ul className="pick-list">
          {slots.map((slot) => (
            <li key={`${slot.date}-${slot.start}`}>
              <button type="button" className="pick-item" onClick={() => void book(slot)}>
                <CalendarPlus size={16} aria-hidden="true" />
                <span>{slot.date === today ? 'Today' : 'Tomorrow'}, {formatTime(minutesToTime(slot.start))}</span>
                <small>{formatDuration(slot.end - slot.start)} free</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint small">The block is added for that day only and counts toward the goal when you mark it done.</p>
    </Modal>
  )
}
