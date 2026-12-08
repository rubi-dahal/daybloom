import { useState } from 'react'
import { CalendarDays, Clock3, Flag, Hash, Plus } from 'lucide-react'
import { db } from '../../db/database'
import { mutate } from '../../db/actions'
import { parseQuickTodo } from '../../lib/quickAdd'
import { formatDateShort, formatTime, toDateKey, addDaysKey } from '../../lib/dates'
import type { Todo } from '../../types/models'

export async function createTodo(text: string): Promise<Todo | null> {
  if (!text.trim()) return null
  const parsed = parseQuickTodo(text)
  const todo: Todo = {
    id: crypto.randomUUID(),
    title: parsed.title,
    date: parsed.date,
    time: parsed.time,
    priority: parsed.priority,
    completed: false,
    subtasks: [],
    tags: parsed.tags,
    createdAt: Date.now(),
  }
  await mutate(`Added “${todo.title}”`, { todos: [todo.id] }, async () => { await db.todos.put(todo) })
  return todo
}

function dayLabel(date: string): string {
  const today = toDateKey()
  if (date === today) return 'Today'
  if (date === addDaysKey(today, 1)) return 'Tomorrow'
  return formatDateShort(date)
}

/** Natural-language to-do input with a live preview of what it understood. */
export function QuickAddForm({ autoFocus, onAdded }: { autoFocus?: boolean; onAdded?: (todo: Todo) => void }) {
  const [text, setText] = useState('')
  const parsed = text.trim() ? parseQuickTodo(text) : null

  const submit = async () => {
    const todo = await createTodo(text)
    if (todo) {
      setText('')
      onAdded?.(todo)
    }
  }

  return (
    <form className="quick-add" onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <div className="quick-add-row">
        <input
          data-autofocus={autoFocus ? true : undefined}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="revise algorithms tomorrow 7pm #study"
          aria-label="Quick add to-do"
          aria-describedby="quick-add-help"
          maxLength={160}
        />
        <button type="submit" className="primary-button" disabled={!text.trim()}><Plus size={17} /> Add</button>
      </div>
      {parsed ? (
        <div className="quick-preview" id="quick-add-help" aria-live="polite">
          <span><strong>{parsed.title}</strong></span>
          <span><CalendarDays size={13} aria-hidden="true" /> {dayLabel(parsed.date)}</span>
          {parsed.time && <span><Clock3 size={13} aria-hidden="true" /> {formatTime(parsed.time)}</span>}
          <span><Flag size={13} aria-hidden="true" /> {parsed.priority}</span>
          {parsed.tags.map((tag) => <span key={tag}><Hash size={13} aria-hidden="true" />{tag}</span>)}
        </div>
      ) : (
        <p className="hint small" id="quick-add-help">Understands dates (tomorrow, friday, next week, 2026-12-20), times (7pm, 18:30), #tags and !high or !low.</p>
      )}
    </form>
  )
}
