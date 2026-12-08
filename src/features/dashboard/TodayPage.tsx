import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, ListTodo, Plus, RotateCcw, Timer } from 'lucide-react'
import { db } from '../../db/database'
import { scheduleTodo, setOccurrenceStatus, updateOccurrenceForDay } from '../../db/actions'
import { useCategories, useDayOccurrences, useNow, useTodayKey } from '../../hooks/useData'
import { calculateDayScore } from '../../lib/dayScore'
import { addDaysKey, daySegments, durationMinutes, formatDuration, formatTime, isDateKey, minutesToTime, nowMinutes as minutesOf, timeToMinutes } from '../../lib/dates'
import { resolveDayTypeId } from '../../lib/routine'
import type { Occurrence, OccurrenceStatus, Todo } from '../../types/models'
import { undoLast, useAppStore } from '../../store/appStore'
import { DateLine, EmptyState, LoadingBlock, Segmented, accentStyle } from '../../components/ui'
import { SwipeRow } from '../../components/SwipeRow'
import { Timeline, dragClock, type TimelineHandle } from './Timeline'
import { BlockDialog, startFocusOn } from './BlockDialog'
import { FillGapDialog } from './FillGapDialog'
import { HabitsCard, PrioritiesCard, TodosCard } from './TodaySide'
import { TodayExtras } from './TodayExtras'
import { GardenCard } from '../motivation/GardenCard'

