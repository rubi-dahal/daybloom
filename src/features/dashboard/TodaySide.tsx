import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useDraggable } from '@dnd-kit/core'
import { CalendarClock, Check, GripVertical, Plus, Sparkles, X } from 'lucide-react'
import { db } from '../../db/database'
import { savePriorities } from '../../db/habitActions'
import { scheduleTodo, setTodoCompleted } from '../../db/actions'
import { isScheduledDay } from '../../lib/habits'
import { formatTime, minutesToTime, nowMinutes, snapTo, timeToMinutes } from '../../lib/dates'
import type { Category, DateKey, Priority3, Todo } from '../../types/models'
import { HabitControl } from '../habits/HabitControl'
import { Modal } from '../../components/Modal'

export function PrioritiesCard({ date }: { date: DateKey }) {
  const checkIn = useLiveQuery(() => db.checkIns.get(date), [date])
  const priorities = checkIn?.priorities ?? []
  const [draft, setDraft] = useState('')

  const add = () => {
    if (!draft.trim() || priorities.length >= 3) return
    void savePriorities(date, [...priorities, { id: crypto.randomUUID(), text: draft.trim(), done: false }], 'Priority added')
    setDraft('')
  }
  const toggle = (item: Priority3) => void savePriorities(date, priorities.map((p) => (p.id === item.id ? { ...p, done: !p.done } : p)), item.done ? 'Priority reopened' : 'Priority done')
  const remove = (item: Priority3) => void savePriorities(date, priorities.filter((p) => p.id !== item.id), 'Priority removed')

  return (
    <section className="card side-card" aria-labelledby="priorities-title">
      <div className="card-heading-row">
        <h2 id="priorities-title">Top 3 priorities</h2>
        <span className="count-pill">{priorities.filter((p) => p.done).length}/{priorities.length || 3}</span>
      </div>
      {priorities.length === 0 && <p className="muted small">What would make today feel good? Pick up to three.</p>}
      <ul className="priority-list">
        {priorities.map((item, index) => (
          <li key={item.id} className={item.done ? 'done' : ''}>
            <button type="button" className={`mini-check ${item.done ? 'checked' : ''}`} aria-pressed={item.done} aria-label={`Priority ${index + 1}: ${item.text}`} onClick={() => toggle(item)}>
              {item.done && <Check size={13} strokeWidth={3} />}
            </button>
            <span>{item.text}</span>
            <button type="button" className="row-icon" aria-label={`Remove priority ${item.text}`} onClick={() => remove(item)}><X size={14} /></button>
          </li>
        ))}
      </ul>
      {priorities.length < 3 && (
        <form className="inline-add" onSubmit={(event) => { event.preventDefault(); add() }}>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={`Priority ${priorities.length + 1}`} aria-label="New priority" maxLength={80} />
          <button type="submit" className="icon-button small" aria-label="Add priority" disabled={!draft.trim()}><Plus size={16} /></button>
        </form>
      )}
    </section>
  )
}

