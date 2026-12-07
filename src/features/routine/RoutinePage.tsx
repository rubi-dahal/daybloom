import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { addDays, format, startOfWeek } from 'date-fns'
import { CalendarDays, Copy, Plus, Save, Trash2, X } from 'lucide-react'
import { db } from '../../db/database'
import { repeatMatchesDate, toLocalDateKey, timesOverlap } from '../../lib/routine'
import type { Category, DayType, Priority, RoutineItem } from '../../types/models'

const categoryColors: Record<Category, string> = {
  Study: 'var(--lavender)',
  College: 'var(--sky)',
  Work: 'var(--peach)',
  Health: 'var(--mint)',
  Personal: 'var(--pink)',
  Rest: '#ddd8e8',
}

const emptyItem = (): RoutineItem => ({
  id: crypto.randomUUID(),
  title: '',
  category: 'Study',
  startTime: '09:00',
  endTime: '10:00',
  priority: 'medium',
  repeatRule: 'daily',
  weekdays: [1, 2, 3, 4, 5],
  intervalDays: 1,
  startDate: toLocalDateKey(new Date()),
})

export function RoutinePage() {
  const [items, setItems] = useState<RoutineItem[]>([])
  const [dayTypes, setDayTypes] = useState<DayType[]>([])
  const [editing, setEditing] = useState<RoutineItem | null>(null)
  const [view, setView] = useState<'list' | 'week'>('week')
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedDayType, setSelectedDayType] = useState('College')
  const [today] = useState(() => new Date())

  useEffect(() => {
    let active = true
    const load = async () => {
      const [savedItems, savedTypes] = await Promise.all([db.routineItems.toArray(), db.dayTypes.toArray()])
      if (active) {
        setItems(savedItems)
        setDayTypes(savedTypes)
      }
    }
    void load()
    return () => { active = false }
  }, [])

  const weekStart = startOfWeek(addDays(today, weekOffset * 7), { weekStartsOn: 0 })
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))

  const overlappingIds = useMemo(() => {
    const ids = new Set<string>()
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        if (timesOverlap(items[i].startTime, items[i].endTime, items[j].startTime, items[j].endTime)) {
          ids.add(items[i].id)
          ids.add(items[j].id)
        }
      }
    }
    return ids
  }, [items])

  const saveItem = async () => {
    if (!editing?.title.trim()) return
    await db.routineItems.put(editing)
    setItems((current) => {
      const exists = current.some((item) => item.id === editing.id)
      return exists ? current.map((item) => item.id === editing.id ? editing : item) : [...current, editing]
    })
    setEditing(null)
  }

  const deleteItem = async (id: string) => {
    if (!window.confirm('Delete this routine block?')) return
    await db.routineItems.delete(id)
    setItems((current) => current.filter((item) => item.id !== id))
  }

  const duplicateItem = async (item: RoutineItem) => {
    const duplicate = { ...item, id: crypto.randomUUID(), title: `${item.title} copy` }
    await db.routineItems.put(duplicate)
    setItems((current) => [...current, duplicate])
  }

  const saveTemplate = async () => {
    if (!items.length) return
    const templateName = window.prompt('Template name', `${selectedDayType} routine`)
    if (!templateName?.trim()) return
    await db.dayTypes.put({
      id: crypto.randomUUID(),
      name: selectedDayType as DayType['name'],
      title: templateName.trim(),
      color: categoryColors.Study,
      routineItemIds: items.map((item) => item.id),
    })
    setDayTypes(await db.dayTypes.toArray())
  }

  const toggleWeekday = (day: number) => {
    if (!editing) return
    const weekdays = editing.weekdays ?? []
    setEditing({
      ...editing,
      weekdays: weekdays.includes(day) ? weekdays.filter((value) => value !== day) : [...weekdays, day].sort(),
    })
  }

  return (
    <div className="page routine-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Plan your rhythm</p>
          <h1>Routine builder</h1>
        </div>
        <button className="primary-button routine-add" type="button" onClick={() => setEditing(emptyItem())}>
          <Plus size={18} /> Add block
        </button>
      </header>

      <div className="routine-toolbar card">
        <div className="day-type-tabs" role="tablist" aria-label="Day types">
          {(['College', 'Holiday', 'Exam', 'Custom'] as const).map((name) => (
            <button key={name} type="button" role="tab" aria-selected={selectedDayType === name} className={selectedDayType === name ? 'selected' : ''} onClick={() => setSelectedDayType(name)}>
              {name}
            </button>
          ))}
        </div>
        <div className="view-actions">
          <button type="button" className="soft-button" onClick={saveTemplate}><Save size={16} /> Save template</button>
          <div className="segmented">
            <button type="button" className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')}>List</button>
            <button type="button" className={view === 'week' ? 'selected' : ''} onClick={() => setView('week')}>Week</button>
          </div>
        </div>
      </div>

      {overlappingIds.size > 0 && (
        <div className="overlap-warning" role="status">Some blocks overlap. Adjust their times to keep the day comfortable.</div>
      )}

      {view === 'week' ? (
        <section className="week-card card" aria-label="Week grid">
          <div className="week-header">
            <button type="button" className="icon-button" aria-label="Previous week" onClick={() => setWeekOffset((value) => value - 1)}>‹</button>
            <div>
              <strong>{format(weekStart, 'MMMM d')}–{format(addDays(weekStart, 6), 'MMMM d')}</strong>
              <span>{format(weekStart, 'yyyy')}</span>
            </div>
            <button type="button" className="icon-button" aria-label="Next week" onClick={() => setWeekOffset((value) => value + 1)}>›</button>
          </div>
          <div className="week-grid">
            {weekDays.map((day) => {
              const dateKey = toLocalDateKey(day)
              const dayItems = items.filter((item) => repeatMatchesDate(item, dateKey)).sort((a, b) => a.startTime.localeCompare(b.startTime))
              return (
                <div className="week-day" key={dateKey}>
                  <div className="week-day-heading">
                    <span>{format(day, 'EEE')}</span>
                    <strong>{format(day, 'd')}</strong>
                  </div>
                  <div className="week-blocks">
                    {dayItems.map((item) => (
                      <button key={item.id} type="button" className={`routine-block ${overlappingIds.has(item.id) ? 'overlap' : ''}`} style={{ '--block-color': categoryColors[item.category] } as CSSProperties} onClick={() => setEditing(item)}>
                        <strong>{item.title}</strong>
                        <span>{item.startTime}–{item.endTime}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ) : (
        <section className="routine-list" aria-label="Routine blocks">
          {items.length === 0 ? (
            <div className="card empty-state routine-empty">
              <div className="empty-icon"><CalendarDays size={22} /></div>
              <h3>Build your first routine</h3>
              <p>Start with one block. You can repeat it, resize it and shape it as your week develops.</p>
            </div>
          ) : items.map((item) => (
            <article className="routine-row card" key={item.id}>
              <span className="category-bar" style={{ background: categoryColors[item.category] }} />
              <button type="button" className="routine-row-main" onClick={() => setEditing(item)}>
                <strong>{item.title}</strong>
                <span>{item.startTime}–{item.endTime} · {item.category}</span>
              </button>
              <button type="button" className="icon-button" aria-label={`Duplicate ${item.title}`} onClick={() => void duplicateItem(item)}><Copy size={16} /></button>
              <button type="button" className="icon-button" aria-label={`Delete ${item.title}`} onClick={() => void deleteItem(item.id)}><Trash2 size={16} /></button>
            </article>
          ))}
        </section>
      )}

      {dayTypes.length > 0 && (
        <div className="saved-types">
          <span>Saved templates</span>
          {dayTypes.map((type) => <button type="button" key={type.id}>{type.name}</button>)}
        </div>
      )}

      {editing && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}>
          <section className="routine-modal card" role="dialog" aria-modal="true" aria-labelledby="routine-dialog-title">
            <div className="modal-heading">
              <div><p className="eyebrow">Routine block</p><h2 id="routine-dialog-title">{editing.title ? 'Edit block' : 'New block'}</h2></div>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>
            <label>Title<input autoFocus value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} placeholder="Study algorithms" /></label>
            <div className="form-grid">
              <label>Category<select value={editing.category} onChange={(event) => setEditing({ ...editing, category: event.target.value as Category })}>{Object.keys(categoryColors).map((category) => <option key={category}>{category}</option>)}</select></label>
              <label>Priority<select value={editing.priority} onChange={(event) => setEditing({ ...editing, priority: event.target.value as Priority })}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
              <label>Start<input type="time" step="300" value={editing.startTime} onChange={(event) => setEditing({ ...editing, startTime: event.target.value })} /></label>
              <label>End<input type="time" step="300" value={editing.endTime} onChange={(event) => setEditing({ ...editing, endTime: event.target.value })} /></label>
            </div>
            <label>Notes<textarea value={editing.notes ?? ''} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} placeholder="Optional details..." /></label>
            <div className="repeat-section">
              <strong>Repeat</strong>
              <div className="repeat-options">
                {(['daily', 'weekdays', 'interval'] as const).map((rule) => <button type="button" key={rule} className={editing.repeatRule === rule ? 'selected' : ''} onClick={() => setEditing({ ...editing, repeatRule: rule })}>{rule === 'weekdays' ? 'Selected days' : rule === 'interval' ? 'Every N days' : 'Daily'}</button>)}
              </div>
              {editing.repeatRule === 'weekdays' && (
                <div className="weekday-picker">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name, day) => <button type="button" key={name} className={(editing.weekdays ?? []).includes(day) ? 'selected' : ''} onClick={() => toggleWeekday(day)}>{name}</button>)}
                </div>
              )}
              {editing.repeatRule === 'interval' && (
                <label className="inline-field">Every <input type="number" min="1" value={editing.intervalDays ?? 1} onChange={(event) => setEditing({ ...editing, intervalDays: Math.max(1, Number(event.target.value)) })} /> days</label>
              )}
            </div>
            <div className="form-grid">
              <label>Start date<input type="date" value={editing.startDate} onChange={(event) => setEditing({ ...editing, startDate: event.target.value })} /></label>
              <label>End date<input type="date" value={editing.endDate ?? ''} onChange={(event) => setEditing({ ...editing, endDate: event.target.value || undefined })} /></label>
            </div>
            <div className="modal-actions">
              {items.some((item) => item.id === editing.id) && <button type="button" className="danger-button" onClick={() => void deleteItem(editing.id)}>Delete</button>}
              <button type="button" className="primary-button" onClick={() => void saveItem()}>Save block</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
