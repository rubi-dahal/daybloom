import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ChevronLeft, ChevronRight, Leaf, Sprout, Trophy } from 'lucide-react'
import { db } from '../../db/database'
import { useTodayKey } from '../../hooks/useData'
import { useSuggestions } from '../../hooks/useSuggestions'
import { addDaysKey, dateRange, formatDateShort, formatDuration, WEEKDAY_LONG, weekdayOf, weekStartKey } from '../../lib/dates'
import { dayStats } from '../../lib/insights'
import { calculateStreak, isHabitComplete, isScheduledDay } from '../../lib/habits'
import { useAppStore } from '../../store/appStore'
import { PageHeader } from '../../components/ui'
import { SuggestionItem } from './SuggestionsPanel'

export function ReviewPage() {
  const today = useTodayKey()
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  const [offset, setOffset] = useState(0)
  const from = addDaysKey(weekStartKey(today, weekStartsOn), offset * 7)
  const weekEnd = addDaysKey(from, 6)
  const to = weekEnd > today ? today : weekEnd
  const { suggestions, learning } = useSuggestions()

  const data = useLiveQuery(async () => {
    const [occurrences, habits, habitLogs, todos, sessions, checkIns] = await Promise.all([
      db.occurrences.where('date').between(from, to, true, true).toArray(),
      db.habits.filter((habit) => !habit.archived).toArray(),
      db.habitLogs.toArray(),
      db.todos.toArray(),
      db.focusSessions.where('date').between(from, to, true, true).toArray(),
      db.checkIns.where('date').between(from, to, true, true).toArray(),
    ])
    return { occurrences, habits, habitLogs, todos, sessions, checkIns }
  }, [from, to])

  const review = useMemo(() => {
    if (!data) return null
    const stats = dayStats(data.occurrences, from, to)
    const tracked = stats.filter((day) => day.tracked)
    const live = data.occurrences.filter((occurrence) => !occurrence.cancelled && tracked.some((day) => day.date === occurrence.date))
    const wins: string[] = []
    const misses: string[] = []

    if (tracked.length) {
      const best = [...tracked].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0]
      const avg = Math.round(tracked.reduce((sum, day) => sum + (day.score ?? 0), 0) / tracked.length)
      wins.push(`Average day score of ${avg}% across ${tracked.length} tracked day${tracked.length === 1 ? '' : 's'}.`)
      if (best.score !== null && best.score > 0) wins.push(`Best day: ${WEEKDAY_LONG[weekdayOf(best.date)]}, ${formatDateShort(best.date)}, at ${best.score}%.`)
      const highDone = live.filter((o) => o.priority === 'high' && o.status === 'done').length
      if (highDone) wins.push(`${highDone} high-priority block${highDone === 1 ? '' : 's'} done.`)
    }
    const focusMinutes = data.sessions.reduce((sum, session) => sum + session.seconds / 60, 0)
    if (focusMinutes >= 1) wins.push(`${formatDuration(focusMinutes)} of focused time.`)
    const todosDone = data.todos.filter((todo) => todo.completed && todo.completedAt && todo.date >= from && todo.date <= to).length
    if (todosDone) wins.push(`${todosDone} to-do${todosDone === 1 ? '' : 's'} finished.`)
    for (const habit of data.habits) {
      const streak = calculateStreak(habit, data.habitLogs, to, weekStartsOn)
      if (streak.current >= 3) wins.push(`${habit.title}: a ${streak.current}-${streak.unit === 'weeks' ? 'week' : 'day'} streak.`)
    }

    const skippedByTitle = new Map<string, number>()
    for (const occurrence of live) if (occurrence.status === 'skipped') skippedByTitle.set(occurrence.title, (skippedByTitle.get(occurrence.title) ?? 0) + 1)
    for (const [title, count] of [...skippedByTitle.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
      if (count >= 2) misses.push(`“${title}” was skipped ${count} times.`)
    }
    for (const habit of data.habits) {
      const days = dateRange(from, to).filter((date) => date < today && isScheduledDay(habit, date))
      if (habit.frequency === 'weekly' || days.length === 0) continue
      const done = days.filter((date) => isHabitComplete(habit, data.habitLogs.find((log) => log.habitId === habit.id && log.date === date)?.value ?? 0)).length
      if (done / days.length < 0.5) misses.push(`${habit.title} happened on ${done} of ${days.length} scheduled days.`)
    }
    const overdue = data.todos.filter((todo) => !todo.completed && todo.date < today && todo.date >= from && todo.date <= to).length
    if (overdue) misses.push(`${overdue} to-do${overdue === 1 ? '' : 's'} from this week still open.`)
    const untracked = stats.filter((day) => !day.tracked && day.date < today).length
    if (untracked) misses.push(`${untracked} day${untracked === 1 ? '' : 's'} not tracked. That’s fine. Insights simply skip them.`)

    const notes = data.checkIns.filter((entry) => entry.changeTomorrow).map((entry) => ({ date: entry.date, text: entry.changeTomorrow! }))
    return { wins, misses, notes }
  }, [data, from, to, today, weekStartsOn])

  const top = suggestions.slice(0, 3)

  return (
    <div className="page review-page">
      <PageHeader eyebrow={<Link to="/insights" className="text-link"><ArrowLeft size={14} aria-hidden="true" /> Insights</Link>} title="Weekly review">
        <div className="range-nav mt-2">
          <button type="button" className="icon-button small" aria-label="Previous week" onClick={() => setOffset(offset - 1)}><ChevronLeft size={16} /></button>
          <strong>{formatDateShort(from)} – {formatDateShort(weekEnd)}</strong>
          <button type="button" className="icon-button small" aria-label="Next week" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={16} /></button>
        </div>
      </PageHeader>

      {review && (
        <div className="review-grid">
          <section className="card review-card wins" aria-labelledby="wins-title">
            <h2 id="wins-title"><Trophy size={18} aria-hidden="true" /> Wins</h2>
            {review.wins.length ? <ul>{review.wins.map((win) => <li key={win}>{win}</li>)}</ul> : <p className="muted small">Nothing tracked this week yet. Every marked block, habit and focus session shows up here.</p>}
          </section>
          <section className="card review-card misses" aria-labelledby="misses-title">
            <h2 id="misses-title"><Leaf size={18} aria-hidden="true" /> Room to adjust</h2>
            {review.misses.length ? <ul>{review.misses.map((miss) => <li key={miss}>{miss}</li>)}</ul> : <p className="muted small">Nothing stands out. A steady week.</p>}
          </section>
          <section className="card review-card span-2" aria-labelledby="changes-title">
            <h2 id="changes-title"><Sprout size={18} aria-hidden="true" /> Three suggested changes</h2>
            <p className="muted small">Based on your latest data. Apply one, or dismiss it. Both can be undone.</p>
            {top.length > 0 && <ul className="suggestion-list">{top.map((suggestion) => <SuggestionItem key={suggestion.id} suggestion={suggestion} />)}</ul>}
            {top.length < 3 && (
              <div className="learning">
                <p className="small">{top.length === 0 ? 'No changes to suggest yet.' : `Only ${top.length} change${top.length === 1 ? '' : 's'} can be backed by your data right now.`} DayBloom won’t guess from too little data.</p>
                {learning.length > 0 && <ul>{learning.slice(0, 4).map((item) => <li key={item.message}>{item.message}</li>)}</ul>}
              </div>
            )}
          </section>
          {review.notes.length > 0 && (
            <section className="card review-card span-2" aria-labelledby="notes-title">
              <h2 id="notes-title">What you wanted to change</h2>
              <ul className="history-list">
                {review.notes.map((note) => <li key={note.date} className="history-item static"><span className="history-date">{formatDateShort(note.date)}</span><span className="history-text">{note.text}</span></li>)}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
