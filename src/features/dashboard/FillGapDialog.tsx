import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ListTodo } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { db } from '../../db/database'
import { addOneOff, newOneOff, scheduleTodo } from '../../db/actions'
import { formatDuration, formatTime, minutesToTime } from '../../lib/dates'
import type { Category, DateKey, Priority } from '../../types/models'

export function FillGapDialog({ date, start, end, categories, onClose }: { date: DateKey; start: number; end: number; categories: Category[]; onClose: () => void }) {
  const gap = end - start
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState(Math.min(gap, 60))
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '')
  const [priority, setPriority] = useState<Priority>('medium')
  const [goalId, setGoalId] = useState('')
  const todos = useLiveQuery(
    () => db.todos.where('date').belowOrEqual(date).filter((todo) => !todo.completed && !todo.occurrenceId).toArray(),
    [date],
  ) ?? []
  const goals = useLiveQuery(() => db.goals.filter((goal) => !goal.archived).toArray(), []) ?? []

  const create = async () => {
    if (!title.trim()) return
    await addOneOff(newOneOff({ date, title: title.trim(), startMinutes: start, minutes, categoryId, priority, goalId: goalId || undefined }))
    onClose()
  }

  return (
    <Modal title="Fill this gap" eyebrow={`${formatTime(minutesToTime(start))}–${formatTime(minutesToTime(end))} · ${formatDuration(gap)} free`} onClose={onClose}>
      {todos.length > 0 && (
        <section className="mb-5">
          <h3 className="section-label">Place a to-do here</h3>
          <ul className="pick-list">
            {todos.slice(0, 6).map((todo) => (
              <li key={todo.id}>
                <button type="button" className="pick-item" onClick={() => { void scheduleTodo(todo, date, start, categoryId || categories[0]?.id, Math.min(30, gap)); onClose() }}>
                  <ListTodo size={16} />
                  <span>{todo.title}</span>
                  <small>{Math.min(30, gap)} min</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <form onSubmit={(event) => { event.preventDefault(); void create() }}>
        <h3 className="section-label">Or add a block for this day</h3>
        <label className="field">Title<input data-autofocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Read a chapter" /></label>
        <div className="form-grid">
          <label className="field">Length (min)
            <input type="number" min={5} max={gap} step={5} value={minutes} onChange={(event) => setMinutes(Math.min(gap, Math.max(5, Number(event.target.value) || 5)))} />
          </label>
          <label className="field">Category
            <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="field">Priority
            <select value={priority} onChange={(event) => setPriority(event.target.value as Priority)}>
              <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </select>
          </label>
          <label className="field">Goal
            <select value={goalId} onChange={(event) => setGoalId(event.target.value)}>
              <option value="">None</option>
              {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
            </select>
          </label>
        </div>
        <div className="modal-actions">
          <button type="submit" className="primary-button" disabled={!title.trim()}>Add block</button>
        </div>
      </form>
    </Modal>
  )
}
