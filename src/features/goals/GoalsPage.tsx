import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, CalendarClock, Check, GraduationCap, Pencil, Plus, Target, X } from 'lucide-react'
import { db } from '../../db/database'
import { mutate } from '../../db/actions'
import { useTodayKey } from '../../hooks/useData'
import { addDaysKey, formatDateShort } from '../../lib/dates'
import { daysUntil, examPlan, goalHours, goalWeekProgress } from '../../lib/planning'
import type { AccentName, Exam, Goal } from '../../types/models'
import { confirmAction, useAppStore } from '../../store/appStore'
import { EmptyState, PageHeader, Segmented, accentStyle } from '../../components/ui'
import { Modal } from '../../components/Modal'
import { ColorPicker } from '../routine/RoutineDialogs'
import { FindSlotDialog } from './FindSlotDialog'

function newGoal(today: string): Goal {
  return { id: crypto.randomUUID(), title: '', deadline: addDaysKey(today, 60), weeklyTargetHours: 3, milestones: [], color: 'lavender', createdAt: Date.now() }
}

function newExam(today: string): Exam {
  return { id: crypto.randomUUID(), title: '', date: addDaysKey(today, 21), chapters: [], minutesPerChapter: 60, createdAt: Date.now() }
}

function countdown(days: number): string {
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days < 0) return `${-days} day${days === -1 ? '' : 's'} ago`
  return `In ${days} days`
}