function greeting(hour: number): string {
  if (hour < 5) return 'Good night'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function TodayPage() {
  const todayKey = useTodayKey()
  const [params, setParams] = useSearchParams()
  const requested = params.get('date')
  const date = requested && isDateKey(requested) ? requested : todayKey
  // Remount per date so scroll position and dialogs reset.
  return <TodayView key={date} date={date} todayKey={todayKey} setDate={(next) => setParams(next === todayKey ? {} : { date: next })} />
}

function TodayView({ date, todayKey, setDate }: { date: string; todayKey: string; setDate: (date: string) => void }) {
  const settings = useAppStore((state) => state.settings)
  const undoCount = useAppStore((state) => state.undoStack.length)
  const navigate = useNavigate()
  const now = useNow(15_000)
  const isToday = date === todayKey
  const categories = useCategories()
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories])
  const { today: occurrences, previous, loading } = useDayOccurrences(date)
  const dayTypes = useLiveQuery(() => db.dayTypes.orderBy('order').toArray(), []) ?? []
  const assignment = useLiveQuery(() => db.dayAssignments.get(date), [date])
  const autoDayType = resolveDayTypeId(date, dayTypes, [])
  const currentDayType = assignment ? assignment.dayTypeId : autoDayType

  const [view, setView] = useState<'timeline' | 'list'>(() => (window.matchMedia?.('(max-width: 680px)').matches ? 'list' : 'timeline'))
  const [openBlock, setOpenBlock] = useState<Occurrence | null>(null)
  const [gap, setGap] = useState<{ start: number; end: number } | null>(null)
  const [draggingTodo, setDraggingTodo] = useState<Todo | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const timelineRef = useRef<TimelineHandle>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )

  const score = calculateDayScore(occurrences)
  const doneCount = occurrences.filter((item) => item.status === 'done').length
  const minutesNow = minutesOf(now)

  // "Now" spans yesterday's blocks that run past midnight.
  const live = useMemo(() => {
    if (!isToday) return { current: undefined, next: undefined }
    const spans = [
      ...previous.flatMap((item) => daySegments(item.startTime, item.endTime).filter((s) => s.nextDay).map((s) => ({ item, start: s.start, end: s.end }))),
      ...occurrences.map((item) => ({ item, start: timeToMinutes(item.startTime), end: timeToMinutes(item.startTime) + durationMinutes(item.startTime, item.endTime) })),
    ]
    const current = spans.find((span) => span.start <= minutesNow && span.end > minutesNow)
    const next = spans.filter((span) => span.start > minutesNow).sort((a, b) => a.start - b.start)[0]
    return { current, next }
  }, [isToday, previous, occurrences, minutesNow])

  // Small celebration when the last block of today is marked done.
  const previousScore = useRef<number | null | undefined>(undefined)
  useEffect(() => {
    if (loading) return
    if (isToday && previousScore.current !== undefined && previousScore.current !== null && previousScore.current < 100 && score === 100) {
      useAppStore.getState().setCelebrating(true)
    }
    previousScore.current = score
  }, [score, isToday, loading])

  const mark = (occurrence: Occurrence, status: OccurrenceStatus) => void setOccurrenceStatus(occurrence, status)

  const move = (occurrence: Occurrence, startMinutes: number, viaKeyboard: boolean) => {
    const length = durationMinutes(occurrence.startTime, occurrence.endTime)
    const startTime = minutesToTime(startMinutes)
    if (startTime === occurrence.startTime) return
    void updateOccurrenceForDay(occurrence, { startTime, endTime: minutesToTime(startMinutes + length) }, `${occurrence.title} moved to ${formatTime(startTime)}`)
    if (viaKeyboard) setAnnouncement(`${occurrence.title} moved to ${formatTime(startTime)}`)
  }

  const resize = (occurrence: Occurrence, endMinutes: number, viaKeyboard: boolean) => {
    const endTime = minutesToTime(endMinutes)
    if (endTime === occurrence.endTime || endTime === occurrence.startTime) return
    void updateOccurrenceForDay(occurrence, { endTime }, `${occurrence.title} now ends at ${formatTime(endTime)}`)
    if (viaKeyboard) setAnnouncement(`${occurrence.title} now ends at ${formatTime(endTime)}`)
  }

  const onDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as { kind: string; todo?: Todo } | undefined
    if (data?.kind === 'todo' && data.todo) setDraggingTodo(data.todo)
  }

  const onDragEnd = (event: DragEndEvent) => {
    dragClock.last = Date.now()
    setDraggingTodo(null)
    const data = event.active.data.current as { kind: string; occurrence?: Occurrence; todo?: Todo } | undefined
    if (data?.kind === 'occurrence' && data.occurrence) {
      const deltaMinutes = Math.round(event.delta.y / 1.1 / 5) * 5
      if (deltaMinutes === 0) return
      const start = Math.min(1435, Math.max(0, timeToMinutes(data.occurrence.startTime) + deltaMinutes))
      move(data.occurrence, start, false)
    } else if (data?.kind === 'todo' && data.todo && event.over?.id === 'timeline') {
      const rect = event.active.rect.current.translated
      if (!rect || !timelineRef.current) return
      const minutes = timelineRef.current.minutesAt(rect.top + 4)
      void scheduleTodo(data.todo, date, minutes, categories[0]?.id ?? 'cat-personal', 30)
    }
  }

  const assignDayType = async (value: string) => {
    if (value === 'auto') await db.dayAssignments.delete(date)
    else await db.dayAssignments.put({ date, dayTypeId: value === 'none' ? null : value })
  }

  const name = settings.name.trim()

  return (
    <div className="page today-page">
      <header className="page-header">
        <div className="min-w-0">
          <p className="eyebrow">{isToday ? `${greeting(now.getHours())}${name ? `, ${name}` : ''}` : date < todayKey ? 'Looking back' : 'Looking ahead'}</p>
          <h1><DateLine date={date} /></h1>
          <div className="day-nav">
            <button type="button" className="icon-button small" aria-label="Previous day" onClick={() => setDate(addDaysKey(date, -1))}><ChevronLeft size={16} /></button>
            {!isToday && <button type="button" className="chip-button" onClick={() => setDate(todayKey)}>Back to today</button>}
            <button type="button" className="icon-button small" aria-label="Next day" onClick={() => setDate(addDaysKey(date, 1))}><ChevronRight size={16} /></button>
            <label className="day-type-select">
              <span className="sr-only">Day type for this date</span>
              <CalendarDays size={15} aria-hidden="true" />
              <select value={assignment ? (assignment.dayTypeId ?? 'none') : 'auto'} onChange={(event) => void assignDayType(event.target.value)}>
                <option value="auto">Auto: {dayTypes.find((type) => type.id === autoDayType)?.name ?? 'No day type'}</option>
                {dayTypes.map((type) => <option key={type.id} value={type.id}>{type.name} day</option>)}
                <option value="none">No day type</option>
              </select>
            </label>
          </div>
        </div>
        <div className="page-actions">
          <button type="button" className="ghost-button" onClick={() => void undoLast()} disabled={undoCount === 0} aria-keyshortcuts="Control+Z">
            <RotateCcw size={16} /> Undo
          </button>
        </div>
      </header>

      <TodayExtras date={date} isToday={isToday} />

      <div className="today-grid">
        <div className="today-main">
          <div className="today-top">
            <article className="card now-card" aria-live="polite">
              {!isToday ? (
                <>
                  <p className="card-kicker">{date < todayKey ? 'Past day' : 'Planned day'}</p>
                  <h2>{occurrences.length ? `${occurrences.length} block${occurrences.length === 1 ? '' : 's'} planned` : 'Nothing planned'}</h2>
                  <p className="now-meta">{currentDayType ? `${dayTypes.find((type) => type.id === currentDayType)?.name ?? ''} day` : 'No day type'}{date < todayKey ? ' · you can still mark blocks' : ''}</p>
                </>
              ) : live.current ? (
                <>
                  <p className="card-kicker"><span className="pulse" aria-hidden="true" /> Now</p>
                  <h2>{live.current.item.title}</h2>
                  <p className="now-meta">
                    {formatDuration(live.current.end - minutesNow)} left · until {formatTime(minutesToTime(live.current.end))}
                  </p>
                  <div className="now-actions">
                    <button type="button" className="primary-button on-accent" onClick={() => { startFocusOn(live.current!.item); navigate('/focus') }}><Timer size={16} /> Start focus</button>
                    <button type="button" className="soft-button on-accent" onClick={() => mark(live.current!.item, 'done')}><Check size={16} /> Done</button>
                  </div>
                  {live.next && <p className="now-next">Next: <strong>{live.next.item.title}</strong> at {formatTime(minutesToTime(live.next.start))}</p>}
                </>
              ) : live.next ? (
                <>
                  <p className="card-kicker">Up next</p>
                  <h2>{live.next.item.title}</h2>
                  <p className="now-meta">Starts at {formatTime(minutesToTime(live.next.start))}, in {formatDuration(live.next.start - minutesNow)}</p>
                  <div className="now-actions">
                    <button type="button" className="soft-button on-accent" onClick={() => setOpenBlock(live.next!.item)}>Details <ArrowRight size={16} /></button>
                  </div>
                </>
              ) : (
                <>
                  <p className="card-kicker">Now</p>
                  <h2>{occurrences.length ? 'Free time' : 'A blank page'}</h2>
                  <p className="now-meta">{occurrences.length ? 'Nothing else is planned today. Enjoy it.' : 'Add a few blocks to shape your day.'}</p>
                  {!occurrences.length && <Link className="primary-button on-accent" to="/routine">Plan my routine <ArrowRight size={16} /></Link>}
                </>
              )}
            </article>

            <article className="card score-card" aria-label="Day score">
              <ScoreRing score={score} />
              <p className="score-caption">
                {score === null ? 'No score yet: nothing scheduled.' : `${doneCount} of ${occurrences.length} done`}
              </p>
            </article>
          </div>

          <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDraggingTodo(null)}>
            <div className="today-columns">
              <section className="card timeline-card" aria-labelledby="schedule-title">
                <div className="card-heading-row">
                  <h2 id="schedule-title">Schedule</h2>
                  <div className="flex items-center gap-2">
                    <Segmented label="Schedule view" value={view} onChange={setView} options={[{ value: 'timeline', label: 'Timeline' }, { value: 'list', label: 'List' }]} />
                  </div>
                </div>
                {loading ? <LoadingBlock label="Loading your day" /> : occurrences.length === 0 && previous.length === 0 && view === 'list' ? (
                  <EmptyState icon={Clock3} title="Nothing scheduled" action={<Link className="soft-button" to="/routine"><Plus size={16} /> Add a block</Link>}>
                    Build a routine, or switch to the timeline and fill a free gap.
                  </EmptyState>
                ) : view === 'timeline' ? (
                  <>
                    {occurrences.length === 0 && (
                      <p className="hint small mb-2"><Clock3 size={13} /> Nothing planned yet. Press a free gap to add a block, or <Link to="/routine" className="text-link">build a routine</Link>.</p>
                    )}
                    <Timeline
                      ref={timelineRef}
                      occurrences={occurrences}
                      previous={previous}
                      categories={categoryMap}
                      nowMinutes={isToday ? minutesNow : null}
                      wakeTime={settings.wakeTime}
                      sleepTime={settings.sleepTime}
                      onOpen={setOpenBlock}
                      onMark={mark}
                      onMove={move}
                      onResize={resize}
                      onFillGap={(start, end) => setGap({ start, end })}
                    />
                  </>
                ) : (
                  <AgendaList occurrences={occurrences} categories={categoryMap} onOpen={setOpenBlock} onMark={mark} />
                )}
                <div className="sr-only" aria-live="polite">{announcement}</div>
              </section>

              <aside className="today-side">
                <PrioritiesCard date={date} />
                <HabitsCard date={date} />
                <TodosCard date={date} categories={categories} isToday={isToday} />
                {isToday && <GardenCard />}
              </aside>
            </div>
            <DragOverlay dropAnimation={null}>
              {draggingTodo && <div className="drag-pill"><ListTodo size={14} /> {draggingTodo.title}</div>}
            </DragOverlay>
          </DndContext>
        </div>
      </div>

      {openBlock && <BlockDialog occurrence={openBlock} categories={categories} onClose={() => setOpenBlock(null)} />}
      {gap && <FillGapDialog date={date} start={gap.start} end={gap.end} categories={categories} onClose={() => setGap(null)} />}
    </div>
  )
}