export function HabitsCard({ date }: { date: DateKey }) {
  const habits = useLiveQuery(() => db.habits.orderBy('order').filter((habit) => !habit.archived).toArray(), []) ?? []
  const logs = useLiveQuery(() => db.habitLogs.where('date').equals(date).toArray(), [date]) ?? []
  const scheduled = habits.filter((habit) => isScheduledDay(habit, date))
  return (
    <section className="card side-card" aria-labelledby="habits-title">
      <div className="card-heading-row">
        <h2 id="habits-title">Habits</h2>
        <Link className="text-button" to="/habits">All habits</Link>
      </div>
      {scheduled.length === 0 ? (
        <p className="muted small">{habits.length === 0 ? 'No habits yet. Small daily rituals live here.' : 'Nothing scheduled for this day.'}</p>
      ) : (
        <ul className="side-habits">
          {scheduled.map((habit) => (
            <li key={habit.id}>
              <span className="side-habit-title">{habit.title}</span>
              <HabitControl habit={habit} date={date} value={logs.find((log) => log.habitId === habit.id)?.value ?? 0} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function DraggableTodo({ todo, onSchedule }: { todo: Todo; onSchedule: (todo: Todo) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `todo:${todo.id}`, data: { kind: 'todo', todo } })
  return (
    <li className={`side-todo ${isDragging ? 'is-dragging' : ''}`}>
      <button type="button" className="mini-check" aria-label={`Complete ${todo.title}`} onClick={() => void setTodoCompleted(todo, true)} />
      <span className="side-todo-title">
        {todo.title}
        {todo.time && <small> · {formatTime(todo.time)}</small>}
      </span>
      <button type="button" className="row-icon" aria-label={`Place ${todo.title} on the timeline`} title="Place on timeline" onClick={() => onSchedule(todo)}>
        <CalendarClock size={15} />
      </button>
      <span ref={setNodeRef} className="drag-grip" {...listeners} {...attributes} tabIndex={-1} aria-hidden="true" title="Drag onto the timeline">
        <GripVertical size={15} />
      </span>
    </li>
  )
}

export function TodosCard({ date, categories, isToday }: { date: DateKey; categories: Category[]; isToday: boolean }) {
  const todos = useLiveQuery(() => db.todos.where('date').equals(date).toArray(), [date]) ?? []
  const overdueCount = useLiveQuery(() => db.todos.where('date').below(date).filter((todo) => !todo.completed).count(), [date]) ?? 0
  const open = todos.filter((todo) => !todo.completed && !todo.occurrenceId).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
  const placed = todos.filter((todo) => !todo.completed && todo.occurrenceId).length
  const done = todos.filter((todo) => todo.completed).length
  const [scheduling, setScheduling] = useState<Todo | null>(null)

  return (
    <section className="card side-card" aria-labelledby="todos-title">
      <div className="card-heading-row">
        <h2 id="todos-title">To-dos</h2>
        <Link className="text-button" to="/todos">All to-dos</Link>
      </div>
      {open.length === 0 ? (
        <p className="muted small">{todos.length ? `All set. ${done} done${placed ? `, ${placed} on the timeline` : ''}.` : 'Nothing due. Press N to add one.'}</p>
      ) : (
        <>
          <p className="hint small"><Sparkles size={13} /> Drag a to-do onto the timeline, or press the clock to give it a time.</p>
          <ul className="side-todos">
            {open.map((todo) => <DraggableTodo key={todo.id} todo={todo} onSchedule={setScheduling} />)}
          </ul>
        </>
      )}
      {overdueCount > 0 && isToday && <Link className="overdue-link" to="/todos#overdue">{overdueCount} overdue · reschedule</Link>}
      {scheduling && (
        <ScheduleTodoDialog todo={scheduling} date={date} categories={categories} isToday={isToday} onClose={() => setScheduling(null)} />
      )}
    </section>
  )
}

function ScheduleTodoDialog({ todo, date, categories, isToday, onClose }: { todo: Todo; date: DateKey; categories: Category[]; isToday: boolean; onClose: () => void }) {
  const suggested = todo.time ?? minutesToTime(isToday ? Math.min(1410, snapTo(nowMinutes() + 15, 15)) : 9 * 60)
  const [time, setTime] = useState(suggested)
  const [minutes, setMinutes] = useState(30)
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '')
  return (
    <Modal title="Place on timeline" eyebrow={todo.title} size="sm" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); void scheduleTodo(todo, date, timeToMinutes(time), categoryId, minutes); onClose() }}>
        <div className="form-grid">
          <label className="field">Start<input data-autofocus type="time" step={300} value={time} onChange={(event) => setTime(event.target.value)} required /></label>
          <label className="field">Minutes<input type="number" min={5} step={5} value={minutes} onChange={(event) => setMinutes(Math.max(5, Number(event.target.value) || 5))} /></label>
        </div>
        <label className="field">Category
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <div className="modal-actions"><button type="submit" className="primary-button">Place block</button></div>
      </form>
    </Modal>
  )
}