export function GoalsPage() {
  const today = useTodayKey()
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn)
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<'goals' | 'exams'>(params.get('tab') === 'exams' ? 'exams' : 'goals')
  const goals = useLiveQuery(() => db.goals.filter((goal) => !goal.archived).toArray(), [])
  const exams = useLiveQuery(() => db.exams.orderBy('date').toArray(), [])
  const occurrences = useLiveQuery(() => db.occurrences.filter((o) => Boolean(o.goalId)).toArray(), []) ?? []
  const sessions = useLiveQuery(() => db.focusSessions.filter((s) => Boolean(s.goalId)).toArray(), []) ?? []
  const routineItems = useLiveQuery(() => db.routineItems.toArray(), []) ?? []
  const [editingGoal, setEditingGoal] = useState<{ goal: Goal; isNew: boolean } | null>(null)
  const [editingExam, setEditingExam] = useState<{ exam: Exam; isNew: boolean } | null>(null)
  const [slotGoal, setSlotGoal] = useState<Goal | null>(null)

  useEffect(() => {
    if (params.get('new')) {
      setEditingGoal({ goal: newGoal(today), isNew: true })
      setParams({}, { replace: true })
    }
  }, [params, setParams, today])

  const saveGoal = (goal: Goal, label: string) => mutate(label, { goals: [goal.id] }, async () => { await db.goals.put(goal) }, { toast: false })
  const saveExam = (exam: Exam, label: string) => mutate(label, { exams: [exam.id] }, async () => { await db.exams.put(exam) }, { toast: false })

  return (
    <div className="page goals-page">
      <PageHeader
        eyebrow="Aim gently, keep moving"
        title="Goals & exams"
        actions={tab === 'goals'
          ? <button type="button" className="primary-button" onClick={() => setEditingGoal({ goal: newGoal(today), isNew: true })}><Plus size={18} /> Add goal</button>
          : <button type="button" className="primary-button" onClick={() => setEditingExam({ exam: newExam(today), isNew: true })}><Plus size={18} /> Add exam</button>}
      />
      <div className="mb-4">
        <Segmented label="Show" value={tab} onChange={setTab} options={[{ value: 'goals', label: 'Goals' }, { value: 'exams', label: 'Exams' }]} />
      </div>

      {tab === 'goals' ? (
        goals === undefined ? null : goals.length === 0 ? (
          <section className="card">
            <EmptyState icon={Target} title="What are you growing toward?" action={<button type="button" className="soft-button" onClick={() => setEditingGoal({ goal: newGoal(today), isNew: true })}><Plus size={16} /> Add a goal</button>}>
              Set a weekly target in hours. Routine blocks linked to the goal, and focus time on them, count toward it automatically.
            </EmptyState>
          </section>
        ) : (
          <div className="goal-grid">
            {goals.map((goal) => {
              const week = goalWeekProgress(goal, occurrences, sessions, today, weekStartsOn)
              const total = goalHours(goal.id, occurrences, sessions, '0000-01-01', today)
              const linked = routineItems.filter((item) => item.goalId === goal.id).length
              const milestonesDone = goal.milestones.filter((m) => m.done).length
              const pct = week.target > 0 ? Math.min(100, Math.round((week.done / week.target) * 100)) : 0
              return (
                <article key={goal.id} className="card goal-card" style={accentStyle(goal.color)}>
                  <div className="goal-head">
                    <div className="min-w-0">
                      <h2>{goal.title}</h2>
                      <p className="muted small">
                        {goal.deadline ? <><CalendarClock size={13} aria-hidden="true" /> {countdown(daysUntil(goal.deadline, today))} · {formatDateShort(goal.deadline)}</> : 'No deadline'}
                        {' · '}{linked} linked block{linked === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button type="button" className="row-icon" aria-label={`Edit ${goal.title}`} onClick={() => setEditingGoal({ goal, isNew: false })}><Pencil size={15} /></button>
                  </div>

                  <div className="progress-block">
                    <div className="progress-labels"><span>This week</span><span><strong>{week.done.toFixed(1)}</strong> / {week.target} h</span></div>
                    <div className="progress" role="progressbar" aria-label={`${goal.title} this week`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
                    <p className="hint small">{total.toFixed(1)} h in total</p>
                  </div>

                  {week.behind && (
                    <div className="notice notice-soft">
                      <span>A little behind this week’s pace ({week.expectedByNow.toFixed(1)} h by now).</span>
                      <button type="button" className="text-button" onClick={() => setSlotGoal(goal)}>Find a free slot</button>
                    </div>
                  )}
                  {linked === 0 && <p className="hint small">Link routine blocks to this goal in the routine builder so their time counts.</p>}

                  <MilestoneList goal={goal} onChange={(next, label) => void saveGoal(next, label)} />
                  {goal.milestones.length > 0 && <p className="hint small">{milestonesDone} of {goal.milestones.length} milestones</p>}
                </article>
              )
            })}
          </div>
        )
      ) : exams === undefined ? null : exams.length === 0 ? (
        <section className="card">
          <EmptyState icon={GraduationCap} title="No exams yet" action={<button type="button" className="soft-button" onClick={() => setEditingExam({ exam: newExam(today), isNew: true })}><Plus size={16} /> Add an exam</button>}>
            Add an exam with its chapters. DayBloom counts down and suggests how much to study each day.
          </EmptyState>
        </section>
      ) : (
        <div className="goal-grid">
          {exams.map((exam) => <ExamCard key={exam.id} exam={exam} today={today} onEdit={() => setEditingExam({ exam, isNew: false })} onChange={(next, label) => void saveExam(next, label)} />)}
        </div>
      )}

      {editingGoal && <GoalDialog goal={editingGoal.goal} isNew={editingGoal.isNew} onClose={() => setEditingGoal(null)} />}
      {editingExam && <ExamDialog exam={editingExam.exam} isNew={editingExam.isNew} onClose={() => setEditingExam(null)} />}
      {slotGoal && <FindSlotDialog goal={slotGoal} onClose={() => setSlotGoal(null)} />}
    </div>
  )
}

function MilestoneList({ goal, onChange }: { goal: Goal; onChange: (goal: Goal, label: string) => void }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    if (!draft.trim()) return
    onChange({ ...goal, milestones: [...goal.milestones, { id: crypto.randomUUID(), title: draft.trim(), done: false }] }, 'Milestone added')
    setDraft('')
  }
  return (
    <div className="milestones">
      <h3 className="section-label">Milestones</h3>
      <ul className="check-list">
        {goal.milestones.map((milestone) => (
          <li key={milestone.id} className={milestone.done ? 'done' : ''}>
            <button type="button" className={`mini-check ${milestone.done ? 'checked' : ''}`} aria-pressed={milestone.done} aria-label={milestone.title} onClick={() => onChange({ ...goal, milestones: goal.milestones.map((m) => (m.id === milestone.id ? { ...m, done: !m.done } : m)) }, milestone.done ? 'Milestone reopened' : 'Milestone reached')}>
              {milestone.done && <Check size={13} strokeWidth={3} />}
            </button>
            <span>{milestone.title}</span>
            <button type="button" className="row-icon" aria-label={`Remove milestone ${milestone.title}`} onClick={() => onChange({ ...goal, milestones: goal.milestones.filter((m) => m.id !== milestone.id) }, 'Milestone removed')}><X size={14} /></button>
          </li>
        ))}
      </ul>
      <form className="inline-add" onSubmit={(event) => { event.preventDefault(); add() }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add a milestone" aria-label={`New milestone for ${goal.title}`} maxLength={100} />
        <button type="submit" className="icon-button small" aria-label="Add milestone" disabled={!draft.trim()}><Plus size={16} /></button>
      </form>
    </div>
  )
}

function ExamCard({ exam, today, onEdit, onChange }: { exam: Exam; today: string; onEdit: () => void; onChange: (exam: Exam, label: string) => void }) {
  const plan = examPlan(exam, today)
  const [draft, setDraft] = useState('')
  const pct = plan.total ? Math.round(((plan.total - plan.remaining) / plan.total) * 100) : 0
  const addChapters = () => {
    const titles = draft.split(/\n|,/).map((title) => title.trim()).filter(Boolean)
    if (!titles.length) return
    onChange({ ...exam, chapters: [...exam.chapters, ...titles.map((title) => ({ id: crypto.randomUUID(), title, done: false }))] }, `${titles.length} chapter${titles.length === 1 ? '' : 's'} added`)
    setDraft('')
  }
  return (
    <article className={`card goal-card exam-card ${plan.status === 'past' ? 'is-past' : ''}`}>
      <div className="goal-head">
        <div className="min-w-0">
          <h2>{exam.title}</h2>
          <p className="muted small">{formatDateShort(exam.date)}</p>
        </div>
        <div className="countdown" aria-label={`${countdown(plan.daysLeft)}`}>
          {plan.daysLeft > 1 ? <><strong>{plan.daysLeft}</strong><span>days</span></> : <strong className="countdown-word">{countdown(plan.daysLeft)}</strong>}
        </div>
        <button type="button" className="row-icon" aria-label={`Edit ${exam.title}`} onClick={onEdit}><Pencil size={15} /></button>
      </div>
      <div className="progress-block">
        <div className="progress-labels"><span>Chapters</span><span><strong>{plan.total - plan.remaining}</strong> / {plan.total}</span></div>
        <div className="progress" role="progressbar" aria-label={`${exam.title} chapters done`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
      </div>
      <div className="exam-suggestion">
        <BookOpen size={16} aria-hidden="true" />
        <span>
          {plan.status === 'past' ? 'This exam has passed. Well done for getting through it.'
            : plan.status === 'today' ? 'Exam day. Light review only, and be kind to yourself.'
              : plan.status === 'ready' ? 'Every chapter is ticked off. Keep it fresh with short reviews.'
                : plan.total === 0 ? 'Add chapters to get a suggested daily study amount.'
                  : <>About <strong>{plan.dailyMinutes} min</strong> a day covers the {plan.remaining} remaining chapter{plan.remaining === 1 ? '' : 's'} before the exam.</>}
        </span>
      </div>
      <ul className="check-list">
        {exam.chapters.map((chapter) => (
          <li key={chapter.id} className={chapter.done ? 'done' : ''}>
            <button type="button" className={`mini-check ${chapter.done ? 'checked' : ''}`} aria-pressed={chapter.done} aria-label={chapter.title} onClick={() => onChange({ ...exam, chapters: exam.chapters.map((c) => (c.id === chapter.id ? { ...c, done: !c.done } : c)) }, chapter.done ? 'Chapter reopened' : 'Chapter done')}>
              {chapter.done && <Check size={13} strokeWidth={3} />}
            </button>
            <span>{chapter.title}</span>
            <button type="button" className="row-icon" aria-label={`Remove chapter ${chapter.title}`} onClick={() => onChange({ ...exam, chapters: exam.chapters.filter((c) => c.id !== chapter.id) }, 'Chapter removed')}><X size={14} /></button>
          </li>
        ))}
      </ul>
      <form className="inline-add" onSubmit={(event) => { event.preventDefault(); addChapters() }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add chapters, separated by commas" aria-label={`New chapters for ${exam.title}`} />
        <button type="submit" className="icon-button small" aria-label="Add chapters" disabled={!draft.trim()}><Plus size={16} /></button>
      </form>
    </article>
  )
}

function GoalDialog({ goal, isNew, onClose }: { goal: Goal; isNew: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(goal)
  const set = <K extends keyof Goal>(key: K, value: Goal[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const save = async () => {
    if (!draft.title.trim()) return
    const next = { ...draft, title: draft.title.trim() }
    await mutate(isNew ? `${next.title} added` : `${next.title} saved`, { goals: [next.id] }, async () => { await db.goals.put(next) })
    onClose()
  }
  const remove = async () => {
    const linked = await db.routineItems.filter((item) => item.goalId === goal.id).toArray()
    const ok = await confirmAction({ title: `Delete “${goal.title}”?`, message: `The goal and its milestones will be removed${linked.length ? `, and ${linked.length} block${linked.length === 1 ? '' : 's'} unlinked` : ''}. Past time stays in your history.` })
    if (!ok) return
    await mutate(`${goal.title} deleted`, { goals: [goal.id], routineItems: linked.map((item) => item.id) }, async () => {
      await db.goals.delete(goal.id)
      await db.routineItems.bulkPut(linked.map((item) => ({ ...item, goalId: undefined, updatedAt: Date.now() })))
    })
    onClose()
  }
  return (
    <Modal title={isNew ? 'New goal' : 'Edit goal'} eyebrow="Goal" onClose={onClose} footer={(
      <>
        {!isNew && <button type="button" className="ghost-button danger-text mr-auto" onClick={() => void remove()}>Delete</button>}
        <button type="button" className="primary-button" disabled={!draft.title.trim()} onClick={() => void save()}>{isNew ? 'Add goal' : 'Save'}</button>
      </>
    )}>
      <form onSubmit={(event) => { event.preventDefault(); void save() }}>
        <label className="field">Goal<input data-autofocus value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="Finish the DSA course" maxLength={80} /></label>
        <div className="form-grid">
          <label className="field">Deadline (optional)<input type="date" value={draft.deadline ?? ''} onChange={(event) => set('deadline', event.target.value || undefined)} /></label>
          <label className="field">Weekly target (hours)<input type="number" min={0} max={80} step={0.5} value={draft.weeklyTargetHours} onChange={(event) => set('weeklyTargetHours', Math.max(0, Math.min(80, Number(event.target.value) || 0)))} /></label>
          <label className="field">Colour<ColorPicker value={draft.color} onChange={(color: AccentName) => set('color', color)} label="Goal colour" /></label>
        </div>
        <button type="submit" hidden>Save</button>
      </form>
    </Modal>
  )
}

function ExamDialog({ exam, isNew, onClose }: { exam: Exam; isNew: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(exam)
  const goals = useLiveQuery(() => db.goals.toArray(), []) ?? []
  const set = <K extends keyof Exam>(key: K, value: Exam[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const save = async () => {
    if (!draft.title.trim()) return
    const next = { ...draft, title: draft.title.trim() }
    await mutate(isNew ? `${next.title} added` : `${next.title} saved`, { exams: [next.id] }, async () => { await db.exams.put(next) })
    onClose()
  }
  const remove = async () => {
    const ok = await confirmAction({ title: `Delete “${exam.title}”?`, message: 'The exam and its chapter list will be removed. You can undo this.' })
    if (!ok) return
    await mutate(`${exam.title} deleted`, { exams: [exam.id] }, async () => { await db.exams.delete(exam.id) })
    onClose()
  }
  return (
    <Modal title={isNew ? 'New exam' : 'Edit exam'} eyebrow="Exam" onClose={onClose} footer={(
      <>
        {!isNew && <button type="button" className="ghost-button danger-text mr-auto" onClick={() => void remove()}>Delete</button>}
        <button type="button" className="primary-button" disabled={!draft.title.trim()} onClick={() => void save()}>{isNew ? 'Add exam' : 'Save'}</button>
      </>
    )}>
      <form onSubmit={(event) => { event.preventDefault(); void save() }}>
        <label className="field">Exam<input data-autofocus value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="Data structures final" maxLength={80} /></label>
        <div className="form-grid">
          <label className="field">Date<input type="date" value={draft.date} onChange={(event) => event.target.value && set('date', event.target.value)} /></label>
          <label className="field">Minutes per chapter<input type="number" min={10} max={600} step={5} value={draft.minutesPerChapter} onChange={(event) => set('minutesPerChapter', Math.max(10, Number(event.target.value) || 60))} /></label>
          <label className="field">Linked goal
            <select value={draft.goalId ?? ''} onChange={(event) => set('goalId', event.target.value || undefined)}>
              <option value="">None</option>
              {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
            </select>
          </label>
        </div>
        {isNew && (
          <label className="field">Chapters (one per line, optional)
            <textarea rows={4} placeholder={'Arrays\nLinked lists\nTrees'} onChange={(event) => set('chapters', event.target.value.split('\n').map((title) => title.trim()).filter(Boolean).map((title) => ({ id: crypto.randomUUID(), title, done: false })))} />
          </label>
        )}
        <button type="submit" hidden>Save</button>
      </form>
    </Modal>
  )
}
