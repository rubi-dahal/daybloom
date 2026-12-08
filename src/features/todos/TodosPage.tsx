import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarClock, Check, CheckSquare, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react'
import { db, type TableName } from '../../db/database'
import { mutate, rescheduleTodo, setTodoCompleted } from '../../db/actions'
import { useTodayKey } from '../../hooks/useData'
import { addDaysKey, formatDateShort, formatTime } from '../../lib/dates'
import type { Priority, Todo } from '../../types/models'
import { confirmAction } from '../../store/appStore'
import { EmptyState, PageHeader } from '../../components/ui'
import { SwipeRow } from '../../components/SwipeRow'
import { Modal } from '../../components/Modal'
import { QuickAddForm } from './QuickAddForm'

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 }
const byTimeThenPriority = (a: Todo, b: Todo) => (a.time ?? '99').localeCompare(b.time ?? '99') || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]

export function TodosPage() {
  const today = useTodayKey()
  const tomorrow = addDaysKey(today, 1)
  const todos = useLiveQuery(() => db.todos.toArray(), [])
  const [editing, setEditing] = useState<Todo | null>(null)
  const [showDone, setShowDone] = useState(false)

  const loaded = todos !== undefined
  useEffect(() => {
    if (loaded && window.location.hash === '#overdue') document.getElementById('overdue')?.scrollIntoView()
  }, [loaded])

  const list = todos ?? []
  const open = list.filter((todo) => !todo.completed)
  const overdue = open.filter((todo) => todo.date < today).sort((a, b) => a.date.localeCompare(b.date))
  const dueToday = open.filter((todo) => todo.date === today).sort(byTimeThenPriority)
  const upcoming = open.filter((todo) => todo.date > today).sort((a, b) => a.date.localeCompare(b.date) || byTimeThenPriority(a, b))
  const done = list.filter((todo) => todo.completed).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
  const upcomingByDate = upcoming.reduce<Record<string, Todo[]>>((groups, todo) => {
    (groups[todo.date] ??= []).push(todo)
    return groups
  }, {})

  const rescheduleAll = async () => {
    await mutate(`${overdue.length} to-dos moved to today`, { todos: overdue.map((todo) => todo.id) }, async () => {
      await db.todos.bulkPut(overdue.map((todo) => ({ ...todo, date: today })))
    })
  }

  return (
    <div className="page todos-page">
      <PageHeader eyebrow="Keep the next step clear" title="To-dos" />
      <section className="card quick-card" aria-label="Quick add"><QuickAddForm /></section>

      {todos === undefined ? null : list.length === 0 ? (
        <section className="card"><EmptyState icon={CheckSquare} title="A clear list">Type a to-do above, with a day and time if you like. Press N anywhere to add one quickly.</EmptyState></section>
      ) : (
        <>
          {overdue.length > 0 && (
            <section className="todo-section overdue" id="overdue" aria-labelledby="overdue-title">
              <div className="todo-section-head">
                <h2 id="overdue-title">Overdue <span className="count-pill">{overdue.length}</span></h2>
                <button type="button" className="text-button" onClick={() => void rescheduleAll()}>Move all to today</button>
              </div>
              <ul className="todo-list">
                {overdue.map((todo) => (
                  <TodoRow key={todo.id} todo={todo} onEdit={setEditing} showDate quickActions={(
                    <>
                      <button type="button" className="chip-button" onClick={() => void rescheduleTodo(todo, today)}>Today</button>
                      <button type="button" className="chip-button" onClick={() => void rescheduleTodo(todo, tomorrow)}>Tomorrow</button>
                    </>
                  )} />
                ))}
              </ul>
            </section>
          )}

          <section className="todo-section" aria-labelledby="today-title">
            <div className="todo-section-head"><h2 id="today-title">Today <span className="count-pill">{dueToday.length}</span></h2></div>
            {dueToday.length === 0 ? <p className="muted small todo-empty"><Check size={15} /> Nothing left for today.</p> : (
              <ul className="todo-list">{dueToday.map((todo) => <TodoRow key={todo.id} todo={todo} onEdit={setEditing} laterDate={tomorrow} />)}</ul>
            )}
          </section>

          {Object.keys(upcomingByDate).length > 0 && (
            <section className="todo-section" aria-labelledby="upcoming-title">
              <div className="todo-section-head"><h2 id="upcoming-title">Upcoming</h2></div>
              {Object.entries(upcomingByDate).map(([date, items]) => (
                <div key={date} className="todo-group">
                  <h3>{date === tomorrow ? 'Tomorrow' : formatDateShort(date)}</h3>
                  <ul className="todo-list">{items.map((todo) => <TodoRow key={todo.id} todo={todo} onEdit={setEditing} laterDate={addDaysKey(todo.date, 1)} />)}</ul>
                </div>
              ))}
            </section>
          )}

          {done.length > 0 && (
            <section className="todo-section" aria-labelledby="done-title">
              <button type="button" className="todo-section-toggle" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
                <ChevronRight size={16} className={showDone ? 'rotate-90' : ''} aria-hidden="true" />
                <h2 id="done-title">Done <span className="count-pill">{done.length}</span></h2>
              </button>
              {showDone && <ul className="todo-list">{done.slice(0, 50).map((todo) => <TodoRow key={todo.id} todo={todo} onEdit={setEditing} showDate />)}</ul>}
            </section>
          )}
        </>
      )}

      {editing && <TodoDialog todo={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function TodoRow({ todo, onEdit, showDate, laterDate, quickActions }: { todo: Todo; onEdit: (todo: Todo) => void; showDate?: boolean; laterDate?: string; quickActions?: ReactNode }) {
  const subtasksDone = todo.subtasks.filter((subtask) => subtask.done).length
  return (
    <li>
      <SwipeRow
        onSwipeRight={todo.completed ? undefined : () => void setTodoCompleted(todo, true)}
        onSwipeLeft={todo.completed || !laterDate ? undefined : () => void rescheduleTodo(todo, laterDate)}
        leftLabel="Later"
      >
        <div className={`todo-row priority-${todo.priority} ${todo.completed ? 'completed' : ''}`}>
          <button
            type="button"
            className={`todo-check ${todo.completed ? 'checked' : ''}`}
            aria-pressed={todo.completed}
            aria-label={todo.completed ? `Reopen ${todo.title}` : `Complete ${todo.title}`}
            onClick={() => void setTodoCompleted(todo, !todo.completed)}
          >
            {todo.completed && <Check size={14} strokeWidth={3} />}
          </button>
          <button type="button" className="todo-main" onClick={() => onEdit(todo)}>
            <strong>{todo.title}</strong>
            <span className="todo-meta">
              {showDate && <span>{formatDateShort(todo.date)}</span>}
              {todo.time && <span>{formatTime(todo.time)}</span>}
              {todo.priority !== 'medium' && <span className={`priority-tag priority-${todo.priority}`}>{todo.priority}</span>}
              {todo.subtasks.length > 0 && <span>{subtasksDone}/{todo.subtasks.length} steps</span>}
              {todo.occurrenceId && <span><CalendarClock size={12} aria-hidden="true" /> on timeline</span>}
              {todo.tags.map((tag) => <span key={tag} className="tag">#{tag}</span>)}
            </span>
          </button>
          {quickActions && <div className="todo-quick">{quickActions}</div>}
          <button type="button" className="row-icon" aria-label={`Edit ${todo.title}`} onClick={() => onEdit(todo)}><Pencil size={15} /></button>
        </div>
      </SwipeRow>
    </li>
  )
}

function TodoDialog({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const [draft, setDraft] = useState(todo)
  const [subtask, setSubtask] = useState('')
  const [tagText, setTagText] = useState(todo.tags.join(' '))
  const set = <K extends keyof Todo>(key: K, value: Todo[K]) => setDraft((current) => ({ ...current, [key]: value }))

  const save = async () => {
    if (!draft.title.trim()) return
    const tags = tagText.split(/[\s,]+/).map((tag) => tag.replace(/^#/, '').toLowerCase()).filter(Boolean)
    const next = { ...draft, title: draft.title.trim(), tags }
    const scope: Partial<Record<TableName, string[]>> = { todos: [todo.id] }
    if (todo.occurrenceId) scope.occurrences = [todo.occurrenceId]
    await mutate(`${next.title} saved`, scope, async () => {
      await db.todos.put(next)
      if (todo.occurrenceId) await db.occurrences.update(todo.occurrenceId, { title: next.title, date: next.date, priority: next.priority })
    })
    onClose()
  }

  const remove = async () => {
    const ok = await confirmAction({ title: 'Delete this to-do?', message: `“${todo.title}” will be deleted. You can undo this.` })
    if (!ok) return
    const scope: Partial<Record<TableName, string[]>> = { todos: [todo.id] }
    if (todo.occurrenceId) scope.occurrences = [todo.occurrenceId]
    await mutate(`${todo.title} deleted`, scope, async () => {
      await db.todos.delete(todo.id)
      if (todo.occurrenceId) await db.occurrences.delete(todo.occurrenceId)
    })
    onClose()
  }

  const addSubtask = () => {
    if (!subtask.trim()) return
    set('subtasks', [...draft.subtasks, { id: crypto.randomUUID(), title: subtask.trim(), done: false }])
    setSubtask('')
  }

  return (
    <Modal
      title="Edit to-do"
      eyebrow="To-do"
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="ghost-button danger-text mr-auto" onClick={() => void remove()}><Trash2 size={15} /> Delete</button>
          <button type="button" className="primary-button" disabled={!draft.title.trim()} onClick={() => void save()}>Save</button>
        </>
      )}
    >
      <form onSubmit={(event) => { event.preventDefault(); void save() }}>
        <label className="field">Title<input data-autofocus value={draft.title} onChange={(event) => set('title', event.target.value)} maxLength={160} /></label>
        <div className="form-grid">
          <label className="field">Date<input type="date" value={draft.date} onChange={(event) => event.target.value && set('date', event.target.value)} /></label>
          <label className="field">Time (optional)<input type="time" value={draft.time ?? ''} onChange={(event) => set('time', event.target.value || undefined)} /></label>
          <label className="field">Priority
            <select value={draft.priority} onChange={(event) => set('priority', event.target.value as Priority)}>
              <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </select>
          </label>
          <label className="field">Tags<input value={tagText} onChange={(event) => setTagText(event.target.value)} placeholder="study exam" /></label>
        </div>
        <fieldset className="fieldset">
          <legend>Steps</legend>
          <ul className="subtask-list">
            {draft.subtasks.map((item) => (
              <li key={item.id}>
                <label className="checkbox-row">
                  <input type="checkbox" checked={item.done} onChange={() => set('subtasks', draft.subtasks.map((s) => (s.id === item.id ? { ...s, done: !s.done } : s)))} />
                  <span className={item.done ? 'line-through muted' : ''}>{item.title}</span>
                </label>
                <button type="button" className="row-icon" aria-label={`Remove step ${item.title}`} onClick={() => set('subtasks', draft.subtasks.filter((s) => s.id !== item.id))}><X size={14} /></button>
              </li>
            ))}
          </ul>
          <div className="inline-add">
            <input value={subtask} onChange={(event) => setSubtask(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addSubtask() } }} placeholder="Add a step" aria-label="New step" maxLength={120} />
            <button type="button" className="icon-button small" aria-label="Add step" onClick={addSubtask} disabled={!subtask.trim()}><Plus size={16} /></button>
          </div>
        </fieldset>
        <label className="field">Notes<textarea rows={2} value={draft.notes ?? ''} onChange={(event) => set('notes', event.target.value || undefined)} /></label>
        <button type="submit" hidden>Save</button>
      </form>
    </Modal>
  )
}