function ScoreRing({ score }: { score: number | null }) {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const value = score ?? 0
  return (
    <div className="score-ring">
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <circle cx="64" cy="64" r={radius} className="score-track" />
        <circle cx="64" cy="64" r={radius} className="score-value" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - value / 100)} />
      </svg>
      <div className="score-label">
        <strong>{score === null ? '—' : `${score}%`}</strong>
        <span>Day score</span>
      </div>
    </div>
  )
}

function AgendaList({ occurrences, categories, onOpen, onMark }: {
  occurrences: Occurrence[]
  categories: Map<string, { color: Parameters<typeof accentStyle>[0]; name: string }>
  onOpen: (occurrence: Occurrence) => void
  onMark: (occurrence: Occurrence, status: OccurrenceStatus) => void
}) {
  return (
    <>
      <p className="hint small mb-2">Swipe right for done, left for skipped.</p>
      <ul className="agenda">
        {occurrences.map((item) => {
          const category = categories.get(item.categoryId)
          return (
            <li key={item.id}>
              <SwipeRow onSwipeRight={() => onMark(item, 'done')} rightLabel="Done" onSwipeLeft={() => onMark(item, 'skipped')} leftLabel="Skip">
                <div className={`agenda-row status-${item.status}`} style={accentStyle(category?.color)}>
                  <span className="agenda-bar" aria-hidden="true" />
                  <button type="button" className="agenda-main" onClick={() => onOpen(item)}>
                    <strong>{item.title}</strong>
                    <span>{formatTime(item.startTime)}–{formatTime(item.endTime)} · {category?.name ?? 'Uncategorised'}</span>
                  </button>
                  <div className="agenda-marks" role="group" aria-label={`Mark ${item.title}`}>
                    <button type="button" aria-pressed={item.status === 'done'} aria-label="Done" className={item.status === 'done' ? 'active' : ''} onClick={() => onMark(item, 'done')}><Check size={15} /></button>
                    <button type="button" aria-pressed={item.status === 'partly'} aria-label="Partly" className={item.status === 'partly' ? 'active' : ''} onClick={() => onMark(item, 'partly')}>½</button>
                    <button type="button" aria-pressed={item.status === 'skipped'} aria-label="Skipped" className={item.status === 'skipped' ? 'active' : ''} onClick={() => onMark(item, 'skipped')}>–</button>
                  </div>
                </div>
              </SwipeRow>
            </li>
          )
        })}
      </ul>
    </>
  )
}
