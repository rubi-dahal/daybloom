import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Flame, Plus, Trophy } from 'lucide-react'
import { format } from 'date-fns'
import { db } from '../../db/database'
import { mutate } from '../../db/actions'
import { useTodayKey } from '../../hooks/useData'
import { addDaysKey, dateRange, formatDateShort, fromDateKey, orderedWeekdays, weekStartKey, WEEKDAY_SHORT } from '../../lib/dates'
import { calculateStreak, dailyCompletion, habitTargetLabel, weekProgress } from '../../lib/habits'
import type { AccentName, Habit, HabitKind } from '../../types/models'
import { confirmAction, useAppStore } from '../../store/appStore'
import { EmptyState, PageHeader, Switch, accentStyle } from '../../components/ui'
import { Modal } from '../../components/Modal'
import { HabitControl } from './HabitControl'
import { ColorPicker } from '../routine/RoutineDialogs'

function newHabit(order: number, today: string): Habit {
  return {
    id: crypto.randomUUID(),
    title: '',
    kind: 'yes-no',
    target: 1,
    frequency: 'daily',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    timesPerWeek: 3,
    restDay: true,
    color: 'mint',
    startDate: today,
    order,
  }
}

export function HabitsPage() {
  const today = useTodayKey()
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  const habits = useLiveQuery(() => db.habits.orderBy('order').filter((habit) => !habit.archived).toArray(), [])
  const logs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? []
  const [editing, setEditing] = useState<{ habit: Habit; isNew: boolean } | null>(null)
  const [heatmapHabit, setHeatmapHabit] = useState('all')

  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (!params.get('new') || habits === undefined) return
    setEditing({ habit: newHabit(habits.length, today), isNew: true })
    setParams({}, { replace: true })
  }, [params, habits, setParams, today])

  const list = habits ?? []
  const todayLogs = new Map(logs.filter((log) => log.date === today).map((log) => [log.habitId, log.value]))

  return (
    <div className="page habits-page">
      <PageHeader
        eyebrow="Small steps, steady growth"
        title="Habits"
        actions={<button type="button" className="primary-button" onClick={() => setEditing({ habit: newHabit(list.length, today), isNew: true })}><Plus size={18} /> Add habit</button>}
      />

      {habits === undefined ? null : list.length === 0 ? (
        <section className="card">
          <EmptyState icon={Flame} title="Start a gentle ritual" action={<button type="button" className="soft-button" onClick={() => setEditing({ habit: newHabit(0, today), isNew: true })}><Plus size={16} /> Add a habit</button>}>
            Track a yes/no habit, a count such as glasses of water, or minutes of something you love. Streaks count only the days you schedule.
          </EmptyState>
        </section>
      ) : (
        <>
          <ul className="habit-list">
            {list.map((habit) => {
              const streak = calculateStreak(habit, logs, today, weekStartsOn)
              const week = weekProgress(habit, logs, today, weekStartsOn)
              return (
                <li key={habit.id} className="card habit-row" style={accentStyle(habit.color)}>
                  <button type="button" className="habit-main" onClick={() => setEditing({ habit, isNew: false })} aria-label={`Edit ${habit.title}`}>
                    <span className="habit-swatch" aria-hidden="true" />
                    <span className="habit-text">
                      <strong>{habit.title}</strong>
                      <span>{habitTargetLabel(habit)}{habit.restDay && habit.frequency === 'daily' ? ' · rest day on' : ''}</span>
                    </span>
                  </button>
                  <div className="habit-stats">
                    <span title="Current streak"><Flame size={14} aria-hidden="true" /> {streak.current} {streak.unit === 'weeks' ? 'wk' : 'd'}<span className="sr-only"> current streak</span></span>
                    <span title="Best streak"><Trophy size={14} aria-hidden="true" /> {streak.best}<span className="sr-only"> best streak</span></span>
                    <span title="This week">{week.done}/{week.target} this week</span>
                  </div>
                  <HabitControl habit={habit} date={today} value={todayLogs.get(habit.id) ?? 0} />
                </li>
              )
            })}
          </ul>

          <section className="card heatmap-card" aria-labelledby="heatmap-title">
            <div className="card-heading-row">
              <h2 id="heatmap-title">Your year</h2>
              <label className="compact-select">
                <span className="sr-only">Habit shown in heatmap</span>
                <select value={heatmapHabit} onChange={(event) => setHeatmapHabit(event.target.value)}>
                  <option value="all">All habits</option>
                  {list.map((habit) => <option key={habit.id} value={habit.id}>{habit.title}</option>)}
                </select>
              </label>
            </div>
            <Heatmap habits={heatmapHabit === 'all' ? list : list.filter((habit) => habit.id === heatmapHabit)} logs={logs} today={today} weekStartsOn={weekStartsOn} />
          </section>
        </>
      )}

      {editing && <HabitDialog habit={editing.habit} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Heatmap({ habits, logs, today, weekStartsOn }: { habits: Habit[]; logs: Parameters<typeof dailyCompletion>[1]; today: string; weekStartsOn: number }) {
  const start = weekStartKey(addDaysKey(today, -364), weekStartsOn)
  const days = useMemo(() => dateRange(start, today), [start, today])
  const completion = useMemo(() => dailyCompletion(habits, logs, days), [habits, logs, days])
  const weeks: string[][] = []
  for (let index = 0; index < days.length; index += 7) weeks.push(days.slice(index, index + 7))
  const tracked = [...completion.values()].filter((value) => value !== null)
  const perfect = tracked.filter((value) => value === 1).length

  const level = (value: number | null | undefined) => {
    if (value === null || value === undefined) return 'none'
    if (value === 0) return '0'
    if (value < 0.34) return '1'
    if (value < 0.67) return '2'
    if (value < 1) return '3'
    return '4'
  }

  return (
    <>
      <div className="heatmap-scroll">
        <div className="heatmap" role="img" aria-label={`Habit heatmap for the past year: ${perfect} days with every scheduled habit done, out of ${tracked.length} scheduled days.`}>
          <div className="heatmap-days" aria-hidden="true">
            {orderedWeekdays(weekStartsOn).map((day, index) => <span key={day}>{index % 2 === 1 ? WEEKDAY_SHORT[day].slice(0, 1) : ''}</span>)}
          </div>
          {weeks.map((week) => (
            <div key={week[0]} className="heatmap-week" aria-hidden="true">
              {week.map((date) => {
                const value = completion.get(date)
                return (
                  <span
                    key={date}
                    className={`heat heat-${level(value)}`}
                    title={`${formatDateShort(date)}: ${value === null || value === undefined ? 'nothing scheduled' : `${Math.round(value * 100)}% done`}`}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="heatmap-legend" aria-hidden="true">
        <span>{format(fromDateKey(start), 'MMM yyyy')}</span>
        <span className="heatmap-scale">Less <span className="heat heat-0" /><span className="heat heat-1" /><span className="heat heat-2" /><span className="heat heat-3" /><span className="heat heat-4" /> More</span>
      </div>
    </>
  )
}

function HabitDialog({ habit, isNew, onClose }: { habit: Habit; isNew: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(habit)
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  const set = <K extends keyof Habit>(key: K, value: Habit[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const valid = draft.title.trim() && (draft.frequency === 'weekly' || draft.weekdays.length > 0)

  const save = async () => {
    if (!valid) return
    const next = { ...draft, title: draft.title.trim(), target: draft.kind === 'yes-no' ? 1 : Math.max(1, draft.target) }
    await mutate(isNew ? `${next.title} added` : `${next.title} saved`, { habits: [next.id] }, async () => { await db.habits.put(next) })
    onClose()
  }

  const remove = async () => {
    const ok = await confirmAction({ title: `Delete “${habit.title}”?`, message: 'The habit and all its history will be removed. You can undo this right after.' })
    if (!ok) return
    const logIds = (await db.habitLogs.where('habitId').equals(habit.id).primaryKeys()) as string[]
    await mutate(`${habit.title} deleted`, { habits: [habit.id], habitLogs: logIds }, async () => {
      await db.habits.delete(habit.id)
      await db.habitLogs.bulkDelete(logIds)
    })
    onClose()
  }

  const toggleDay = (day: number) => set('weekdays', draft.weekdays.includes(day) ? draft.weekdays.filter((value) => value !== day) : [...draft.weekdays, day].sort())

  return (
    <Modal
      title={isNew ? 'New habit' : 'Edit habit'}
      eyebrow="Habit"
      onClose={onClose}
      footer={(
        <>
          {!isNew && <button type="button" className="ghost-button danger-text mr-auto" onClick={() => void remove()}>Delete</button>}
          <button type="button" className="primary-button" disabled={!valid} onClick={() => void save()}>{isNew ? 'Add habit' : 'Save'}</button>
        </>
      )}
    >
      <form onSubmit={(event) => { event.preventDefault(); void save() }}>
        <label className="field">Title<input data-autofocus value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="Drink water" maxLength={60} /></label>
        <div className="form-grid">
          <label className="field">Type
            <select value={draft.kind} onChange={(event) => { const kind = event.target.value as HabitKind; setDraft((current) => ({ ...current, kind, target: kind === 'yes-no' ? 1 : kind === 'duration' ? Math.max(current.target, 15) : Math.max(current.target, 2) })) }}>
              <option value="yes-no">Yes / no</option>
              <option value="count">Count</option>
              <option value="duration">Duration (minutes)</option>
            </select>
          </label>
          {draft.kind !== 'yes-no' && (
            <label className="field">Daily target{draft.kind === 'duration' ? ' (min)' : ''}
              <input type="number" min={1} value={draft.target} onChange={(event) => set('target', Math.max(1, Number(event.target.value) || 1))} />
            </label>
          )}
          {draft.kind === 'count' && (
            <label className="field">Unit<input value={draft.unit ?? ''} onChange={(event) => set('unit', event.target.value || undefined)} placeholder="glasses" maxLength={20} /></label>
          )}
          <label className="field">Colour<ColorPicker value={draft.color} onChange={(color: AccentName) => set('color', color)} label="Habit colour" /></label>
        </div>

        <fieldset className="fieldset">
          <legend>How often</legend>
          <div className="chip-row" role="radiogroup" aria-label="How often">
            <button type="button" role="radio" aria-checked={draft.frequency === 'daily'} className={`chip ${draft.frequency === 'daily' ? 'selected' : ''}`} onClick={() => set('frequency', 'daily')}>On chosen days</button>
            <button type="button" role="radio" aria-checked={draft.frequency === 'weekly'} className={`chip ${draft.frequency === 'weekly' ? 'selected' : ''}`} onClick={() => set('frequency', 'weekly')}>Times per week</button>
          </div>
          {draft.frequency === 'daily' ? (
            <div className="chip-row mt-3" role="group" aria-label="Scheduled days">
              {orderedWeekdays(weekStartsOn).map((day) => (
                <button key={day} type="button" aria-pressed={draft.weekdays.includes(day)} className={`chip day-chip ${draft.weekdays.includes(day) ? 'selected' : ''}`} onClick={() => toggleDay(day)}>{WEEKDAY_SHORT[day]}</button>
              ))}
            </div>
          ) : (
            <label className="field inline mt-3">
              <input type="number" min={1} max={7} value={draft.timesPerWeek} onChange={(event) => set('timesPerWeek', Math.min(7, Math.max(1, Number(event.target.value) || 1)))} />
              days a week
            </label>
          )}
        </fieldset>

        {draft.frequency === 'daily' && (
          <Switch checked={draft.restDay} onChange={(value) => set('restDay', value)} label="Weekly rest day" description="One missed scheduled day each week won’t break your streak." />
        )}
        <label className="field mt-3">Reminder time (optional)
          <input type="time" value={draft.reminderTime ?? ''} onChange={(event) => set('reminderTime', event.target.value || undefined)} />
        </label>
        <button type="submit" hidden>Save</button>
      </form>
    </Modal>
  )
}
