import { useEffect, useMemo, useState } from 'react'
import { format, subDays } from 'date-fns'
import { Minus, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { db } from '../../db/database'
import { calculateStreak, isHabitComplete } from '../../lib/habits'
import type { Habit, HabitLog } from '../../types/models'

function localKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function HabitsPage() {
  const [habits, setHabits] = useState<Habit[]>([])
  const [logs, setLogs] = useState<HabitLog[]>([])
  const [editing, setEditing] = useState<Habit | null>(null)
  const [today] = useState(() => new Date())
  const todayKey = localKey(today)

  useEffect(() => {
    if (!('indexedDB' in window)) return
    let active = true
    void Promise.all([db.habits.toArray(), db.habitLogs.toArray()]).then(([savedHabits, savedLogs]) => {
      if (active) {
        setHabits(savedHabits)
        setLogs(savedLogs)
      }
    })
    return () => { active = false }
  }, [])

  const valueFor = (habitId: string) => logs.find((log) => log.habitId === habitId && log.date === todayKey)?.value ?? 0

  const setHabitValue = async (habit: Habit, value: number) => {
    const safeValue = Math.max(0, value)
    const existing = logs.find((log) => log.habitId === habit.id && log.date === todayKey)
    const log: HabitLog = {
      id: existing?.id ?? crypto.randomUUID(),
      habitId: habit.id,
      date: todayKey,
      value: safeValue,
      completed: isHabitComplete(habit, safeValue),
    }
    await db.habitLogs.put(log)
    setLogs((current) => existing
      ? current.map((item) => item.id === existing.id ? log : item)
      : [...current, log])
  }

  const saveHabit = async () => {
    if (!editing?.title.trim()) return
    await db.habits.put(editing)
    setHabits((current) => current.some((habit) => habit.id === editing.id)
      ? current.map((habit) => habit.id === editing.id ? editing : habit)
      : [...current, editing])
    setEditing(null)
  }

  const deleteHabit = async (habit: Habit) => {
    if (!window.confirm(`Delete "${habit.title}"?`)) return
    await db.habits.delete(habit.id)
    await db.habitLogs.where('habitId').equals(habit.id).delete()
    setHabits((current) => current.filter((item) => item.id !== habit.id))
    setLogs((current) => current.filter((item) => item.habitId !== habit.id))
  }

  const newHabit = (): Habit => ({
    id: crypto.randomUUID(),
    title: '',
    kind: 'yes-no',
    target: 1,
    frequency: 'day',
    restDayEnabled: false,
  })

  const heatmapDays = useMemo(() => Array.from({ length: 365 }, (_, index) => subDays(today, 364 - index)), [today])

  return (
    <div className="page habits-page">
      <header className="page-header">
        <div><p className="eyebrow">Small steps, steady growth</p><h1>Habits</h1></div>
        <button className="primary-button habit-add" type="button" onClick={() => setEditing(newHabit())}><Plus size={18} /> Add habit</button>
      </header>

      {habits.length === 0 ? (
        <section className="card empty-state habit-empty">
          <div className="empty-icon"><RotateCcw size={22} /></div>
          <h3>Start a gentle ritual</h3>
          <p>Add a yes/no, count or duration habit. Your streak will grow one honest day at a time.</p>
        </section>
      ) : (
        <section className="habit-list">
          {habits.map((habit) => {
            const value = valueFor(habit.id)
            const streak = calculateStreak(habit, logs, today)
            return (
              <article className="habit-row card" key={habit.id}>
                <button type="button" className="habit-main" onClick={() => setEditing(habit)}>
                  <span className="habit-kind">{habit.kind === 'yes-no' ? 'Daily' : `${habit.target}${habit.kind === 'duration' ? ' min' : ''}`}</span>
                  <strong>{habit.title}</strong>
                  <span>{streak.current} day streak · Best {streak.best}</span>
                </button>
                {habit.kind === 'yes-no' ? (
                  <button type="button" className={`habit-check ${value >= 1 ? 'checked' : ''}`} aria-label={`Mark ${habit.title} complete`} onClick={() => void setHabitValue(habit, value >= 1 ? 0 : 1)}>
                    {value >= 1 ? '✓' : ''}
                  </button>
                ) : (
                  <div className="counter-control">
                    <button type="button" aria-label={`Decrease ${habit.title}`} onClick={() => void setHabitValue(habit, value - 1)}><Minus size={15} /></button>
                    <strong>{value}</strong>
                    <button type="button" aria-label={`Increase ${habit.title}`} onClick={() => void setHabitValue(habit, value + 1)}><Plus size={15} /></button>
                  </div>
                )}
                <button type="button" className="icon-button" aria-label={`Delete ${habit.title}`} onClick={() => void deleteHabit(habit)}><Trash2 size={16} /></button>
              </article>
            )
          })}
        </section>
      )}

      {habits.length > 0 && (
        <section className="heatmap-card card">
          <div className="card-heading-row"><h2>Yearly rhythm</h2><span>Last 365 days</span></div>
          <div className="heatmap" aria-label="Habit completion heatmap">
            {heatmapDays.map((day) => {
              const key = localKey(day)
              const dayLogs = logs.filter((log) => log.date === key)
              const completed = dayLogs.filter((log) => log.completed).length
              return <span key={key} className={`heat-level heat-${Math.min(4, completed)}`} title={`${format(day, 'MMM d')}: ${completed} completed`} />
            })}
          </div>
        </section>
      )}

      {editing && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}>
          <section className="routine-modal card" role="dialog" aria-modal="true" aria-labelledby="habit-dialog-title">
            <div className="modal-heading"><div><p className="eyebrow">Habit</p><h2 id="habit-dialog-title">{editing.title ? 'Edit habit' : 'New habit'}</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setEditing(null)}>×</button></div>
            <label>Title<input autoFocus value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} placeholder="Drink water" /></label>
            <div className="form-grid">
              <label>Type<select value={editing.kind} onChange={(event) => setEditing({ ...editing, kind: event.target.value as Habit['kind'] })}><option value="yes-no">Yes / no</option><option value="count">Count</option><option value="duration">Duration (minutes)</option></select></label>
              <label>Target<input type="number" min="1" value={editing.target} onChange={(event) => setEditing({ ...editing, target: Math.max(1, Number(event.target.value)) })} /></label>
              <label>Goal<select value={editing.frequency} onChange={(event) => setEditing({ ...editing, frequency: event.target.value as Habit['frequency'] })}><option value="day">Per day</option><option value="week">Times per week</option></select></label>
              <label>Rest day<select value={editing.restWeekday ?? ''} onChange={(event) => setEditing({ ...editing, restDayEnabled: Boolean(event.target.value), restWeekday: event.target.value ? Number(event.target.value) : undefined })}><option value="">None</option>{['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((name, index) => <option key={name} value={index}>{name}</option>)}</select></label>
            </div>
            <div className="modal-actions"><button type="button" className="primary-button" onClick={() => void saveHabit()}>Save habit</button></div>
          </section>
        </div>
      )}
    </div>
  )
}
