import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { format } from 'date-fns'
import { ArrowRight, Check, Clock3, Leaf, MoreHorizontal, RotateCcw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { db } from '../../db/database'
import { repeatMatchesDate, toLocalDateKey } from '../../lib/routine'
import { calculateDayScore, minutesToTime, timeToMinutes } from '../../lib/dayScore'
import type { Occurrence, OccurrenceStatus, RoutineItem } from '../../types/models'
import { useAppStore } from '../../store/appStore'

function occurrenceFromItem(item: RoutineItem, date: string): Occurrence {
  return {
    id: crypto.randomUUID(),
    routineItemId: item.id,
    date,
    title: item.title,
    startTime: item.startTime,
    endTime: item.endTime,
    category: item.category,
    priority: item.priority,
    status: 'planned',
    notes: item.notes,
  }
}

export function TodayPage() {
  const { settings } = useAppStore()
  const navigate = useNavigate()
  const [today] = useState(() => new Date())
  const [occurrences, setOccurrences] = useState<Occurrence[]>([])
  const [now, setNow] = useState(() => new Date())
  const [undo, setUndo] = useState<Occurrence | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const timelineRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!('indexedDB' in window)) return
    let active = true
    const date = toLocalDateKey(today)
    void (async () => {
      const [items, existing] = await Promise.all([
        db.routineItems.toArray(),
        db.occurrences.where('date').equals(date).toArray(),
      ])
      if (!active) return
      const matching = items.filter((item) => repeatMatchesDate(item, date))
      const generated = []
      for (const item of matching) {
        if (!existing.some((occurrence) => occurrence.routineItemId === item.id)) {
          const occurrence = occurrenceFromItem(item, date)
          generated.push(occurrence)
        }
      }
      if (generated.length) await db.occurrences.bulkPut(generated)
      setOccurrences([...existing, ...generated].sort((a, b) => a.startTime.localeCompare(b.startTime)))
    })()
    return () => { active = false }
  }, [today])

  const score = calculateDayScore(occurrences)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const current = occurrences.find((item) => timeToMinutes(item.startTime) <= nowMinutes && timeToMinutes(item.endTime) > nowMinutes)
  const next = occurrences.find((item) => timeToMinutes(item.startTime) > nowMinutes)

  const updateOccurrence = async (updated: Occurrence, remember = true) => {
    const previous = occurrences.find((item) => item.id === updated.id)
    if (remember && previous) setUndo(previous)
    setOccurrences((items) => items.map((item) => item.id === updated.id ? updated : item).sort((a, b) => a.startTime.localeCompare(b.startTime)))
    if ('indexedDB' in window) await db.occurrences.put(updated)
  }

  const markStatus = (occurrence: Occurrence, status: OccurrenceStatus) => {
    void updateOccurrence({ ...occurrence, status })
  }

  const undoLast = () => {
    if (!undo) return
    void updateOccurrence(undo, false)
    setUndo(null)
  }

  const moveToSlot = (occurrence: Occurrence, targetMinutes: number) => {
    const duration = timeToMinutes(occurrence.endTime) - timeToMinutes(occurrence.startTime)
    const snapped = Math.max(0, Math.round(targetMinutes / 5) * 5)
    void updateOccurrence({
      ...occurrence,
      startTime: minutesToTime(snapped),
      endTime: minutesToTime(snapped + duration),
    })
  }

  const handleTimelineDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!timelineRef.current) return
    const todoId = event.dataTransfer.getData('application/x-dailybloom-todo')
    if (todoId) {
      const bounds = timelineRef.current.getBoundingClientRect()
      const ratio = (event.clientY - bounds.top) / bounds.height
      const target = Math.round((360 + ratio * 1080) / 5) * 5
      void db.todos.get(todoId).then((todo) => {
        if (todo) void db.todos.put({ ...todo, time: minutesToTime(target), date: toLocalDateKey(today) })
      })
      return
    }
    if (!draggingId) return
    const bounds = timelineRef.current.getBoundingClientRect()
    const ratio = (event.clientY - bounds.top) / bounds.height
    const occurrence = occurrences.find((item) => item.id === draggingId)
    if (occurrence) moveToSlot(occurrence, 6 * 60 + ratio * 18 * 60)
    setDraggingId(null)
  }

  const resizeOccurrence = (occurrence: Occurrence, event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    const startY = event.clientY
    const originalEnd = timeToMinutes(occurrence.endTime)
    const originalStart = timeToMinutes(occurrence.startTime)

    const onMove = (moveEvent: PointerEvent) => {
      const pixelsPerMinute = 720 / (18 * 60)
      const delta = (moveEvent.clientY - startY) / pixelsPerMinute
      const end = Math.max(originalStart + 5, Math.round((originalEnd + delta) / 5) * 5)
      setOccurrences((items) => items.map((item) => item.id === occurrence.id
        ? { ...item, endTime: minutesToTime(end) }
        : item))
    }
    const onUp = (upEvent: PointerEvent) => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      const pixelsPerMinute = 720 / (18 * 60)
      const delta = (upEvent.clientY - startY) / pixelsPerMinute
      const end = Math.max(originalStart + 5, Math.round((originalEnd + delta) / 5) * 5)
      const resized = occurrences.find((item) => item.id === occurrence.id)
      if (resized) void updateOccurrence({ ...resized, endTime: minutesToTime(end) })
    }
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp, { once: true })
  }

  const gaps = (() => {
    const blocks = occurrences
      .map((item) => ({ start: timeToMinutes(item.startTime), end: timeToMinutes(item.endTime) }))
      .filter((block) => block.end > block.start)
      .sort((a, b) => a.start - b.start)
    const free: Array<{ start: number; end: number }> = []
    let cursor = 6 * 60
    for (const block of blocks) {
      if (block.start > cursor) free.push({ start: cursor, end: block.start })
      cursor = Math.max(cursor, block.end)
    }
    if (cursor < 24 * 60) free.push({ start: cursor, end: 24 * 60 })
    return free.filter((gap) => gap.end - gap.start >= 30)
  })()

  const keyboardMove = (event: KeyboardEvent, occurrence: Occurrence) => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const start = timeToMinutes(occurrence.startTime)
    moveToSlot(occurrence, start + (event.key === 'ArrowUp' ? -5 : 5))
  }

  return (
    <div className="page today-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Good morning, {settings.name}</p>
          <h1>{format(today, 'EEEE, MMMM d')}</h1>
        </div>
        <button className="icon-button" type="button" aria-label="More options"><MoreHorizontal size={20} /></button>
      </header>

      {undo && (
        <button className="undo-toast" type="button" onClick={undoLast}><RotateCcw size={16} /> Undo last action</button>
      )}

      <section className="dashboard-grid" aria-label="Today overview">
        <article className="now-card card">
          <div className="card-heading"><span className="status-dot" /><span>{current ? 'Up now' : 'Next'}</span></div>
          {current ? (
            <>
              <h2>{current.title}</h2>
              <p className="muted">{format(now, 'h:mm a')} · {Math.max(0, timeToMinutes(current.endTime) - nowMinutes)} min left</p>
              <button className="primary-button" type="button" onClick={() => navigate('/focus')}>Start focus <ArrowRight size={17} /></button>
            </>
          ) : (
            <>
              <h2>{next ? next.title : 'A little room to breathe'}</h2>
              <p className="muted">{next ? `Starts at ${next.startTime}` : 'Nothing else is planned yet.'}</p>
              <button className="primary-button" type="button" onClick={() => navigate('/routine')}>Build my routine <ArrowRight size={17} /></button>
            </>
          )}
        </article>

        <article className="score-card card">
          <div className="score-ring"><Leaf size={24} /><strong>{score === null ? 'No score yet' : `${score}%`}</strong></div>
          <p>Today's progress</p>
        </article>

        <article className="timeline-card card">
          <div className="card-heading-row"><h2>Today</h2><button className="text-button" type="button" onClick={() => navigate('/routine')}>Edit</button></div>
          {occurrences.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><Clock3 size={22} /></div>
              <h3>A calm day starts with a plan</h3>
              <p>Create your first routine block and DayBloom will arrange the rest around it.</p>
              <button className="soft-button" type="button" onClick={() => navigate('/routine')}><Check size={16} /> Add first block</button>
            </div>
          ) : (
            <div className="timeline-wrap">
              <div className="timeline-hours">{[6, 8, 10, 12, 14, 16, 18, 20, 22].map((hour) => <span key={hour} style={{ top: `${((hour * 60 - 360) / 1080) * 100}%` }}>{minutesToTime(hour * 60)}</span>)}</div>
              <div
                ref={timelineRef}
                className="timeline"
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleTimelineDrop}
              >
                {gaps.map((gap) => (
                  <button key={`${gap.start}-${gap.end}`} type="button" className="free-gap" style={{ top: `${((gap.start - 360) / 1080) * 100}%`, height: `${((gap.end - gap.start) / 1080) * 100}%` }} onClick={() => navigate('/routine')}>
                    <span>{gap.end - gap.start} min free</span><b>Fill gap</b>
                  </button>
                ))}
                {nowMinutes >= 360 && nowMinutes <= 1440 && <div className="live-line" style={{ top: `${((nowMinutes - 360) / 1080) * 100}%` }}><span>{format(now, 'h:mm')}</span></div>}
                {occurrences.map((occurrence) => {
                  const start = timeToMinutes(occurrence.startTime)
                  const end = timeToMinutes(occurrence.endTime) > start ? timeToMinutes(occurrence.endTime) : timeToMinutes(occurrence.endTime) + 1440
                  if (end <= 360 || start >= 1440) return null
                  const top = Math.max(0, ((start - 360) / 1080) * 100)
                  const height = Math.max(7, ((Math.min(end, 1440) - Math.max(start, 360)) / 1080) * 100)
                  return (
                    <article
                      key={occurrence.id}
                      className={`timeline-block status-${occurrence.status}`}
                      draggable
                      tabIndex={0}
                      onDragStart={() => setDraggingId(occurrence.id)}
                      onKeyDown={(event) => keyboardMove(event, occurrence)}
                      style={{ top: `${top}%`, height: `${height}%` }}
                      aria-label={`${occurrence.title}, ${occurrence.startTime} to ${occurrence.endTime}. Use arrow keys to move by five minutes.`}
                    >
                      <div className="timeline-block-content">
                        <strong>{occurrence.title}</strong>
                        <span>{occurrence.startTime}–{occurrence.endTime}</span>
                      </div>
                      <div className="status-actions" aria-label={`Mark ${occurrence.title}`}>
                        <button type="button" title="Done" aria-label={`Mark ${occurrence.title} done`} onClick={() => markStatus(occurrence, 'done')}><Check size={13} /></button>
                        <button type="button" title="Partly" aria-label={`Mark ${occurrence.title} partly`} onClick={() => markStatus(occurrence, 'partly')}><span>½</span></button>
                        <button type="button" title="Skipped" aria-label={`Mark ${occurrence.title} skipped`} onClick={() => markStatus(occurrence, 'skipped')}><span>–</span></button>
                      </div>
                      <button type="button" className="resize-handle" aria-label={`Resize ${occurrence.title}`} onPointerDown={(event) => resizeOccurrence(occurrence, event)} />
                    </article>
                  )
                })}
              </div>
            </div>
          )}
        </article>

        <aside className="side-stack">
          <article className="card compact-card"><h2>Top priorities</h2><p className="muted">Choose the three things that matter most.</p><button className="text-button" type="button">Set priorities</button></article>
          <article className="card compact-card"><h2>Daily habits</h2><p className="muted">No habits yet.</p></article>
        </aside>
      </section>
    </div>
  )
}
