import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { Check, MoveVertical, Plus } from 'lucide-react'
import type { Category, Occurrence, OccurrenceStatus } from '../../types/models'
import { durationMinutes, formatDuration, formatTime, minutesToTime, snapTo, timeToMinutes } from '../../lib/dates'
import { findFreeGaps, layoutDay, type TimelineSegment } from '../../lib/routine'
import { accentStyle } from '../../components/ui'

export const PX_PER_MIN = 1.1
/** Set when a drag ends so the click that follows does not open the block. */
export const dragClock = { last: 0 }
const DAY_HEIGHT = 1440 * PX_PER_MIN

export interface TimelineHandle {
  /** Converts a viewport Y coordinate to snapped minutes since midnight. */
  minutesAt: (clientY: number) => number
}

interface TimelineProps {
  occurrences: Occurrence[]
  previous: Occurrence[]
  categories: Map<string, Category>
  nowMinutes: number | null
  wakeTime: string
  sleepTime: string
  onOpen: (occurrence: Occurrence) => void
  onMark: (occurrence: Occurrence, status: OccurrenceStatus) => void
  onMove: (occurrence: Occurrence, startMinutes: number, viaKeyboard: boolean) => void
  onResize: (occurrence: Occurrence, endMinutes: number, viaKeyboard: boolean) => void
  onFillGap: (start: number, end: number) => void
}

const STATUS_TEXT: Record<OccurrenceStatus, string> = { planned: 'Not marked', done: 'Done', partly: 'Partly done', skipped: 'Skipped' }

export const Timeline = forwardRef<TimelineHandle, TimelineProps>(function Timeline(props, ref) {
  const { occurrences, previous, categories, nowMinutes, wakeTime, sleepTime, onOpen, onMark, onMove, onResize, onFillGap } = props
  const scrollRef = useRef<HTMLDivElement>(null)
  const dayRef = useRef<HTMLDivElement | null>(null)
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: 'timeline' })
  const [resizing, setResizing] = useState<{ id: string; end: number } | null>(null)

  useImperativeHandle(ref, () => ({
    minutesAt: (clientY: number) => {
      const rect = dayRef.current?.getBoundingClientRect()
      if (!rect) return 0
      return Math.min(1435, Math.max(0, snapTo((clientY - rect.top) / PX_PER_MIN)))
    },
  }))

  // Start scrolled to just before now, or to wake time on other days.
  useEffect(() => {
    const target = nowMinutes ?? timeToMinutes(wakeTime)
    scrollRef.current?.scrollTo({ top: Math.max(0, (target - 75) * PX_PER_MIN) })
    // Only on first render for this day (the parent remounts per date).
  }, [])

  const segments = layoutDay(occurrences, previous)
  const gaps = findFreeGaps(segments.map((segment) => ({ start: segment.start, end: segment.end })), wakeTime, sleepTime, 30)
    .filter((gap) => nowMinutes === null || gap.end > nowMinutes)
    .map((gap) => ({ ...gap, start: nowMinutes !== null ? Math.max(gap.start, snapTo(nowMinutes + 2.5, 5)) : gap.start }))
    .filter((gap) => gap.end - gap.start >= 30)

  return (
    <div className="timeline-scroll" ref={scrollRef} tabIndex={-1}>
      <p id="timeline-help" hidden>Arrow keys move a block by 5 minutes, Shift for 30. Alt with arrows changes the length. D, P or S marks done, partly or skipped. Enter opens details.</p>
      <p id="timeline-help-tail" hidden>Started yesterday. Enter opens details.</p>
      <div
        className={`timeline-day ${isOver ? 'drop-target' : ''}`}
        style={{ height: DAY_HEIGHT }}
        ref={(node) => { dayRef.current = node; setDropRef(node) }}
      >
        {Array.from({ length: 24 }, (_, hour) => (
          <div key={hour} className="timeline-hour" style={{ top: hour * 60 * PX_PER_MIN }} aria-hidden="true">
            <span>{hour === 0 ? '' : formatTime(minutesToTime(hour * 60))}</span>
          </div>
        ))}

        {gaps.map((gap) => (
          <button
            key={`${gap.start}-${gap.end}`}
            type="button"
            className="free-gap"
            style={{ top: gap.start * PX_PER_MIN + 2, height: (gap.end - gap.start) * PX_PER_MIN - 4 }}
            onClick={() => onFillGap(gap.start, gap.end)}
            aria-label={`${formatDuration(gap.end - gap.start)} free. Fill this gap from ${formatTime(minutesToTime(gap.start))}`}
          >
            <span>{formatDuration(gap.end - gap.start)} free</span>{' '}
            <span className="free-gap-action"><Plus size={13} /> Fill</span>
          </button>
        ))}

        {segments.map((segment) => (
          <TimelineBlock
            key={`${segment.item.id}-${segment.continued ? 'tail' : 'head'}`}
            segment={segment}
            category={categories.get(segment.item.categoryId)}
            resizeEnd={resizing?.id === segment.item.id ? resizing.end : null}
            onOpen={onOpen}
            onMark={onMark}
            onMove={onMove}
            onResize={onResize}
            onResizePreview={setResizing}
          />
        ))}

        {nowMinutes !== null && (
          <div className="live-line" style={{ top: nowMinutes * PX_PER_MIN }} aria-hidden="true">
            <span>{formatTime(minutesToTime(nowMinutes))}</span>
          </div>
        )}
      </div>
    </div>
  )
})

