import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2 } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { db } from '../../db/database'
import { mutate, syncDate } from '../../db/actions'
import { ACCENTS } from '../../db/defaults'
import { addDaysKey, formatTime, orderedWeekdays, toDateKey, WEEKDAY_SHORT } from '../../lib/dates'
import { sortByStart } from '../../lib/routine'
import { STARTER_TEMPLATES, itemsFromBlocks, templateFromItems } from '../../lib/templates'
import type { AccentName, Category, DayType, Occurrence, RoutineItem, TemplateBlock } from '../../types/models'
import { confirmAction, useAppStore } from '../../store/appStore'
import { Segmented, accentStyle } from '../../components/ui'

const ACCENT_NAMES = Object.keys(ACCENTS) as AccentName[]

export function DuplicateDialog({ items, dayTypes, onClose }: { items: RoutineItem[]; dayTypes: DayType[]; onClose: () => void }) {
  const [mode, setMode] = useState<'type' | 'date'>('type')
  const [fromType, setFromType] = useState(dayTypes[0]?.id ?? '')
  const [toType, setToType] = useState(dayTypes[1]?.id ?? '')
  const [fromDate, setFromDate] = useState(toDateKey())
  const [toDate, setToDate] = useState(addDaysKey(toDateKey(), 1))
  const sourceItems = items.filter((item) => item.dayTypeIds.includes(fromType))

  const copyType = async () => {
    if (!fromType || !toType || fromType === toType) return
    const now = Date.now()
    const copies = sourceItems.map((item) => ({ ...item, id: crypto.randomUUID(), dayTypeIds: [toType], createdAt: now, updatedAt: now }))
    const toName = dayTypes.find((type) => type.id === toType)?.name ?? 'day type'
    await mutate(`${copies.length} blocks copied to ${toName}`, { routineItems: copies.map((copy) => copy.id) }, async () => {
      await db.routineItems.bulkPut(copies)
    })
    onClose()
  }

  const copyDate = async () => {
    if (fromDate === toDate) return
    await syncDate(fromDate)
    const source = (await db.occurrences.where('date').equals(fromDate).toArray()).filter((occurrence) => !occurrence.cancelled)
    const copies: Occurrence[] = source.map((occurrence) => ({
      id: crypto.randomUUID(),
      date: toDate,
      title: occurrence.title,
      startTime: occurrence.startTime,
      endTime: occurrence.endTime,
      categoryId: occurrence.categoryId,
      priority: occurrence.priority,
      goalId: occurrence.goalId,
      reminderMinutes: occurrence.reminderMinutes,
      notes: occurrence.notes,
      status: 'planned',
    }))
    await mutate(`${copies.length} blocks copied to ${toDate}`, { occurrences: copies.map((copy) => copy.id) }, async () => {
      await db.occurrences.bulkPut(copies)
    })
    onClose()
  }

  return (
    <Modal title="Duplicate a day" eyebrow="Routine" onClose={onClose}>
      <Segmented label="What to duplicate" value={mode} onChange={setMode} options={[{ value: 'type', label: 'Day type routine' }, { value: 'date', label: 'One date' }]} />
      {mode === 'type' ? (
        <form className="mt-4" onSubmit={(event) => { event.preventDefault(); void copyType() }}>
          <p className="muted small">Copies every block of one day type into another, for example College into Exam, so you can adjust it there.</p>
          <div className="form-grid">
            <label className="field">From<select value={fromType} onChange={(event) => setFromType(event.target.value)}>{dayTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
            <label className="field">To<select value={toType} onChange={(event) => setToType(event.target.value)}>{dayTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
          </div>
          <p className="hint small">{sourceItems.length} block{sourceItems.length === 1 ? '' : 's'} will be copied. Blocks set to “Any day” already appear everywhere.</p>
          {fromType === toType && <p className="field-error">Choose two different day types.</p>}
          <div className="modal-actions"><button type="submit" className="primary-button" disabled={!sourceItems.length || fromType === toType}>Duplicate</button></div>
        </form>
      ) : (
        <form className="mt-4" onSubmit={(event) => { event.preventDefault(); void copyDate() }}>
          <p className="muted small">Copies one date’s blocks, including changes made that day, onto another date as one-time blocks.</p>
          <div className="form-grid">
            <label className="field">From date<input type="date" value={fromDate} onChange={(event) => event.target.value && setFromDate(event.target.value)} /></label>
            <label className="field">To date<input type="date" value={toDate} onChange={(event) => event.target.value && setToDate(event.target.value)} /></label>
          </div>
          {fromDate === toDate && <p className="field-error">Choose two different dates.</p>}
          <div className="modal-actions"><button type="submit" className="primary-button" disabled={fromDate === toDate}>Duplicate</button></div>
        </form>
      )}
    </Modal>
  )
}

export function TemplatesDialog({ items, dayTypes, categories, initialDayType, onClose }: { items: RoutineItem[]; dayTypes: DayType[]; categories: Category[]; initialDayType: string; onClose: () => void }) {
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? []
  const settings = useAppStore((state) => state.settings)
  const [source, setSource] = useState(initialDayType)
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string>('')
  const [target, setTarget] = useState(initialDayType === 'all' ? (dayTypes[0]?.id ?? 'any') : initialDayType)
  const sourceItems = sortByStart(items.filter((item) => source === 'all' || item.dayTypeIds.length === 0 || item.dayTypeIds.includes(source)))

  const starterBlocks = (id: string): TemplateBlock[] => STARTER_TEMPLATES.find((template) => template.id === id)?.build(settings) ?? []
  const chosenBlocks: TemplateBlock[] = chosen.startsWith('starter:')
    ? starterBlocks(chosen.slice(8))
    : templates.find((template) => template.id === chosen)?.blocks ?? []

  const save = async () => {
    if (!name.trim() || !sourceItems.length) return
    const template = templateFromItems(name.trim(), sourceItems, categories)
    await mutate(`Template “${template.name}” saved`, { templates: [template.id] }, async () => { await db.templates.put(template) })
    setName('')
  }

  const apply = async () => {
    if (!chosenBlocks.length) return
    const created = itemsFromBlocks(chosenBlocks, { categories, dayTypeId: target === 'any' ? null : target, startDate: toDateKey() })
    await mutate(`${created.length} blocks added from template`, { routineItems: created.map((item) => item.id) }, async () => {
      await db.routineItems.bulkPut(created)
    })
    onClose()
  }

  const remove = async (id: string, templateName: string) => {
    const ok = await confirmAction({ title: 'Delete template?', message: `“${templateName}” will be deleted. Your routine is not changed.` })
    if (!ok) return
    await mutate(`Template “${templateName}” deleted`, { templates: [id] }, async () => { await db.templates.delete(id) })
    if (chosen === id) setChosen('')
  }

  return (
    <Modal title="Templates" eyebrow="Routine" size="lg" onClose={onClose}>
      <section className="mb-6">
        <h3 className="section-label">Save a day as a template</h3>
        <form className="form-grid" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <label className="field">Blocks from
            <select value={source} onChange={(event) => setSource(event.target.value)}>
              <option value="all">All blocks</option>
              {dayTypes.map((type) => <option key={type.id} value={type.id}>{type.name} day</option>)}
            </select>
          </label>
          <label className="field">Template name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="My exam day" maxLength={60} /></label>
          <div className="col-span-full flex items-center justify-between gap-3">
            <span className="hint small">{sourceItems.length} block{sourceItems.length === 1 ? '' : 's'}</span>
            <button type="submit" className="soft-button" disabled={!name.trim() || !sourceItems.length}>Save template</button>
          </div>
        </form>
      </section>

      <section>
        <h3 className="section-label">Apply a template</h3>
        <div className="template-grid">
          {STARTER_TEMPLATES.filter((template) => template.id !== 'blank').map((template) => (
            <button key={template.id} type="button" aria-pressed={chosen === `starter:${template.id}`} className={`template-card ${chosen === `starter:${template.id}` ? 'selected' : ''}`} onClick={() => { setChosen(`starter:${template.id}`); if (template.dayTypeId && dayTypes.some((type) => type.id === template.dayTypeId)) setTarget(template.dayTypeId) }}>
              <strong>{template.name}</strong>
              <span>{template.description}</span>
            </button>
          ))}
          {templates.map((template) => (
            <div key={template.id} className={`template-card ${chosen === template.id ? 'selected' : ''}`}>
              <button type="button" className="template-card-main" aria-pressed={chosen === template.id} onClick={() => setChosen(template.id)}>
                <strong>{template.name}</strong>
                <span>{template.blocks.length} blocks · saved</span>
              </button>
              <button type="button" className="row-icon" aria-label={`Delete template ${template.name}`} onClick={() => void remove(template.id, template.name)}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        {chosenBlocks.length > 0 && (
          <div className="template-preview">
            <ul>
              {chosenBlocks.map((block, index) => (
                <li key={`${block.title}-${index}`}><span>{formatTime(block.startTime)}–{formatTime(block.endTime)}</span> {block.title} <small>· {block.categoryName}</small></li>
              ))}
            </ul>
            <div className="form-grid mt-3">
              <label className="field">Add to
                <select value={target} onChange={(event) => setTarget(event.target.value)}>
                  {dayTypes.map((type) => <option key={type.id} value={type.id}>{type.name} days</option>)}
                  <option value="any">Every day</option>
                </select>
              </label>
            </div>
            <p className="hint small">Blocks are added as daily blocks from today. You can edit each one afterwards.</p>
            <div className="modal-actions"><button type="button" className="primary-button" onClick={() => void apply()}>Add {chosenBlocks.length} blocks</button></div>
          </div>
        )}
      </section>
    </Modal>
  )
}

export function ManageDialog({ categories, dayTypes, items, onClose }: { categories: Category[]; dayTypes: DayType[]; items: RoutineItem[]; onClose: () => void }) {
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)

  const updateCategory = (category: Category, patch: Partial<Category>) => void db.categories.put({ ...category, ...patch })
  const addCategory = () => void db.categories.put({ id: crypto.randomUUID(), name: 'New category', color: ACCENT_NAMES[categories.length % ACCENT_NAMES.length], order: categories.length })
  const removeCategory = async (category: Category) => {
    const fallback = categories.find((other) => other.id !== category.id)
    if (!fallback) return
    const using = items.filter((item) => item.categoryId === category.id)
    const ok = await confirmAction({ title: `Delete “${category.name}”?`, message: using.length ? `${using.length} block${using.length === 1 ? '' : 's'} will move to “${fallback.name}”. Past records keep their history.` : 'No blocks use it.' })
    if (!ok) return
    await mutate(`Category “${category.name}” deleted`, { categories: [category.id], routineItems: using.map((item) => item.id) }, async () => {
      await db.categories.delete(category.id)
      await db.routineItems.bulkPut(using.map((item) => ({ ...item, categoryId: fallback.id, updatedAt: Date.now() })))
    })
  }

  const updateType = (type: DayType, patch: Partial<DayType>) => void db.dayTypes.put({ ...type, ...patch })
  const addType = () => void db.dayTypes.put({ id: crypto.randomUUID(), name: 'New day type', color: 'lavender', defaultWeekdays: [], order: dayTypes.length })
  const removeType = async (type: DayType) => {
    const using = items.filter((item) => item.dayTypeIds.includes(type.id))
    const assigned = await db.dayAssignments.filter((entry) => entry.dayTypeId === type.id).toArray()
    const ok = await confirmAction({ title: `Delete “${type.name}”?`, message: `${using.length} block${using.length === 1 ? '' : 's'} will no longer be tied to it, and ${assigned.length} assigned date${assigned.length === 1 ? '' : 's'} will go back to automatic.` })
    if (!ok) return
    await mutate(`Day type “${type.name}” deleted`, { dayTypes: [type.id], routineItems: using.map((item) => item.id), dayAssignments: assigned.map((entry) => entry.date) }, async () => {
      await db.dayTypes.delete(type.id)
      await db.routineItems.bulkPut(using.map((item) => ({ ...item, dayTypeIds: item.dayTypeIds.filter((id) => id !== type.id), updatedAt: Date.now() })))
      await db.dayAssignments.bulkDelete(assigned.map((entry) => entry.date))
    })
  }

  const toggleWeekday = (type: DayType, day: number) => {
    const has = type.defaultWeekdays.includes(day)
    // A weekday belongs to one day type at a time.
    if (!has) {
      for (const other of dayTypes) {
        if (other.id !== type.id && other.defaultWeekdays.includes(day)) updateType(other, { defaultWeekdays: other.defaultWeekdays.filter((value) => value !== day) })
      }
    }
    updateType(type, { defaultWeekdays: has ? type.defaultWeekdays.filter((value) => value !== day) : [...type.defaultWeekdays, day].sort() })
  }

  return (
    <Modal title="Categories and day types" eyebrow="Routine" size="lg" onClose={onClose}>
      <section className="mb-6">
        <div className="card-heading-row mb-2"><h3 className="section-label">Categories</h3><button type="button" className="text-button" onClick={addCategory}><Plus size={15} /> Add</button></div>
        <ul className="manage-list">
          {categories.map((category) => (
            <li key={category.id}>
              <span className="dot" style={accentStyle(category.color)} aria-hidden="true" />
              <input aria-label="Category name" defaultValue={category.name} maxLength={30} onBlur={(event) => event.target.value.trim() && event.target.value !== category.name && updateCategory(category, { name: event.target.value.trim() })} />
              <ColorPicker value={category.color} onChange={(color) => updateCategory(category, { color })} label={`Colour for ${category.name}`} />
              <button type="button" className="row-icon" aria-label={`Delete category ${category.name}`} disabled={categories.length <= 1} onClick={() => void removeCategory(category)}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <div className="card-heading-row mb-2"><h3 className="section-label">Day types</h3><button type="button" className="text-button" onClick={addType}><Plus size={15} /> Add</button></div>
        <p className="hint small mb-2">Each day type has its own routine. Weekdays set the default; you can assign any date from Today or the week grid.</p>
        <ul className="manage-list">
          {dayTypes.map((type) => (
            <li key={type.id} className="flex-wrap">
              <span className="dot" style={accentStyle(type.color)} aria-hidden="true" />
              <input aria-label="Day type name" defaultValue={type.name} maxLength={30} onBlur={(event) => event.target.value.trim() && event.target.value !== type.name && updateType(type, { name: event.target.value.trim() })} />
              <ColorPicker value={type.color} onChange={(color) => updateType(type, { color })} label={`Colour for ${type.name}`} />
              <button type="button" className="row-icon" aria-label={`Delete day type ${type.name}`} onClick={() => void removeType(type)}><Trash2 size={15} /></button>
              <div className="chip-row w-full pl-6" role="group" aria-label={`Default weekdays for ${type.name}`}>
                {orderedWeekdays(weekStartsOn).map((day) => (
                  <button key={day} type="button" aria-pressed={type.defaultWeekdays.includes(day)} className={`chip day-chip small ${type.defaultWeekdays.includes(day) ? 'selected' : ''}`} onClick={() => toggleWeekday(type, day)}>{WEEKDAY_SHORT[day]}</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </Modal>
  )
}

export function ColorPicker({ value, onChange, label }: { value: AccentName; onChange: (value: AccentName) => void; label: string }) {
  return (
    <select className="color-select" aria-label={label} value={value} onChange={(event) => onChange(event.target.value as AccentName)} style={accentStyle(value)}>
      {ACCENT_NAMES.map((name) => <option key={name} value={name}>{ACCENTS[name].label}</option>)}
    </select>
  )
}
