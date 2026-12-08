import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Bell, CalendarDays, ChevronLeft, ChevronRight, Copy, LayoutTemplate, Plus, Settings2 } from 'lucide-react'
import { db } from '../../db/database'
import { syncDate } from '../../db/actions'
import { useCategories } from '../../hooks/useData'
import { addDaysKey, durationMinutes, formatDateShort, formatDuration, formatTime, fromDateKey, toDateKey, weekStartKey } from '../../lib/dates'
import { describeRepeat, itemAppliesOn, occurrenceId, resolveDayTypeId, sortByStart } from '../../lib/routine'
import type { DayAssignment, DayType, Occurrence, RoutineItem } from '../../types/models'
import { useAppStore } from '../../store/appStore'
import { EmptyState, PageHeader, Segmented, accentStyle } from '../../components/ui'
import { RoutineItemDialog, newRoutineItem } from './RoutineItemDialog'
import { overlappingIds } from './overlaps'
import { DuplicateDialog, ManageDialog, TemplatesDialog } from './RoutineDialogs'
import { BlockDialog } from '../dashboard/BlockDialog'
import { format } from 'date-fns'

const NO_TYPES: DayType[] = []
const NO_ASSIGNMENTS: DayAssignment[] = []

export function RoutinePage() {
  const categories = useCategories()
  const items = useLiveQuery(() => db.routineItems.toArray(), [])
  const dayTypes = useLiveQuery(() => db.dayTypes.orderBy('order').toArray(), []) ?? NO_TYPES
  const assignments = useLiveQuery(() => db.dayAssignments.toArray(), []) ?? NO_ASSIGNMENTS
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<string>('all')
  const [view, setView] = useState<'list' | 'week'>('list')
  const [editing, setEditing] = useState<{ item: RoutineItem; isNew: boolean } | null>(null)
  const [dialog, setDialog] = useState<'duplicate' | 'templates' | 'manage' | null>(null)

  // Open a block from a link such as /routine?edit=<id>.
  const editId = params.get('edit')
  useEffect(() => {
    if (!editId || !items) return
    const found = items.find((item) => item.id === editId)
    if (found) setEditing({ item: found, isNew: false })
    setParams({}, { replace: true })
  }, [editId, items, setParams])

  useEffect(() => {
    if (!params.get('new') || categories.length === 0) return
    setEditing({ item: newRoutineItem({ categoryId: categories[0].id }), isNew: true })
    setParams({}, { replace: true })
  }, [params, categories, setParams])

  const allItems = useMemo(() => items ?? [], [items])
  const visible = sortByStart(allItems.filter((item) => filter === 'all' || item.dayTypeIds.length === 0 || item.dayTypeIds.includes(filter)))
  const overlaps = useMemo(() => overlappingIds(allItems, dayTypes, assignments), [allItems, dayTypes, assignments])
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const dayTypeMap = new Map(dayTypes.map((type) => [type.id, type]))

  const addBlock = () => setEditing({
    item: newRoutineItem({ categoryId: categories[0]?.id ?? 'cat-personal', dayTypeId: filter === 'all' ? null : filter }),
    isNew: true,
  })

  return (
    <div className="page routine-page">
      <PageHeader
        eyebrow="Plan your rhythm"
        title="Routine"
        actions={<button type="button" className="primary-button" onClick={addBlock}><Plus size={18} /> Add block</button>}
      />

      <div className="toolbar">
        <div className="tab-row" role="tablist" aria-label="Filter by day type">
          <button type="button" role="tab" aria-selected={filter === 'all'} className={`tab ${filter === 'all' ? 'selected' : ''}`} onClick={() => setFilter('all')}>All blocks</button>
          {dayTypes.map((type) => (
            <button key={type.id} type="button" role="tab" aria-selected={filter === type.id} className={`tab ${filter === type.id ? 'selected' : ''}`} onClick={() => setFilter(type.id)}>
              {type.name}
            </button>
          ))}
        </div>
        <div className="toolbar-actions">
          <button type="button" className="ghost-button" onClick={() => setDialog('duplicate')}><Copy size={16} /> Duplicate</button>
          <button type="button" className="ghost-button" onClick={() => setDialog('templates')}><LayoutTemplate size={16} /> Templates</button>
          <button type="button" className="ghost-button" onClick={() => setDialog('manage')}><Settings2 size={16} /> Categories &amp; day types</button>
          <Segmented label="View" value={view} onChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'week', label: 'Week' }]} />
        </div>
      </div>

      {overlaps.size > 0 && (
        <div className="notice notice-warning" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{overlaps.size} blocks overlap on some upcoming days. They are outlined below.</span>
        </div>
      )}

      {items === undefined ? null : view === 'list' ? (
        visible.length === 0 ? (
          <section className="card">
            <EmptyState icon={CalendarDays} title={allItems.length ? 'No blocks for this day type' : 'Build your first routine'} action={<button type="button" className="soft-button" onClick={addBlock}><Plus size={16} /> Add block</button>}>
              {allItems.length ? 'Add a block here, or duplicate another day type.' : 'Start with one block. You can repeat it, assign it to day types and shape it as your week develops.'}
            </EmptyState>
          </section>
        ) : (
          <ul className="routine-list">
            {visible.map((item) => {
              const category = categoryMap.get(item.categoryId)
              return (
                <li key={item.id}>
                  <button type="button" className={`routine-row card ${overlaps.has(item.id) ? 'has-overlap' : ''}`} style={accentStyle(category?.color)} onClick={() => setEditing({ item, isNew: false })}>
                    <span className="routine-time">
                      <strong>{formatTime(item.startTime)}</strong>
                      <span>{formatTime(item.endTime)}</span>
                    </span>
                    <span className="routine-bar" aria-hidden="true" />
                    <span className="routine-main">
                      <strong>{item.title}</strong>
                      <span>
                        {category?.name ?? 'Uncategorised'} · {formatDuration(durationMinutes(item.startTime, item.endTime))} · {describeRepeat(item.repeat)}
                        {item.dayTypeIds.length > 0 && ` · ${item.dayTypeIds.map((id) => dayTypeMap.get(id)?.name).filter(Boolean).join(', ')} days`}
                      </span>
                    </span>
                    <span className="routine-badges">
                      {item.reminderMinutes !== null && item.reminderMinutes !== undefined && <Bell size={14} aria-label="Has reminder" />}
                      <span className={`priority-tag priority-${item.priority}`}>{item.priority}</span>
                      {overlaps.has(item.id) && <span className="overlap-tag"><AlertTriangle size={12} /> Overlap</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )
      ) : (
        <WeekGrid items={allItems} filter={filter} weekStartsOn={weekStartsOn} onEditSeries={(item) => setEditing({ item, isNew: false })} />
      )}

      {editing && (
        <RoutineItemDialog item={editing.item} isNew={editing.isNew} categories={categories} dayTypes={dayTypes} allItems={allItems} onClose={() => setEditing(null)} />
      )}
      {dialog === 'duplicate' && <DuplicateDialog items={allItems} dayTypes={dayTypes} onClose={() => setDialog(null)} />}
      {dialog === 'templates' && <TemplatesDialog items={allItems} dayTypes={dayTypes} categories={categories} initialDayType={filter} onClose={() => setDialog(null)} />}
      {dialog === 'manage' && <ManageDialog categories={categories} dayTypes={dayTypes} items={allItems} onClose={() => setDialog(null)} />}
    </div>
  )
}

function WeekGrid({ items, filter, weekStartsOn, onEditSeries }: { items: RoutineItem[]; filter: string; weekStartsOn: number; onEditSeries: (item: RoutineItem) => void }) {
  const categories = useCategories()
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const dayTypes = useLiveQuery(() => db.dayTypes.orderBy('order').toArray(), []) ?? []
  const [weekStart, setWeekStart] = useState(() => weekStartKey(toDateKey(), weekStartsOn))
  const days = Array.from({ length: 7 }, (_, index) => addDaysKey(weekStart, index))
  const assignments = useLiveQuery(() => db.dayAssignments.where('date').between(days[0], days[6], true, true).toArray(), [weekStart]) ?? []
  const stored = useLiveQuery(() => db.occurrences.where('date').between(days[0], days[6], true, true).toArray(), [weekStart]) ?? []
  const [openOccurrence, setOpenOccurrence] = useState<Occurrence | null>(null)
  const today = toDateKey()

  const openDay = async (item: RoutineItem, date: string) => {
    await syncDate(date)
    const occurrence = await db.occurrences.get(occurrenceId(item.id, date))
    if (occurrence) setOpenOccurrence(occurrence)
  }

  const assign = async (date: string, value: string) => {
    if (value === 'auto') await db.dayAssignments.delete(date)
    else await db.dayAssignments.put({ date, dayTypeId: value === 'none' ? null : value })
  }

  return (
    <section className="card week-card" aria-label="Week grid">
      <div className="week-header">
        <button type="button" className="icon-button" aria-label="Previous week" onClick={() => setWeekStart(addDaysKey(weekStart, -7))}><ChevronLeft size={18} /></button>
        <div className="text-center">
          <strong>{formatDateShort(days[0])} – {formatDateShort(days[6])}</strong>
          <span className="block muted small">{format(fromDateKey(days[0]), 'yyyy')}</span>
        </div>
        <button type="button" className="icon-button" aria-label="Next week" onClick={() => setWeekStart(addDaysKey(weekStart, 7))}><ChevronRight size={18} /></button>
      </div>
      <div className="week-scroll">
        <div className="week-grid">
          {days.map((date) => {
            const assignment = assignments.find((entry) => entry.date === date)
            const autoType = resolveDayTypeId(date, dayTypes, [])
            const dayType = assignment ? assignment.dayTypeId : autoType
            const planned = items
              .filter((item) => itemAppliesOn(item, date, dayType))
              .filter((item) => filter === 'all' || item.dayTypeIds.length === 0 || item.dayTypeIds.includes(filter))
            const storedForDay = stored.filter((occurrence) => occurrence.date === date)
            const rows = sortByStart([
              ...planned.map((item) => {
                const record = storedForDay.find((occurrence) => occurrence.id === occurrenceId(item.id, date))
                return { key: item.id, item, title: record?.title ?? item.title, startTime: record?.startTime ?? item.startTime, endTime: record?.endTime ?? item.endTime, categoryId: record?.categoryId ?? item.categoryId, cancelled: record?.cancelled, changed: record?.detached && !record.cancelled, oneOff: undefined as Occurrence | undefined }
              }),
              ...storedForDay.filter((occurrence) => !occurrence.routineItemId && !occurrence.cancelled).map((occurrence) => ({ key: occurrence.id, item: undefined as RoutineItem | undefined, title: occurrence.title, startTime: occurrence.startTime, endTime: occurrence.endTime, categoryId: occurrence.categoryId, cancelled: false, changed: false, oneOff: occurrence })),
            ])
            return (
              <div key={date} className={`week-day ${date === today ? 'is-today' : ''}`}>
                <div className="week-day-head">
                  <span>{format(fromDateKey(date), 'EEE')}</span>
                  <strong>{format(fromDateKey(date), 'd')}</strong>
                  <label>
                    <span className="sr-only">Day type for {formatDateShort(date)}</span>
                    <select className="week-type" value={assignment ? (assignment.dayTypeId ?? 'none') : 'auto'} onChange={(event) => void assign(date, event.target.value)} style={accentStyle(dayTypes.find((type) => type.id === dayType)?.color ?? 'stone')}>
                      <option value="auto">{dayTypes.find((type) => type.id === autoType)?.name ?? 'None'} (auto)</option>
                      {dayTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                      <option value="none">None</option>
                    </select>
                  </label>
                </div>
                <ul className="week-blocks">
                  {rows.length === 0 && <li className="week-empty">Free day</li>}
                  {rows.map((row) => (
                    <li key={row.key}>
                      <WeekBlock
                        title={row.title}
                        time={`${formatTime(row.startTime)}–${formatTime(row.endTime)}`}
                        color={categoryMap.get(row.categoryId)?.color}
                        cancelled={Boolean(row.cancelled)}
                        changed={Boolean(row.changed)}
                        onDay={() => (row.item ? void openDay(row.item, date) : row.oneOff && setOpenOccurrence(row.oneOff))}
                        onSeries={row.item ? () => onEditSeries(row.item!) : undefined}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </div>
      <p className="hint small week-hint">Choose a block to change or skip that day only. “Edit series” changes every day.</p>
      {openOccurrence && <BlockDialog occurrence={openOccurrence} categories={categories} onClose={() => setOpenOccurrence(null)} />}
    </section>
  )
}

function WeekBlock({ title, time, color, cancelled, changed, onDay, onSeries }: { title: string; time: string; color: Parameters<typeof accentStyle>[0]; cancelled: boolean; changed: boolean; onDay: () => void; onSeries?: () => void }) {
  return (
    <div className={`week-block ${cancelled ? 'cancelled' : ''}`} style={accentStyle(color)}>
      <button type="button" className="week-block-main" onClick={onDay} aria-label={`${title}, ${time}${cancelled ? ', skipped this day' : ''}${changed ? ', changed this day' : ''}. Change this day`}>
        <strong>{title}</strong>
        <span>{time}{cancelled ? ' · skipped' : changed ? ' · changed' : ''}</span>
      </button>
      {onSeries && <button type="button" className="week-block-series" onClick={onSeries} aria-label={`Edit series: ${title}`}>Edit series</button>}
    </div>
  )
}