interface BlockProps {
  segment: TimelineSegment<Occurrence>
  category?: Category
  resizeEnd: number | null
  onOpen: (occurrence: Occurrence) => void
  onMark: (occurrence: Occurrence, status: OccurrenceStatus) => void
  onMove: (occurrence: Occurrence, startMinutes: number, viaKeyboard: boolean) => void
  onResize: (occurrence: Occurrence, endMinutes: number, viaKeyboard: boolean) => void
  onResizePreview: (value: { id: string; end: number } | null) => void
}

function TimelineBlock({ segment, category, resizeEnd, onOpen, onMark, onMove, onResize, onResizePreview }: BlockProps) {
  const { item, continued, continues } = segment
  const interactive = !continued
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `occ:${item.id}`,
    data: { kind: 'occurrence', occurrence: item },
    disabled: !interactive,
  })

  const start = segment.start
  const end = resizeEnd ?? segment.end
  const height = Math.max(22, (end - start) * PX_PER_MIN - 2)
  const width = 100 / segment.lanes
  const startMinutes = timeToMinutes(item.startTime)
  const fullDuration = durationMinutes(item.startTime, item.endTime)
  const compact = height < 46

  const style: CSSProperties = {
    ...accentStyle(category?.color),
    top: start * PX_PER_MIN + 1,
    height,
    left: `calc(${segment.lane * width}% + 4px)`,
    width: `calc(${width}% - 8px)`,
    transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
    zIndex: isDragging ? 20 : 3,
  }

  const previewStart = transform ? minutesToTime(startMinutes + snapTo(transform.y / PX_PER_MIN)) : null

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen(item)
      return
    }
    if (!interactive) return
    const step = event.shiftKey ? 30 : 5
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const delta = event.key === 'ArrowUp' ? -step : step
      if (event.altKey) {
        const newEnd = Math.max(startMinutes + 5, startMinutes + fullDuration + delta)
        onResize(item, newEnd, true)
      } else {
        onMove(item, Math.min(1435, Math.max(0, startMinutes + delta)), true)
      }
      return
    }
    const keyStatus: Record<string, OccurrenceStatus> = { d: 'done', p: 'partly', s: 'skipped' }
    const status = keyStatus[event.key.toLowerCase()]
    if (status && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      onMark(item, status)
    }
  }

  const startResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    event.preventDefault()
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    const startY = event.clientY
    const originalEnd = startMinutes + fullDuration
    const compute = (clientY: number) => Math.max(startMinutes + 5, snapTo(originalEnd + (clientY - startY) / PX_PER_MIN))
    const move = (moveEvent: PointerEvent) => onResizePreview({ id: item.id, end: Math.min(compute(moveEvent.clientY), 1440 + 720) })
    const up = (upEvent: PointerEvent) => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
      handle.removeEventListener('pointercancel', up)
      onResizePreview(null)
      const newEnd = compute(upEvent.clientY)
      if (newEnd !== originalEnd) onResize(item, newEnd, false)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
    handle.addEventListener('pointercancel', up)
  }

  const timeLabel = `${formatTime(item.startTime)}–${formatTime(item.endTime)}`
  const label = `${item.title}, ${timeLabel}${continued ? ', continued from yesterday' : ''}${continues ? ', continues after midnight' : ''}. ${STATUS_TEXT[item.status]}`

  return (
    <div
      ref={setNodeRef}
      className={`timeline-block status-${item.status} ${compact ? 'compact' : ''} ${continued ? 'continued' : ''} ${continues ? 'continues' : ''} ${isDragging ? 'dragging' : ''}`}
      style={style}
      {...(interactive ? listeners : {})}
      {...attributes}
      role="button"
      tabIndex={0}
      aria-roledescription="schedule block"
      aria-label={label}
      aria-describedby={interactive ? 'timeline-help' : 'timeline-help-tail'}
      onKeyDown={onKeyDown}
      onClick={() => { if (!isDragging && Date.now() - dragClock.last > 300) onOpen(item) }}
    >
      <div className="block-body">
        <div className="block-text">
          <strong>{item.title}</strong>{' '}
          <span>{previewStart ? `Move to ${formatTime(previewStart)}` : resizeEnd ? `Ends ${formatTime(minutesToTime(resizeEnd))}` : timeLabel}</span>
        </div>
        {!compact && (
          <div className="block-marks" onPointerDown={(event) => event.stopPropagation()}>
            <button type="button" tabIndex={-1} aria-hidden="true" className={item.status === 'done' ? 'active' : ''} title="Done (D)" onClick={(event) => { event.stopPropagation(); onMark(item, 'done') }}><Check size={13} /></button>
            <button type="button" tabIndex={-1} aria-hidden="true" className={item.status === 'partly' ? 'active' : ''} title="Partly (P)" onClick={(event) => { event.stopPropagation(); onMark(item, 'partly') }}>½</button>
            <button type="button" tabIndex={-1} aria-hidden="true" className={item.status === 'skipped' ? 'active' : ''} title="Skipped (S)" onClick={(event) => { event.stopPropagation(); onMark(item, 'skipped') }}>–</button>
          </div>
        )}
      </div>
      {interactive && !continues && (
        <button
          type="button"
          className="resize-handle"
          tabIndex={-1}
          aria-hidden="true"
          title="Drag to change length"
          onPointerDown={startResize}
          onClick={(event) => event.stopPropagation()}
        >
          <MoveVertical size={10} />
        </button>
      )}
    </div>
  )
}
