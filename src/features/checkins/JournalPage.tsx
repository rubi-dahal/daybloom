import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Moon, NotebookPen, Search, Sun } from 'lucide-react'
import { db } from '../../db/database'
import { updateCheckIn } from '../../db/habitActions'
import { useTodayKey } from '../../hooks/useData'
import { addDaysKey, formatDateShort, isDateKey } from '../../lib/dates'
import { filterCheckIns, sleepHours } from '../../lib/planning'
import type { CheckIn, Priority3 } from '../../types/models'
import { DateLine, EmptyState, PageHeader, RatingPicker } from '../../components/ui'

const ENERGY_LABELS = ['Drained', 'Low', 'Okay', 'Good', 'Bright']
const MOOD_LABELS = ['Heavy', 'Low', 'Steady', 'Good', 'Great']

export function JournalPage() {
  const today = useTodayKey()
  const [params, setParams] = useSearchParams()
  const requested = params.get('date')
  const date = requested && isDateKey(requested) && requested <= today ? requested : today
  const setDate = (next: string) => setParams(next === today ? {} : { date: next })
  // Wrapped so "no entry yet" can be told apart from "still loading".
  const result = useLiveQuery(async () => ({ value: await db.checkIns.get(date) }), [date])
  const loaded = result !== undefined
  const checkIn = result?.value

  return (
    <div className="page journal-page">
      <PageHeader eyebrow="Check in with yourself" title="Journal">
        <div className="day-nav">
          <button type="button" className="icon-button small" aria-label="Previous day" onClick={() => setDate(addDaysKey(date, -1))}><ChevronLeft size={16} /></button>
          <DateLine date={date} className="day-nav-label" />
          <button type="button" className="icon-button small" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDaysKey(date, 1))}><ChevronRight size={16} /></button>
          {date !== today && <button type="button" className="chip-button" onClick={() => setDate(today)}>Today</button>}
        </div>
      </PageHeader>

      {loaded && (
        <div className="journal-grid" key={date}>
          <MorningCard date={date} checkIn={checkIn} />
          <NightCard date={date} checkIn={checkIn} />
        </div>
      )}
      <History onOpen={setDate} />
    </div>
  )
}

function MorningCard({ date, checkIn }: { date: string; checkIn?: CheckIn }) {
  const [sleepTime, setSleepTime] = useState(checkIn?.sleepTime ?? '')
  const [wakeTime, setWakeTime] = useState(checkIn?.wakeTime ?? '')
  const [energy, setEnergy] = useState<number | undefined>(checkIn?.energy)
  const [priorities, setPriorities] = useState<string[]>(() => {
    const texts = (checkIn?.priorities ?? []).map((p) => p.text)
    return [texts[0] ?? '', texts[1] ?? '', texts[2] ?? '']
  })
  const hours = sleepHours(sleepTime, wakeTime)

  // Keep in step when priorities are edited on Today.
  useEffect(() => {
    const texts = (checkIn?.priorities ?? []).map((p) => p.text)
    setPriorities([texts[0] ?? '', texts[1] ?? '', texts[2] ?? ''])
  }, [checkIn?.priorities])

  const save = () => {
    const existing = checkIn?.priorities ?? []
    const next: Priority3[] = priorities.map((text, index) => ({ text: text.trim(), index })).filter((p) => p.text).map(({ text, index }) => {
      const same = existing.find((p) => p.text === text) ?? existing[index]
      return { id: same?.id ?? crypto.randomUUID(), text, done: same?.text === text ? same.done : false }
    })
    void updateCheckIn(date, { sleepTime: sleepTime || undefined, wakeTime: wakeTime || undefined, energy, priorities: next, morningAt: Date.now() }, 'Morning check-in saved')
  }

  return (
    <section className="card checkin-card morning" aria-labelledby="morning-title">
      <div className="checkin-head"><Sun size={20} aria-hidden="true" /><h2 id="morning-title">Morning</h2>{checkIn?.morningAt && <span className="count-pill">Saved</span>}</div>
      <form onSubmit={(event) => { event.preventDefault(); save() }}>
        <div className="form-grid">
          <label className="field">Went to sleep at<input type="time" value={sleepTime} onChange={(event) => setSleepTime(event.target.value)} /></label>
          <label className="field">Woke up at<input type="time" value={wakeTime} onChange={(event) => setWakeTime(event.target.value)} /></label>
        </div>
        {hours !== null && <p className="hint small">About {hours.toFixed(1)} hours of sleep.</p>}
        <RatingPicker label="Energy" value={energy} onChange={setEnergy} labels={ENERGY_LABELS} />
        <fieldset className="fieldset">
          <legend>Top 3 priorities</legend>
          {priorities.map((text, index) => (
            <label key={index} className="field compact">
              <span className="sr-only">Priority {index + 1}</span>
              <input value={text} placeholder={`Priority ${index + 1}`} maxLength={80} onChange={(event) => setPriorities(priorities.map((p, i) => (i === index ? event.target.value : p)))} />
            </label>
          ))}
        </fieldset>
        <div className="modal-actions"><button type="submit" className="primary-button">Save morning</button></div>
      </form>
    </section>
  )
}

