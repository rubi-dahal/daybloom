import { Check, Minus, Plus } from 'lucide-react'
import { setHabitValue } from '../../db/habitActions'
import { isHabitComplete } from '../../lib/habits'
import type { DateKey, Habit } from '../../types/models'

/** Tick, or step a count/duration toward its daily target. */
export function HabitControl({ habit, date, value }: { habit: Habit; date: DateKey; value: number }) {
  const complete = isHabitComplete(habit, value)
  if (habit.kind === 'yes-no') {
    return (
      <button
        type="button"
        className={`habit-check ${complete ? 'checked' : ''}`}
        aria-pressed={complete}
        aria-label={`${habit.title}: ${complete ? 'done, press to undo' : 'mark done'}`}
        onClick={() => void setHabitValue(habit, date, complete ? 0 : 1)}
      >
        {complete && <Check size={18} strokeWidth={2.6} />}
      </button>
    )
  }
  const step = habit.kind === 'duration' ? 5 : 1
  const unit = habit.kind === 'duration' ? 'min' : habit.unit ?? ''
  return (
    <div className={`counter ${complete ? 'complete' : ''}`} role="group" aria-label={`${habit.title} amount`}>
      <button type="button" aria-label={`Less ${habit.title}`} disabled={value <= 0} onClick={() => void setHabitValue(habit, date, value - step)}><Minus size={15} /></button>
      <span className="counter-value" aria-live="polite">
        <strong>{value}</strong>/{habit.target}{unit ? ` ${unit}` : ''}
      </span>
      <button type="button" aria-label={`More ${habit.title}`} onClick={() => void setHabitValue(habit, date, value + step)}><Plus size={15} /></button>
    </div>
  )
}
