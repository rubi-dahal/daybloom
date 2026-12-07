import { useEffect, useState } from 'react'
import { addDays, format } from 'date-fns'
import { CalendarPlus, Check, Plus, Trash2 } from 'lucide-react'
import { db } from '../../db/database'
import { parseQuickTodo } from '../../lib/quickAdd'
import type { Todo } from '../../types/models'

function localKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function TodosPage() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [quickText, setQuickText] = useState('')
  const [today] = useState(() => new Date())
  const todayKey = localKey(today)

  useEffect(() => {
    if (!('indexedDB' in window)) return
    let active = true
    void db.todos.toArray().then((saved) => {
      if (active) setTodos(saved.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '')))
    })
    return () => { active = false }
  }, [])

  const quickAdd = async () => {
    if (!quickText.trim()) return
    const parsed = parseQuickTodo(quickText, today)
    const todo: Todo = {
      id: crypto.randomUUID(),
      title: parsed.title,
      date: parsed.date,
      time: parsed.time,
      priority: parsed.priority,
      completed: false,
      subtasks: [],
    }
    await db.todos.put(todo)
    setTodos((current) => [...current, todo].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '')))
    setQuickText('')
  }

  const toggleTodo = async (todo: Todo) => {
    const updated = { ...todo, completed: !todo.completed }
    await db.todos.put(updated)
    setTodos((current) => current.map((item) => item.id === todo.id ? updated : item))
  }

  const deleteTodo = async (todo: Todo) => {
    if (!window.confirm(`Delete "${todo.title}"?`)) return
    await db.todos.delete(todo.id)
    setTodos((current) => current.filter((item) => item.id !== todo.id))
  }

  const reschedule = async (todo: Todo, date: string) => {
    const updated = { ...todo, date }
    await db.todos.put(updated)
    setTodos((current) => current.map((item) => item.id === todo.id ? updated : item))
  }

  const todayTodos = todos.filter((todo) => todo.date === todayKey && !todo.completed)
  const upcoming = todos.filter((todo) => todo.date > todayKey && !todo.completed)
  const overdue = todos.filter((todo) => todo.date < todayKey && !todo.completed)
  const completed = todos.filter((todo) => todo.completed)

  const sections = [
    { title: 'Today', items: todayTodos, empty: 'Nothing due today.' },
    { title: 'Upcoming', items: upcoming, empty: 'No upcoming tasks.' },
  ]

  return (
    <div className="page todos-page">
      <header className="page-header">
        <div><p className="eyebrow">Keep the next step clear</p><h1>To-dos</h1></div>
      </header>

      <div className="quick-add card">
        <input
          value={quickText}
          onChange={(event) => setQuickText(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && void quickAdd()}
          placeholder="Try: revise algorithms tomorrow 7pm #study !high"
          aria-label="Quick add to-do"
        />
        <button type="button" className="primary-button habit-add" onClick={() => void quickAdd()}><Plus size={18} /> Add</button>
      </div>

      {overdue.length > 0 && (
        <section className="overdue-card card">
          <div className="card-heading-row"><h2>Overdue</h2><span>{overdue.length}</span></div>
          {overdue.map((todo) => (
            <article className="todo-row overdue-row" key={todo.id}>
              <button type="button" className="todo-check" aria-label={`Complete ${todo.title}`} onClick={() => void toggleTodo(todo)} />
              <div><strong>{todo.title}</strong><span>{format(new Date(`${todo.date}T12:00:00`), 'MMM d')} · {todo.priority}</span></div>
              <button type="button" className="icon-button" title="Tomorrow" aria-label={`Reschedule ${todo.title} to tomorrow`} onClick={() => void reschedule(todo, localKey(addDays(today, 1)))}><CalendarPlus size={16} /></button>
              <button type="button" className="icon-button" aria-label={`Delete ${todo.title}`} onClick={() => void deleteTodo(todo)}><Trash2 size={16} /></button>
            </article>
          ))}
        </section>
      )}

      {sections.map((section) => (
        <section className="todo-section" key={section.title}>
          <div className="todo-section-heading"><h2>{section.title}</h2><span>{section.items.length}</span></div>
          {section.items.length === 0 ? (
            <div className="card todo-empty"><Check size={17} /><span>{section.empty}</span></div>
          ) : section.items.map((todo) => (
            <article
              className="todo-row card"
              key={todo.id}
              draggable
              onDragStart={(event) => event.dataTransfer.setData('application/x-dailybloom-todo', todo.id)}
            >
              <button type="button" className="todo-check" aria-label={`Complete ${todo.title}`} onClick={() => void toggleTodo(todo)} />
              <div className="todo-main"><strong>{todo.title}</strong><span>{todo.time ?? 'No time'} · {todo.priority}</span></div>
              <button type="button" className="icon-button" aria-label={`Delete ${todo.title}`} onClick={() => void deleteTodo(todo)}><Trash2 size={16} /></button>
            </article>
          ))}
        </section>
      ))}

      {completed.length > 0 && (
        <section className="todo-section">
          <div className="todo-section-heading"><h2>Completed</h2><span>{completed.length}</span></div>
          {completed.map((todo) => (
            <article className="todo-row card todo-completed" key={todo.id}>
              <button type="button" className="todo-check checked" aria-label={`Uncomplete ${todo.title}`} onClick={() => void toggleTodo(todo)}><Check size={14} /></button>
              <div className="todo-main"><strong>{todo.title}</strong><span>{todo.date}</span></div>
              <button type="button" className="icon-button" aria-label={`Delete ${todo.title}`} onClick={() => void deleteTodo(todo)}><Trash2 size={16} /></button>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