function NightCard({ date, checkIn }: { date: string; checkIn?: CheckIn }) {
  const [mood, setMood] = useState<number | undefined>(checkIn?.mood)
  const [wentWell, setWentWell] = useState(checkIn?.wentWell ?? '')
  const [change, setChange] = useState(checkIn?.changeTomorrow ?? '')
  const save = () => void updateCheckIn(date, { mood, wentWell: wentWell.trim() || undefined, changeTomorrow: change.trim() || undefined, nightAt: Date.now() }, 'Night check-in saved')
  return (
    <section className="card checkin-card night" aria-labelledby="night-title">
      <div className="checkin-head"><Moon size={20} aria-hidden="true" /><h2 id="night-title">Night</h2>{checkIn?.nightAt && <span className="count-pill">Saved</span>}</div>
      <form onSubmit={(event) => { event.preventDefault(); save() }}>
        <RatingPicker label="Mood" value={mood} onChange={setMood} labels={MOOD_LABELS} />
        <label className="field">What went well?<textarea rows={3} value={wentWell} onChange={(event) => setWentWell(event.target.value)} placeholder="Even small things count." maxLength={2000} /></label>
        <label className="field">What would you change tomorrow?<textarea rows={3} value={change} onChange={(event) => setChange(event.target.value)} placeholder="One gentle adjustment." maxLength={2000} /></label>
        <div className="modal-actions"><button type="submit" className="primary-button">Save night</button></div>
      </form>
    </section>
  )
}

function History({ onOpen }: { onOpen: (date: string) => void }) {
  const [query, setQuery] = useState('')
  const all = useLiveQuery(() => db.checkIns.orderBy('date').reverse().toArray(), [])
  const entries = filterCheckIns((all ?? []).filter((entry) => entry.morningAt || entry.nightAt || entry.wentWell || entry.changeTomorrow || entry.mood || entry.energy), query)
  return (
    <section className="card history-card" aria-labelledby="history-title">
      <div className="card-heading-row">
        <h2 id="history-title">History</h2>
        <label className="search-field">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search journal</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search entries" />
        </label>
      </div>
      {all === undefined ? null : entries.length === 0 ? (
        <EmptyState compact icon={NotebookPen} title={query ? 'No matching entries' : 'No entries yet'}>
          {query ? 'Try another word.' : 'Your check-ins will collect here, ready to look back on.'}
        </EmptyState>
      ) : (
        <ul className="history-list">
          {entries.slice(0, 60).map((entry) => {
            const hours = sleepHours(entry.sleepTime, entry.wakeTime)
            return (
              <li key={entry.id}>
                <button type="button" className="history-item" onClick={() => { onOpen(entry.date); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
                  <span className="history-date">{formatDateShort(entry.date)}</span>
                  <span className="history-meta">
                    {entry.mood && <span>Mood {entry.mood}/5</span>}
                    {entry.energy && <span>Energy {entry.energy}/5</span>}
                    {hours !== null && <span>{hours.toFixed(1)} h sleep</span>}
                  </span>
                  {(entry.wentWell || entry.changeTomorrow) && <span className="history-text">{entry.wentWell ?? entry.changeTomorrow}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
